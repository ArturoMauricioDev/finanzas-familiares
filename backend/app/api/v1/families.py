from uuid import UUID

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_db
from app.schemas.family import (
    CreateFamilyRequest,
    FamilyCreateResponse,
    FamilyDetailResponse,
    FamilyLifecycleResponse,
)
from app.services import family_service

router = APIRouter()


@router.post("", response_model=FamilyCreateResponse, status_code=201)
def create_family(
    request: CreateFamilyRequest,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    return family_service.create_family(db, current_user["user_id"], request)


@router.get("/me", response_model=FamilyDetailResponse)
def get_my_family(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    return family_service.get_family_detail(db, current_user["user_id"])


@router.post("/me/puesta-en-marcha/seen", status_code=204)
def mark_setup_card_seen(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    family_service.mark_setup_card_seen(db, current_user["user_id"])
    return Response(status_code=204)


@router.post("/me/leave", response_model=FamilyLifecycleResponse)
def leave_family(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    return family_service.leave_family(db, current_user["user_id"])


@router.delete("/me", response_model=FamilyLifecycleResponse)
def delete_family(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    return family_service.delete_family(db, current_user["user_id"])


@router.post("/me/members/{user_id}/promote")
def promote_member(
    user_id: UUID,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    return family_service.promote_member(db, current_user["user_id"], user_id)


@router.post("/me/members/{user_id}/revoke-admin")
def revoke_member_admin(
    user_id: UUID,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    return family_service.revoke_member_admin(db, current_user["user_id"], user_id)


@router.delete("/me/members/{user_id}")
def remove_member(
    user_id: UUID,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    return family_service.remove_member(db, current_user["user_id"], user_id)
