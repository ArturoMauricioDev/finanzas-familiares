"""Autenticación del handshake WebSocket mediante primer mensaje."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Callable
from uuid import UUID

from sqlalchemy.orm import Session

from app.core.security import verify_token
from app.models.family import Family, FamilyStatusEnum
from app.models.membership import Membership, StatusEnum
from app.models.user import User, UserStatusEnum


class WebSocketAuthError(Exception):
    def __init__(self, code: int, reason: str) -> None:
        super().__init__(reason)
        self.code = code
        self.reason = reason


@dataclass(frozen=True)
class WebSocketIdentity:
    user_id: UUID
    family_id: UUID
    role: str | None
    expires_at: float | None


def authenticate_websocket_token(
    token: str,
    session_factory: Callable[[], Session],
) -> WebSocketIdentity:
    if not token or len(token) > 4096:
        raise WebSocketAuthError(4401, "invalid_token")

    payload = verify_token(token)
    if payload is None or payload.get("type") != "access":
        raise WebSocketAuthError(4401, "invalid_token")

    exp = payload.get("exp")
    if not isinstance(exp, (int, float)):
        raise WebSocketAuthError(4401, "invalid_token")

    try:
        user_id = UUID(str(payload.get("user_id")))
    except (ValueError, TypeError, AttributeError):
        raise WebSocketAuthError(4401, "invalid_token") from None

    db = session_factory()
    try:
        user = db.query(User).filter(User.id == user_id).first()
        if not user or user.estado != UserStatusEnum.activo:
            raise WebSocketAuthError(4401, "invalid_token")

        membership = (
            db.query(Membership)
            .filter(
                Membership.user_id == user_id,
                Membership.estado == StatusEnum.activo,
            )
            .first()
        )
        if membership is None:
            raise WebSocketAuthError(4403, "not_member")

        family = (
            db.query(Family)
            .filter(
                Family.id == membership.family_id,
                Family.estado == FamilyStatusEnum.activo,
            )
            .first()
        )
        if family is None:
            raise WebSocketAuthError(4403, "not_member")

        role = membership.role.value if membership.role is not None else None
        return WebSocketIdentity(
            user_id=user_id,
            family_id=membership.family_id,
            role=role,
            expires_at=float(exp),
        )
    finally:
        db.close()
