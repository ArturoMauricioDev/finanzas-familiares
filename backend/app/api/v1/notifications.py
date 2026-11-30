from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.deps import get_db, require_active_membership
from app.schemas.notification import (
    NotificationListResponse,
    NotificationRead,
    PushTokenCreate,
    PushTokenRead,
)
from app.services import notification_service

router = APIRouter()


@router.get("", response_model=NotificationListResponse)
def list_notifications(
    db: Session = Depends(get_db),
    membership: dict = Depends(require_active_membership),
):
    return notification_service.list_notifications(db, membership["user_id"])


@router.post("/read-all", response_model=NotificationListResponse)
def mark_all_read(
    db: Session = Depends(get_db),
    membership: dict = Depends(require_active_membership),
):
    return notification_service.mark_all_read(db, membership["user_id"])


@router.post("/{notification_id}/read", response_model=NotificationRead)
def mark_read(
    notification_id: UUID,
    db: Session = Depends(get_db),
    membership: dict = Depends(require_active_membership),
):
    return notification_service.mark_read(db, membership["user_id"], notification_id)


@router.post("/push-tokens", response_model=PushTokenRead)
def register_push_token(
    payload: PushTokenCreate,
    db: Session = Depends(get_db),
    membership: dict = Depends(require_active_membership),
):
    return notification_service.register_push_token(db, membership["user_id"], payload)


@router.delete("/push-tokens/{token}", status_code=204)
def delete_push_token(
    token: str,
    db: Session = Depends(get_db),
    membership: dict = Depends(require_active_membership),
):
    notification_service.delete_push_token(db, membership["user_id"], token)
