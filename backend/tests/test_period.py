import uuid
from datetime import date

from app.core.period import (
    can_close,
    current_period,
    grace_end,
    is_editable,
    period_of,
    previous_period,
)
from app.models.monthly_close import MonthlyClose


def test_period_of_formats_year_and_month():
    assert period_of(date(2026, 11, 30)) == "2026-11"
    assert period_of(date(2026, 1, 5)) == "2026-01"


def test_current_and_previous_period_handle_year_boundary():
    reference = date(2026, 1, 5)
    assert current_period(reference) == "2026-01"
    assert previous_period(reference) == "2025-12"
    assert previous_period(date(2026, 11, 30)) == "2026-10"


def test_grace_end_is_day_seven_of_next_month():
    assert grace_end("2026-10") == date(2026, 11, 7)
    assert grace_end("2026-12") == date(2027, 1, 7)


def test_current_month_is_editable(db):
    family_id = uuid.uuid4()
    assert is_editable(db, family_id, "2026-11", on=date(2026, 11, 15)) is True


def test_previous_month_editable_through_day_seven(db):
    family_id = uuid.uuid4()
    assert is_editable(db, family_id, "2026-10", on=date(2026, 11, 7)) is True


def test_previous_month_not_editable_from_day_eight(db):
    family_id = uuid.uuid4()
    assert is_editable(db, family_id, "2026-10", on=date(2026, 11, 8)) is False


def test_closed_previous_month_is_not_editable(db):
    family_id = uuid.uuid4()
    db.add(
        MonthlyClose(
            family_id=family_id,
            period="2026-10",
            closed_by=uuid.uuid4(),
        )
    )
    db.commit()
    assert is_editable(db, family_id, "2026-10", on=date(2026, 11, 3)) is False


def test_only_admin_can_close_previous_month_within_grace(db):
    family_id = uuid.uuid4()
    reference = date(2026, 11, 3)
    assert can_close(db, family_id, "2026-10", "admin", on=reference) is True
    assert can_close(db, family_id, "2026-10", "member", on=reference) is False
    assert can_close(db, family_id, "2026-11", "admin", on=reference) is False


def test_cannot_close_after_grace_or_twice(db):
    family_id = uuid.uuid4()
    assert can_close(db, family_id, "2026-10", "admin", on=date(2026, 11, 8)) is False

    db.add(MonthlyClose(family_id=family_id, period="2026-10", closed_by=uuid.uuid4()))
    db.commit()
    assert can_close(db, family_id, "2026-10", "admin", on=date(2026, 11, 3)) is False
