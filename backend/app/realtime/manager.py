"""Gestor de conexiones WebSocket por familia.

El canal es solo una señal de invalidación: los eventos no transportan datos de
negocio y los clientes siempre revalidan por REST. El gestor vive en memoria y
es válido para un solo proceso Uvicorn; si se escala a varios workers o
instancias habrá que sustituir la publicación por Redis pub/sub.
"""

from __future__ import annotations

import asyncio
import logging
import threading
from collections import defaultdict
from dataclasses import dataclass, field
from typing import Any, Iterable
from uuid import UUID

from fastapi import WebSocket

logger = logging.getLogger(__name__)


@dataclass(eq=False)
class Connection:
    websocket: WebSocket
    user_id: UUID
    family_id: UUID
    role: str | None = None
    send_lock: asyncio.Lock = field(default_factory=asyncio.Lock)


class ConnectionManager:
    def __init__(self) -> None:
        self._family_connections: dict[UUID, set[Connection]] = defaultdict(set)
        self._user_connections: dict[UUID, set[Connection]] = defaultdict(set)
        self._connections_lock = threading.Lock()
        self._loop: asyncio.AbstractEventLoop | None = None

    def bind_loop(self, loop: asyncio.AbstractEventLoop) -> None:
        with self._connections_lock:
            self._loop = loop

    def has_connections(self, family_id: UUID) -> bool:
        with self._connections_lock:
            return bool(self._family_connections.get(family_id))

    async def register(
        self,
        websocket: WebSocket,
        user_id: UUID,
        family_id: UUID,
        role: str | None = None,
    ) -> Connection:
        connection = Connection(
            websocket=websocket,
            user_id=user_id,
            family_id=family_id,
            role=role,
        )
        with self._connections_lock:
            self._family_connections[family_id].add(connection)
            self._user_connections[user_id].add(connection)
        return connection

    async def unregister(self, connection: Connection) -> None:
        with self._connections_lock:
            family_connections = self._family_connections.get(connection.family_id)
            if family_connections is not None:
                family_connections.discard(connection)
                if not family_connections:
                    self._family_connections.pop(connection.family_id, None)
            user_connections = self._user_connections.get(connection.user_id)
            if user_connections is not None:
                user_connections.discard(connection)
                if not user_connections:
                    self._user_connections.pop(connection.user_id, None)

    async def send_json(self, connection: Connection, message: dict[str, Any]) -> None:
        async with connection.send_lock:
            await connection.websocket.send_json(message)

    async def broadcast(self, family_id: UUID, message: dict[str, Any]) -> None:
        with self._connections_lock:
            connections = list(self._family_connections.get(family_id, ()))
        if not connections:
            return
        await asyncio.gather(
            *(self._send_safe(connection, message) for connection in connections),
        )

    async def _send_safe(self, connection: Connection, message: dict[str, Any]) -> None:
        try:
            await self.send_json(connection, message)
        except Exception:
            logger.debug("No se pudo enviar evento WebSocket; se retira la conexión")
            await self.unregister(connection)

    async def close_connection(
        self,
        connection: Connection,
        code: int,
        reason: str,
    ) -> None:
        try:
            async with connection.send_lock:
                await connection.websocket.close(code=code, reason=reason)
        except Exception:
            logger.debug("La conexión WebSocket ya estaba cerrada")
        finally:
            await self.unregister(connection)

    async def close_user_family(
        self,
        user_id: UUID,
        family_id: UUID,
        code: int,
        reason: str,
    ) -> None:
        with self._connections_lock:
            connections = [
                connection
                for connection in self._family_connections.get(family_id, ())
                if connection.user_id == user_id
            ]
        for connection in connections:
            await self.close_connection(connection, code, reason)

    async def close_family(self, family_id: UUID, code: int, reason: str) -> None:
        with self._connections_lock:
            connections = list(self._family_connections.get(family_id, ()))
        for connection in connections:
            await self.close_connection(connection, code, reason)

    async def close_all(self, code: int = 1001, reason: str = "server_shutdown") -> None:
        with self._connections_lock:
            connections = [
                connection
                for family_connections in self._family_connections.values()
                for connection in family_connections
            ]
        for connection in connections:
            await self.close_connection(connection, code, reason)

    async def _dispatch_events(
        self,
        family_id: UUID,
        scopes: Iterable[str],
        *,
        close_user_id: UUID | None,
        close_all: bool,
        close_code: int,
        close_reason: str,
    ) -> None:
        for scope in scopes:
            await self.broadcast(
                family_id,
                {"type": f"{scope}.changed", "family_id": str(family_id)},
            )
        if close_all:
            await self.close_family(family_id, close_code, close_reason)
        elif close_user_id is not None:
            await self.close_user_family(
                close_user_id,
                family_id,
                close_code,
                close_reason,
            )

    def publish_events(
        self,
        family_id: UUID | str,
        scopes: Iterable[str],
        *,
        close_user_id: UUID | str | None = None,
        close_all: bool = False,
        close_code: int = 4403,
        close_reason: str = "membership_changed",
    ) -> None:
        """Publica invalidaciones desde código síncrono (rutas en threadpool).

        Nunca lanza: la emisión es best-effort y el respaldo REST cubre
        cualquier evento perdido.
        """
        try:
            family_uuid = UUID(str(family_id))
            user_uuid = UUID(str(close_user_id)) if close_user_id is not None else None
            with self._connections_lock:
                if not self._family_connections.get(family_uuid):
                    return
                loop = self._loop
            if loop is None or loop.is_closed():
                return
            coroutine = self._dispatch_events(
                family_uuid,
                tuple(scopes),
                close_user_id=user_uuid,
                close_all=close_all,
                close_code=close_code,
                close_reason=close_reason,
            )
            try:
                future = asyncio.run_coroutine_threadsafe(coroutine, loop)
            except Exception:
                coroutine.close()
                raise
            future.add_done_callback(_consume_future)
        except Exception:
            logger.warning("No se pudo programar el evento WebSocket", exc_info=True)

    def reset(self) -> None:
        with self._connections_lock:
            self._family_connections.clear()
            self._user_connections.clear()
            self._loop = None


def _consume_future(future: Any) -> None:
    try:
        future.result()
    except Exception:
        logger.debug("Error al publicar evento WebSocket", exc_info=True)


manager = ConnectionManager()
