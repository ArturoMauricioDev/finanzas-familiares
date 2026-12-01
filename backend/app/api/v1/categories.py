from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.core.deps import get_db, require_active_membership
from app.schemas.category import (
    CategoryCreate,
    CategoryListResponse,
    CategoryRead,
    CategoryUpdate,
    ProductCreate,
    ProductListResponse,
    ProductRead,
)
from app.services import category_service

router = APIRouter()


@router.get("", response_model=CategoryListResponse)
def list_categories(
    tipo: str | None = Query(default=None, pattern="^(expense|income)$"),
    include_archived: bool = False,
    db: Session = Depends(get_db),
    membership: dict = Depends(require_active_membership),
):
    return category_service.list_categories(
        db, membership["family_id"], tipo=tipo, include_archived=include_archived
    )


@router.post("", response_model=CategoryRead, status_code=201)
def create_category(
    payload: CategoryCreate,
    db: Session = Depends(get_db),
    membership: dict = Depends(require_active_membership),
):
    return category_service.create_category(
        db, membership["family_id"], membership["role"], payload
    )


@router.patch("/{category_id}", response_model=CategoryRead)
def update_category(
    category_id: UUID,
    payload: CategoryUpdate,
    db: Session = Depends(get_db),
    membership: dict = Depends(require_active_membership),
):
    return category_service.update_category(
        db, membership["family_id"], membership["role"], category_id, payload
    )


@router.post("/{category_id}/archive", response_model=CategoryRead)
def archive_category(
    category_id: UUID,
    db: Session = Depends(get_db),
    membership: dict = Depends(require_active_membership),
):
    return category_service.archive_category(
        db, membership["family_id"], membership["role"], category_id
    )


@router.get("/{category_id}/products", response_model=ProductListResponse)
def list_products(
    category_id: UUID,
    q: str | None = Query(default=None, max_length=80),
    db: Session = Depends(get_db),
    membership: dict = Depends(require_active_membership),
):
    return category_service.list_products(db, membership["family_id"], category_id, q=q)


@router.post("/{category_id}/products", response_model=ProductRead, status_code=201)
def create_product(
    category_id: UUID,
    payload: ProductCreate,
    response: Response,
    db: Session = Depends(get_db),
    membership: dict = Depends(require_active_membership),
):
    product, created = category_service.create_product(
        db, membership["user_id"], membership["family_id"], category_id, payload
    )
    if not created:
        response.status_code = 200
    return product
