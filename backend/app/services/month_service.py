from app.core.errors import finance_error
from app.core.period import (
    can_close,
    current_period,
    grace_end,
    is_editable,
    parse_period,
)
from app.models.membership import RoleEnum
from app.models.monthly_close import MonthlyClose
from app.schemas.month import MonthListResponse, MonthStatusRead


def _is_admin(role) -> bool:
    return (role.value if isinstance(role, RoleEnum) else role) == RoleEnum.admin.value


def _status(db, family_id, period: str, role) -> MonthStatusRead:
    closed = (
        db.query(MonthlyClose)
        .filter(MonthlyClose.family_id == family_id, MonthlyClose.period == period)
        .first()
        is not None
    )
    return MonthStatusRead(
        period=period,
        editable=is_editable(db, family_id, period),
        closed=closed,
        grace_ends_on=grace_end(period),
        can_close=can_close(db, family_id, period, role),
    )


def serialize_close(close: MonthlyClose) -> MonthStatusRead:
    return MonthStatusRead(
        period=close.period,
        editable=False,
        closed=True,
        grace_ends_on=grace_end(close.period),
        can_close=False,
    )


def list_months(db, family_id, role, count: int = 3) -> MonthListResponse:
    period = current_period()
    items: list[MonthStatusRead] = []
    for _ in range(max(1, count)):
        items.append(_status(db, family_id, period, role))
        period = _previous(period)
    return MonthListResponse(items=items)


def _previous(period: str) -> str:
    year, month = parse_period(period)
    if month == 1:
        return f"{year - 1:04d}-12"
    return f"{year:04d}-{month - 1:02d}"


def close_month(db, user_id, family_id, role, period: str) -> MonthStatusRead:
    if not _is_admin(role):
        raise finance_error(403, "admin_only", "Solo quien administra puede hacer esto.")
    parse_period(period)

    existing = (
        db.query(MonthlyClose)
        .filter(MonthlyClose.family_id == family_id, MonthlyClose.period == period)
        .first()
    )
    if existing is not None:
        return serialize_close(existing)

    if not can_close(db, family_id, period, role):
        raise finance_error(409, "period_not_closable", "Este mes no se puede cerrar.")

    close = MonthlyClose(family_id=family_id, period=period, closed_by=user_id)
    db.add(close)
    db.commit()
    db.refresh(close)
    return serialize_close(close)
