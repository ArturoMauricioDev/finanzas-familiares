from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.deps import get_db, require_active_membership
from app.schemas.month import MonthListResponse, MonthStatusRead
from app.services import month_service

router = APIRouter()


@router.get("", response_model=MonthListResponse)
def list_months(
    count: int = Query(default=3, ge=1, le=12),
    db: Session = Depends(get_db),
    membership: dict = Depends(require_active_membership),
):
    return month_service.list_months(db, membership["family_id"], membership["role"], count=count)


@router.post("/{period}/close", response_model=MonthStatusRead)
def close_month(
    period: str,
    db: Session = Depends(get_db),
    membership: dict = Depends(require_active_membership),
):
    return month_service.close_month(
        db, membership["user_id"], membership["family_id"], membership["role"], period
    )
