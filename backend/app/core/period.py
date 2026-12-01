"""Monthly period and edit-window rules (Constitution v1.2.0)."""

from datetime import date, datetime
from zoneinfo import ZoneInfo

from app.core.config import settings
from app.models.membership import RoleEnum
from app.models.monthly_close import MonthlyClose


def now() -> datetime:
    return datetime.now(ZoneInfo(settings.APP_TIMEZONE))


def today() -> date:
    return now().date()


def period_of(value: date) -> str:
    return f"{value.year:04d}-{value.month:02d}"


def parse_period(period: str) -> tuple[int, int]:
    try:
        year_str, month_str = period.split("-", 1)
        year = int(year_str)
        month = int(month_str)
    except (ValueError, AttributeError):
        raise ValueError("period_invalid") from None
    if len(year_str) != 4 or len(month_str) != 2 or not 1 <= month <= 12:
        raise ValueError("period_invalid")
    return year, month


def current_period(on: date | None = None) -> str:
    return period_of(on or today())


def previous_period(on: date | None = None) -> str:
    reference = on or today()
    if reference.month == 1:
        return f"{reference.year - 1:04d}-12"
    return f"{reference.year:04d}-{reference.month - 1:02d}"


def month_bounds(period: str) -> tuple[date, date]:
    """First day of ``period`` and first day of the following month (exclusive end)."""

    year, month = parse_period(period)
    start = date(year, month, 1)
    if month == 12:
        return start, date(year + 1, 1, 1)
    return start, date(year, month + 1, 1)


def grace_end(period: str) -> date | None:
    """Day 7 of the month following ``period``; None if the period is malformed."""

    year, month = parse_period(period)
    if month == 12:
        return date(year + 1, 1, 7)
    return date(year, month + 1, 7)


def _has_close(db, family_id, period: str) -> bool:
    return (
        db.query(MonthlyClose)
        .filter(MonthlyClose.family_id == family_id, MonthlyClose.period == period)
        .first()
        is not None
    )


def is_editable(db, family_id, period: str, on: date | None = None) -> bool:
    reference = on or today()
    if period == current_period(reference):
        return True
    if period == previous_period(reference) and reference.day <= 7:
        return not _has_close(db, family_id, period)
    return False


def can_close(db, family_id, period: str, role, on: date | None = None) -> bool:
    reference = on or today()
    role_value = role.value if isinstance(role, RoleEnum) else role
    if role_value != RoleEnum.admin.value:
        return False
    if period != previous_period(reference) or reference.day > 7:
        return False
    return not _has_close(db, family_id, period)
