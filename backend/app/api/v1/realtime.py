from __future__ import annotations

import asyncio
import logging
import time
from typing import Any

from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect
from starlette.concurrency import run_in_threadpool

from app.core.config import settings
from app.core.deps import get_session_factory
from app.realtime.auth import WebSocketAuthError, authenticate_websocket_token
from app.realtime.manager import Connection, manager

router = APIRouter()
logger = logging.getLogger(__name__)


def _origin_allowed(origin: str | None) -> bool:
    if not origin:
        # Los clientes nativos no envían Origin; el token sigue siendo obligatorio.
        return True
    allowed = [item.strip() for item in settings.CORS_ORIGINS.split(",") if item.strip()]
    return origin in allowed


def _extract_auth_token(message: Any) -> str | None:
    if not isinstance(message, dict) or message.get("type") != "auth":
        return None
    token = message.get("token")
    if not isinstance(token, str) or not token:
        return None
    if len(token) > settings.REALTIME_MAX_MESSAGE_CHARS:
        return None
    return token


async def _expire_connection(connection: Connection, expires_at: float) -> None:
    try:
        delay = max(0.0, expires_at - time.time())
        await asyncio.sleep(delay)
        await manager.close_connection(connection, 4401, "token_expired")
    except asyncio.CancelledError:
        raise
    except Exception:
        logger.debug("No se pudo cerrar la conexión al expirar el token", exc_info=True)


@router.websocket("/ws/family")
async def family_realtime(
    websocket: WebSocket,
    session_factory=Depends(get_session_factory),
) -> None:
    origin = websocket.headers.get("origin")
    if not _origin_allowed(origin):
        await websocket.close(code=1008, reason="origin_not_allowed")
        return

    await websocket.accept()
    manager.bind_loop(asyncio.get_running_loop())

    expiration_task: asyncio.Task | None = None
    connection: Connection | None = None
    try:
        try:
            message = await asyncio.wait_for(
                websocket.receive_json(),
                timeout=settings.REALTIME_AUTH_TIMEOUT_SECONDS,
            )
        except asyncio.TimeoutError:
            await websocket.close(code=4408, reason="auth_timeout")
            return
        except WebSocketDisconnect:
            return
        except Exception:
            await websocket.close(code=4400, reason="malformed_auth")
            return

        token = _extract_auth_token(message)
        if token is None:
            await websocket.close(code=4400, reason="malformed_auth")
            return

        try:
            identity = await run_in_threadpool(
                authenticate_websocket_token,
                token,
                session_factory,
            )
        except WebSocketAuthError as exc:
            await websocket.close(code=exc.code, reason=exc.reason)
            return
        except Exception:
            logger.exception("Error al autenticar la conexión WebSocket")
            await websocket.close(code=1011, reason="auth_error")
            return

        connection = await manager.register(
            websocket,
            identity.user_id,
            identity.family_id,
            identity.role,
        )
        try:
            await manager.send_json(
                connection,
                {
                    "type": "ready",
                    "protocol": 1,
                    "family_id": str(identity.family_id),
                },
            )
        except Exception:
            await manager.unregister(connection)
            return

        if identity.expires_at is not None:
            expiration_task = asyncio.create_task(
                _expire_connection(connection, identity.expires_at)
            )

        while True:
            try:
                incoming = await websocket.receive_json()
            except WebSocketDisconnect:
                break
            except Exception:
                try:
                    await websocket.close(code=4400, reason="invalid_message")
                except Exception:
                    pass
                break

            if not isinstance(incoming, dict):
                continue
            if incoming.get("type") == "ping":
                try:
                    await manager.send_json(connection, {"type": "pong"})
                except Exception:
                    break
            # Cualquier otro mensaje del cliente se ignora: el canal solo
            # transporta invalidaciones y el cliente no ejecuta negocio aquí.
    finally:
        if expiration_task is not None:
            expiration_task.cancel()
            try:
                await expiration_task
            except asyncio.CancelledError:
                pass
            except Exception:
                pass
        if connection is not None:
            await manager.unregister(connection)
