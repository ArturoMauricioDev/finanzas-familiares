from datetime import datetime, timezone

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.errors import finance_error
from app.core.text import normalize_name
from app.models.category import Category, CategoryTypeEnum, Product
from app.models.membership import RoleEnum
from app.schemas.category import (
    CategoryCreate,
    CategoryListResponse,
    CategoryRead,
    CategoryUpdate,
    ProductCreate,
    ProductListResponse,
    ProductRead,
)


def _is_admin(role) -> bool:
    return (role.value if isinstance(role, RoleEnum) else role) == RoleEnum.admin.value


def _assert_admin(role) -> None:
    if not _is_admin(role):
        raise finance_error(403, "admin_only", "Solo quien administra puede hacer esto.")


def _to_read(category: Category, product_count: int = 0) -> CategoryRead:
    return CategoryRead(
        id=str(category.id),
        tipo=category.tipo.value,
        nombre=category.nombre,
        icono=category.icono,
        color_rol=category.color_rol,
        orden=category.orden,
        seed_key=category.seed_key,
        archived_at=category.archived_at,
        product_count=product_count,
    )


def list_categories(
    db: Session,
    family_id,
    tipo: str | None = None,
    include_archived: bool = False,
) -> CategoryListResponse:
    query = db.query(Category).filter(Category.family_id == family_id)
    if tipo:
        query = query.filter(Category.tipo == tipo)
    if not include_archived:
        query = query.filter(Category.archived_at.is_(None))

    categories = query.order_by(Category.orden.asc(), Category.nombre.asc()).all()

    product_counts = dict(
        db.query(Product.category_id, func.count(Product.id))
        .filter(Product.family_id == family_id)
        .group_by(Product.category_id)
        .all()
    )

    return CategoryListResponse(
        items=[_to_read(category, product_counts.get(category.id, 0)) for category in categories]
    )


def _get_category(db: Session, family_id, category_id) -> Category:
    category = (
        db.query(Category)
        .filter(Category.id == category_id, Category.family_id == family_id)
        .first()
    )
    if category is None:
        raise finance_error(404, "category_not_found", "La categoría no existe.")
    return category


def _assert_unique_name(db: Session, family_id, tipo, normalized: str, exclude_id=None) -> None:
    query = db.query(Category).filter(
        Category.family_id == family_id,
        Category.tipo == tipo,
        Category.nombre_normalizado == normalized,
    )
    if exclude_id is not None:
        query = query.filter(Category.id != exclude_id)
    if query.first() is not None:
        raise finance_error(409, "category_duplicate", "Ya existe una categoría con ese nombre.")


def create_category(db: Session, family_id, role, payload: CategoryCreate) -> CategoryRead:
    _assert_admin(role)
    normalized = normalize_name(payload.nombre)
    _assert_unique_name(db, family_id, payload.tipo, normalized)

    max_orden = (
        db.query(func.coalesce(func.max(Category.orden), -1))
        .filter(Category.family_id == family_id, Category.tipo == payload.tipo)
        .scalar()
    )
    category = Category(
        family_id=family_id,
        tipo=CategoryTypeEnum(payload.tipo),
        nombre=payload.nombre,
        nombre_normalizado=normalized,
        icono=payload.icono,
        color_rol=payload.color_rol,
        orden=(max_orden or -1) + 1,
        seed_key=None,
    )
    db.add(category)
    db.commit()
    db.refresh(category)
    return _to_read(category)


def update_category(
    db: Session, family_id, role, category_id, payload: CategoryUpdate
) -> CategoryRead:
    _assert_admin(role)
    category = _get_category(db, family_id, category_id)
    data = payload.model_dump(exclude_unset=True)

    if data.get("nombre") is not None:
        normalized = normalize_name(data["nombre"])
        _assert_unique_name(db, family_id, category.tipo, normalized, exclude_id=category.id)
        category.nombre = data["nombre"]
        category.nombre_normalizado = normalized
    if data.get("icono") is not None:
        category.icono = data["icono"]
    if data.get("color_rol") is not None:
        category.color_rol = data["color_rol"]

    db.commit()
    db.refresh(category)
    return _to_read(category)


def archive_category(db: Session, family_id, role, category_id) -> CategoryRead:
    _assert_admin(role)
    category = _get_category(db, family_id, category_id)
    if category.archived_at is None:
        category.archived_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(category)
    return _to_read(category)


def list_products(db: Session, family_id, category_id, q: str | None = None) -> ProductListResponse:
    _get_category(db, family_id, category_id)
    query = db.query(Product).filter(
        Product.family_id == family_id, Product.category_id == category_id
    )
    if q:
        query = query.filter(Product.nombre_normalizado.like(f"%{normalize_name(q)}%"))
    products = query.order_by(Product.nombre.asc()).all()
    return ProductListResponse(
        items=[
            ProductRead(
                id=str(product.id),
                category_id=str(product.category_id),
                nombre=product.nombre,
            )
            for product in products
        ]
    )


def create_product(db: Session, user_id, family_id, category_id, payload: ProductCreate):
    category = _get_category(db, family_id, category_id)
    if category.tipo != CategoryTypeEnum.expense:
        raise finance_error(422, "category_not_expense", "Los ingresos no tienen productos.")
    if category.archived_at is not None:
        raise finance_error(409, "category_archived", "La categoría está archivada.")

    normalized = normalize_name(payload.nombre)
    existing = (
        db.query(Product)
        .filter(Product.category_id == category.id, Product.nombre_normalizado == normalized)
        .first()
    )
    if existing is not None:
        return (
            ProductRead(
                id=str(existing.id), category_id=str(existing.category_id), nombre=existing.nombre
            ),
            False,
        )

    product = Product(
        family_id=family_id,
        category_id=category.id,
        nombre=payload.nombre,
        nombre_normalizado=normalized,
        created_by=user_id,
    )
    db.add(product)
    db.commit()
    db.refresh(product)
    return (
        ProductRead(
            id=str(product.id),
            category_id=str(product.category_id),
            nombre=product.nombre,
        ),
        True,
    )
