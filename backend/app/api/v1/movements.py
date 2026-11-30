from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.core.deps import get_db, require_active_membership
from app.schemas.movement import (
    MovementCreate,
    MovementListResponse,
    MovementRead,
    MovementSummaryResponse,
    MovementUpdate,
)
from app.services import movement_service

router = APIRouter()


@router.get("", response_model=MovementListResponse)
def list_movements(
    period: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}$"),
    category_id: UUID | None = None,
    product_id: UUID | None = None,
    author_user_id: UUID | None = None,
    q: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    membership: dict = Depends(require_active_membership),
):
    return movement_service.list_movements(
        db,
        membership["user_id"],
        membership["family_id"],
        membership["role"],
        period=period,
        category_id=category_id,
        product_id=product_id,
        author_user_id=author_user_id,
        q=q,
        limit=limit,
        offset=offset,
    )


@router.get("/summary", response_model=MovementSummaryResponse)
def movement_summary(
    period: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}$"),
    db: Session = Depends(get_db),
    membership: dict = Depends(require_active_membership),
):
    return movement_service.summary(
        db, membership["user_id"], membership["family_id"], membership["role"], period=period
    )


@router.get("/{movement_id}", response_model=MovementRead)
def get_movement(
    movement_id: UUID,
    db: Session = Depends(get_db),
    membership: dict = Depends(require_active_membership),
):
    return movement_service.get_movement(
        db, membership["user_id"], membership["role"], membership["family_id"], movement_id
    )


@router.post("", response_model=MovementRead, status_code=201)
def create_movement(
    payload: MovementCreate,
    response: Response,
    db: Session = Depends(get_db),
    membership: dict = Depends(require_active_membership),
):
    movement, created = movement_service.create_movement(
        db, membership["user_id"], membership["family_id"], payload
    )
    if not created:
        response.status_code = 200
    return movement


@router.patch("/{movement_id}", response_model=MovementRead)
def update_movement(
    movement_id: UUID,
    payload: MovementUpdate,
    db: Session = Depends(get_db),
    membership: dict = Depends(require_active_membership),
):
    return movement_service.update_movement(
        db,
        membership["user_id"],
        membership["role"],
        membership["family_id"],
        movement_id,
        payload,
    )


@router.delete("/{movement_id}", status_code=204)
def delete_movement(
    movement_id: UUID,
    db: Session = Depends(get_db),
    membership: dict = Depends(require_active_membership),
):
    movement_service.delete_movement(
        db, membership["user_id"], membership["role"], membership["family_id"], movement_id
    )


@router.post("/{movement_id}/restore", response_model=MovementRead)
def restore_movement(
    movement_id: UUID,
    db: Session = Depends(get_db),
    membership: dict = Depends(require_active_membership),
):
    return movement_service.restore_movement(
        db, membership["user_id"], membership["role"], membership["family_id"], movement_id
    )
