from datetime import datetime, timezone

import requests
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import finance_error
from app.models.family import Family, FamilyStatusEnum
from app.models.membership import Membership, RoleEnum, StatusEnum
from app.models.monthly_close import MonthlyClose
from app.models.notification import (
    Notification,
    NotificationTypeEnum,
    PushPlatformEnum,
    PushToken,
)
from app.schemas.notification import (
    NotificationListResponse,
    NotificationRead,
    PushTokenCreate,
    PushTokenRead,
)

MONTH_CLOSE_TITLE = "Cierre de mes pendiente"
MONTH_CLOSE_BODY = "Recuerda cerrar {period} durante los primeros 7 días."


def _now() -> datetime:
    return datetime.now(timezone.utc)


def serialize_notification(notification: Notification) -> NotificationRead:
    return NotificationRead(
        id=str(notification.id),
        type=notification.type.value,
        period=notification.period,
        payload=notification.payload or {},
        read_at=notification.read_at,
        created_at=notification.created_at,
    )


def serialize_token(token: PushToken) -> PushTokenRead:
    return PushTokenRead(
        id=str(token.id), token=token.token, platform=token.platform.value
    )


def list_notifications(db: Session, user_id) -> NotificationListResponse:
    items = (
        db.query(Notification)
        .filter(Notification.user_id == user_id)
        .order_by(Notification.created_at.desc())
        .all()
    )
    unread = sum(1 for item in items if item.read_at is None)
    return NotificationListResponse(
        items=[serialize_notification(item) for item in items], unread_count=unread
    )


def _get_notification(db: Session, user_id, notification_id) -> Notification:
    notification = (
        db.query(Notification)
        .filter(Notification.id == notification_id, Notification.user_id == user_id)
        .first()
    )
    if notification is None:
        raise finance_error(404, "notification_not_found", "La notificación no existe.")
    return notification


def mark_read(db: Session, user_id, notification_id) -> NotificationRead:
    notification = _get_notification(db, user_id, notification_id)
    if notification.read_at is None:
        notification.read_at = _now()
        db.commit()
        db.refresh(notification)
    return serialize_notification(notification)


def mark_all_read(db: Session, user_id) -> NotificationListResponse:
    db.query(Notification).filter(
        Notification.user_id == user_id, Notification.read_at.is_(None)
    ).update({Notification.read_at: _now()})
    db.commit()
    return list_notifications(db, user_id)


def register_push_token(db: Session, user_id, payload: PushTokenCreate) -> PushTokenRead:
    token = db.query(PushToken).filter(PushToken.token == payload.token).first()
    if token is None:
        token = PushToken(
            user_id=user_id,
            token=payload.token,
            platform=PushPlatformEnum(payload.platform),
        )
        db.add(token)
    else:
        token.user_id = user_id
        token.platform = PushPlatformEnum(payload.platform)
    db.commit()
    db.refresh(token)
    return serialize_token(token)


def delete_push_token(db: Session, user_id, token_value: str) -> None:
    token = (
        db.query(PushToken)
        .filter(PushToken.token == token_value, PushToken.user_id == user_id)
        .first()
    )
    if token is not None:
        db.delete(token)
        db.commit()


def _is_closed(db: Session, family_id, period: str | None) -> bool:
    if not period:
        return False
    return (
        db.query(MonthlyClose)
        .filter(MonthlyClose.family_id == family_id, MonthlyClose.period == period)
        .first()
        is not None
    )


def create_month_close_notifications(db: Session, family_id, period: str) -> list[Notification]:
    # Closing the month silences the reminder for the whole family.
    if _is_closed(db, family_id, period):
        return []

    admins = (
        db.query(Membership)
        .filter(
            Membership.family_id == family_id,
            Membership.role == RoleEnum.admin,
            Membership.estado == StatusEnum.activo,
        )
        .all()
    )
    created: list[Notification] = []
    for membership in admins:
        existing = (
            db.query(Notification)
            .filter(
                Notification.family_id == family_id,
                Notification.user_id == membership.user_id,
                Notification.type == NotificationTypeEnum.month_close,
                Notification.period == period,
            )
            .first()
        )
        if existing is not None:
            continue
        notification = Notification(
            family_id=family_id,
            user_id=membership.user_id,
            type=NotificationTypeEnum.month_close,
            period=period,
            payload={"period": period},
        )
        db.add(notification)
        created.append(notification)
    if created:
        db.commit()
    return created


def create_month_close_notifications_all(db: Session, period: str) -> int:
    families = (
        db.query(Family.id).filter(Family.estado == FamilyStatusEnum.activo).all()
    )
    total = 0
    for (family_id,) in families:
        total += len(create_month_close_notifications(db, family_id, period))
    return total


def send_pending_pushes(db: Session) -> int:
    pending = (
        db.query(Notification)
        .filter(Notification.pushed_at.is_(None))
        .order_by(Notification.created_at.asc())
        .all()
    )
    sent = 0
    for notification in pending:
        if _is_closed(db, notification.family_id, notification.period):
            # The family already closed that month: drop the push silently.
            notification.pushed_at = _now()
            continue
        tokens = db.query(PushToken).filter(PushToken.user_id == notification.user_id).all()
        if tokens:
            messages = [
                {
                    "to": token.token,
                    "title": MONTH_CLOSE_TITLE,
                    "body": MONTH_CLOSE_BODY.format(period=notification.period or ""),
                    "data": {"type": notification.type.value, "period": notification.period},
                }
                for token in tokens
            ]
            try:
                requests.post(settings.EXPO_PUSH_URL, json=messages, timeout=10)
            except requests.RequestException:
                continue
        notification.pushed_at = _now()
        sent += 1
    db.commit()
    return sent
