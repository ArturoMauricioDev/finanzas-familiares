from datetime import datetime, timezone
from decimal import Decimal
from uuid import UUID

from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core.errors import finance_error
from app.core.period import is_editable, month_bounds, period_of, today
from app.models.category import Category, Product
from app.models.membership import RoleEnum
from app.models.movement import Movement
from app.models.user import User
from app.schemas.movement import (
    AuthorBrief,
    CategoryBreakdown,
    CategoryBrief,
    MovementCreate,
    MovementDay,
    MovementListResponse,
    MovementRead,
    MovementSummaryResponse,
    MovementTotals,
    MovementUpdate,
    ProductBrief,
)

CENTS = Decimal("0.01")
ZERO = Decimal("0.00")


def _is_admin(role) -> bool:
    return (role.value if isinstance(role, RoleEnum) else role) == RoleEnum.admin.value


def _money(value) -> Decimal:
    return (Decimal(value) if value is not None else ZERO).quantize(CENTS)


def serialize_movement(db: Session, movement: Movement) -> MovementRead:
    category = db.query(Category).filter(Category.id == movement.category_id).first()
    author = db.query(User).filter(User.id == movement.author_user_id).first()
    product = None
    if movement.product_id is not None:
        product = db.query(Product).filter(Product.id == movement.product_id).first()

    return MovementRead(
        id=str(movement.id),
        tipo=movement.tipo.value,
        monto=movement.monto,
        category=CategoryBrief(
            id=str(category.id), nombre=category.nombre, icono=category.icono
        ),
        product=(
            ProductBrief(id=str(product.id), nombre=product.nombre) if product is not None else None
        ),
        fecha=movement.fecha,
        nota=movement.nota,
        author=AuthorBrief(
            user_id=str(author.id), nombre_visualizacion=author.nombre_visualizacion
        ),
        client_id=str(movement.client_id) if movement.client_id is not None else None,
        created_at=movement.created_at,
        updated_at=movement.updated_at,
        deleted_at=movement.deleted_at,
    )


def _get_movement(db: Session, family_id, movement_id) -> Movement:
    movement = (
        db.query(Movement)
        .filter(
            Movement.id == movement_id,
            Movement.family_id == family_id,
            Movement.deleted_at.is_(None),
        )
        .first()
    )
    if movement is None:
        raise finance_error(404, "movement_not_found", "El movimiento no existe.")
    return movement


def _get_deleted_movement(db: Session, family_id, movement_id) -> Movement:
    movement = (
        db.query(Movement)
        .filter(Movement.id == movement_id, Movement.family_id == family_id)
        .first()
    )
    if movement is None:
        raise finance_error(404, "movement_not_found", "El movimiento no existe.")
    return movement


def _assert_author_or_admin(movement: Movement, user_id, role) -> None:
    if not _is_admin(role) and movement.author_user_id != user_id:
        raise finance_error(
            403,
            "forbidden_movement",
            "Solo quien registró el movimiento o un administrador puede modificarlo.",
        )


def _category_for(db: Session, family_id, category_id, client_id=None) -> Category:
    category = (
        db.query(Category)
        .filter(
            Category.id == category_id,
            Category.family_id == family_id,
            Category.archived_at.is_(None),
        )
        .first()
    )
    if category is None:
        meta = {"client_id": str(client_id)} if client_id is not None else None
        raise finance_error(
            409, "category_not_available", "La categoría ya no está disponible.", meta
        )
    return category


def _product_for(db: Session, family_id, category: Category, product_id) -> Product:
    product = (
        db.query(Product)
        .filter(
            Product.id == product_id,
            Product.family_id == family_id,
            Product.category_id == category.id,
        )
        .first()
    )
    if product is None:
        raise finance_error(
            422, "product_not_available", "El producto no pertenece a la categoría."
        )
    return product


def _assert_editable(db: Session, family_id, period: str) -> None:
    if not is_editable(db, family_id, period):
        raise finance_error(
            409, "period_closed", "El mes ya está cerrado.", {"period": period}
        )


def create_movement(db: Session, user_id, family_id, payload: MovementCreate):
    period = period_of(payload.fecha)
    _assert_editable(db, family_id, period)

    if payload.client_id is not None:
        existing = (
            db.query(Movement)
            .filter(
                Movement.family_id == family_id,
                Movement.client_id == payload.client_id,
            )
            .first()
        )
        if existing is not None:
            return serialize_movement(db, existing), False

    category = _category_for(db, family_id, payload.category_id, payload.client_id)
    if category.tipo.value != payload.tipo:
        raise finance_error(
            422,
            "category_not_available",
            "La categoría no corresponde al tipo de movimiento.",
        )

    if payload.product_id is not None:
        _product_for(db, family_id, category, payload.product_id)

    if not payload.allow_duplicate:
        duplicate = (
            db.query(Movement)
            .filter(
                Movement.family_id == family_id,
                Movement.fecha == payload.fecha,
                Movement.monto == payload.monto,
                Movement.category_id == category.id,
                Movement.deleted_at.is_(None),
            )
            .first()
        )
        if duplicate is not None:
            raise finance_error(
                409,
                "duplicate_movement",
                "Ya existe un movimiento con el mismo día, monto y categoría.",
                {"movement_id": str(duplicate.id)},
            )

    movement = Movement(
        family_id=family_id,
        author_user_id=user_id,
        tipo=payload.tipo,
        monto=payload.monto,
        category_id=category.id,
        product_id=payload.product_id,
        fecha=payload.fecha,
        nota=payload.nota,
        client_id=payload.client_id,
    )
    db.add(movement)
    db.commit()
    db.refresh(movement)
    return serialize_movement(db, movement), True


def _visible_query(
    db: Session,
    family_id,
    *,
    period: str | None = None,
    category_id=None,
    product_id=None,
    author_user_id=None,
    q: str | None = None,
):
    query = db.query(Movement).filter(
        Movement.family_id == family_id, Movement.deleted_at.is_(None)
    )
    if period:
        start, end = month_bounds(period)
        query = query.filter(Movement.fecha >= start, Movement.fecha < end)
    if category_id:
        query = query.filter(Movement.category_id == category_id)
    if product_id:
        query = query.filter(Movement.product_id == product_id)
    if author_user_id:
        query = query.filter(Movement.author_user_id == author_user_id)
    if q:
        like = f"%{q.strip().lower()}%"
        product_ids = db.query(Product.id).filter(func.lower(Product.nombre).like(like))
        query = query.filter(
            or_(func.lower(Movement.nota).like(like), Movement.product_id.in_(product_ids))
        )
    return query


def _aggregate(db: Session, query) -> MovementTotals:
    rows = (
        query.with_entities(Movement.tipo, func.coalesce(func.sum(Movement.monto), 0))
        .group_by(Movement.tipo)
        .all()
    )
    sums = {tipo.value if hasattr(tipo, "value") else tipo: _money(total) for tipo, total in rows}
    income = sums.get("income", ZERO)
    expense = sums.get("expense", ZERO)
    return MovementTotals(income=income, expense=expense, balance=income - expense)


def list_movements(
    db: Session,
    user_id,
    family_id,
    role,
    *,
    period: str | None = None,
    category_id=None,
    product_id=None,
    author_user_id=None,
    q: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> MovementListResponse:
    admin = _is_admin(role)
    period = period or period_of(today())

    scope_author = None
    if not admin:
        if author_user_id is not None and str(author_user_id) != str(user_id):
            raise finance_error(
                403,
                "author_filter_forbidden",
                "Solo un administrador puede filtrar por integrante.",
            )
        scope_author = user_id
    else:
        scope_author = author_user_id

    own_query = _visible_query(
        db,
        family_id,
        period=period,
        category_id=category_id,
        product_id=product_id,
        author_user_id=scope_author,
        q=q,
    )
    family_query = _visible_query(
        db,
        family_id,
        period=period,
        category_id=category_id,
        product_id=product_id,
        q=q,
    )

    totals = _aggregate(db, own_query)
    family_totals = totals if admin else _aggregate(db, family_query)

    total_count = own_query.count()
    page = (
        own_query.order_by(Movement.fecha.desc(), Movement.created_at.desc())
        .limit(limit)
        .offset(offset)
        .all()
    )

    days: list[MovementDay] = []
    current: MovementDay | None = None
    for movement in page:
        if current is None or current.fecha != movement.fecha:
            current = MovementDay(
                fecha=movement.fecha,
                totals=MovementTotals(income=ZERO, expense=ZERO, balance=ZERO),
                movements=[],
            )
            days.append(current)
        read = serialize_movement(db, movement)
        current.movements.append(read)
        if read.tipo == "income":
            current.totals.income = current.totals.income + read.monto
        else:
            current.totals.expense = current.totals.expense + read.monto
        current.totals.balance = current.totals.income - current.totals.expense

    return MovementListResponse(
        period=period,
        scope="family" if admin else "self",
        editable=is_editable(db, family_id, period),
        days=days,
        totals=totals,
        family_totals=family_totals,
        total_count=total_count,
        limit=limit,
        offset=offset,
        has_more=offset + len(page) < total_count,
    )


def get_movement(db: Session, user_id, role, family_id, movement_id) -> MovementRead:
    movement = _get_movement(db, family_id, movement_id)
    _assert_author_or_admin(movement, user_id, role)
    return serialize_movement(db, movement)


def summary(
    db: Session, user_id, family_id, role, period: str | None = None
) -> MovementSummaryResponse:
    admin = _is_admin(role)
    period = period or period_of(today())

    scope_author = None if admin else user_id
    own_query = _visible_query(db, family_id, period=period, author_user_id=scope_author)
    family_query = _visible_query(db, family_id, period=period)

    totals = _aggregate(db, own_query)
    family_totals = totals if admin else _aggregate(db, family_query)

    breakdown_source = family_query if admin else own_query
    rows = (
        breakdown_source.with_entities(
            Movement.category_id, Movement.tipo, func.coalesce(func.sum(Movement.monto), 0)
        )
        .group_by(Movement.category_id, Movement.tipo)
        .all()
    )
    by_category: dict[UUID, CategoryBreakdown] = {}
    for category_id, tipo, total in rows:
        category = db.query(Category).filter(Category.id == category_id).first()
        if category is None:
            continue
        entry = by_category.get(category_id)
        if entry is None:
            entry = CategoryBreakdown(
                category=CategoryBrief(
                    id=str(category.id), nombre=category.nombre, icono=category.icono
                ),
                income=ZERO,
                expense=ZERO,
                total=ZERO,
            )
            by_category[category_id] = entry
        amount = _money(total)
        if (tipo.value if hasattr(tipo, "value") else tipo) == "income":
            entry.income = entry.income + amount
        else:
            entry.expense = entry.expense + amount
        entry.total = entry.income - entry.expense

    last = (
        breakdown_source.order_by(Movement.fecha.desc(), Movement.created_at.desc())
        .first()
    )

    return MovementSummaryResponse(
        period=period,
        scope="family" if admin else "self",
        editable=is_editable(db, family_id, period),
        totals=totals,
        family_totals=family_totals,
        by_category=sorted(
            by_category.values(), key=lambda item: abs(item.total), reverse=True
        ),
        last_movement=serialize_movement(db, last) if last is not None else None,
    )


def update_movement(
    db: Session, user_id, role, family_id, movement_id, payload: MovementUpdate
) -> MovementRead:
    movement = _get_movement(db, family_id, movement_id)
    _assert_author_or_admin(movement, user_id, role)
    _assert_editable(db, family_id, period_of(movement.fecha))

    data = payload.model_dump(exclude_unset=True)

    target_tipo = data.get("tipo", movement.tipo.value)
    target_fecha = data.get("fecha", movement.fecha)
    _assert_editable(db, family_id, period_of(target_fecha))

    category = db.query(Category).filter(Category.id == movement.category_id).first()
    category_id = data.get("category_id")
    if category_id is not None:
        category = _category_for(db, family_id, category_id)
    if category.tipo.value != target_tipo:
        raise finance_error(
            422, "category_not_available", "La categoría no corresponde al tipo de movimiento."
        )

    product_id = data.get("product_id", movement.product_id)
    if product_id is not None:
        if target_tipo != "expense":
            raise finance_error(422, "category_not_expense", "Los ingresos no tienen productos.")
        _product_for(db, family_id, category, product_id)

    movement.tipo = target_tipo
    movement.fecha = target_fecha
    movement.category_id = category.id
    movement.product_id = product_id
    if "monto" in data:
        movement.monto = data["monto"]
    if "nota" in data:
        movement.nota = data["nota"]

    db.commit()
    db.refresh(movement)
    return serialize_movement(db, movement)


def delete_movement(db: Session, user_id, role, family_id, movement_id) -> None:
    movement = _get_movement(db, family_id, movement_id)
    _assert_author_or_admin(movement, user_id, role)
    _assert_editable(db, family_id, period_of(movement.fecha))
    movement.deleted_at = datetime.now(timezone.utc)
    db.commit()


def restore_movement(db: Session, user_id, role, family_id, movement_id) -> MovementRead:
    movement = _get_deleted_movement(db, family_id, movement_id)
    _assert_author_or_admin(movement, user_id, role)
    if movement.deleted_at is None:
        raise finance_error(409, "not_deleted", "El movimiento no está eliminado.")
    _assert_editable(db, family_id, period_of(movement.fecha))
    movement.deleted_at = None
    db.commit()
    db.refresh(movement)
    return serialize_movement(db, movement)
