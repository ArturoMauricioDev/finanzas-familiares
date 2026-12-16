"""Funciones de publicación de invalidaciones tras mutaciones confirmadas."""

from __future__ import annotations

from uuid import UUID

from app.realtime.manager import manager


def publish_family_changed(
    family_id: UUID | str,
    *,
    close_user_id: UUID | str | None = None,
    close_all: bool = False,
) -> None:
    manager.publish_events(
        family_id,
        ("family",),
        close_user_id=close_user_id,
        close_all=close_all,
    )


def publish_invitations_changed(family_id: UUID | str) -> None:
    manager.publish_events(family_id, ("invitations",))
