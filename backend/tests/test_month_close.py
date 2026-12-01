import uuid
from datetime import date

import pytest

from app.core import period as period_module
from app.models.category import Category
from app.models.membership import Membership, RoleEnum, StatusEnum
from tests.conftest import auth_headers, create_user


@pytest.fixture
def frozen_day(monkeypatch):
    """Freeze the app clock on the 3rd of November 2026 (inside the grace window)."""

    frozen = date(2026, 11, 3)
    monkeypatch.setattr(period_module, "today", lambda: frozen)
    return frozen


def _setup(client, db):
    admin = create_user(db, email="admin@example.com")
    response = client.post(
        "/api/v1/families",
        json={"nombre": "Familia", "moneda_local": "MXN"},
        headers=auth_headers(admin),
    )
    family_id = uuid.UUID(response.json()["family"]["id"])

    member = create_user(db, email="member@example.com")
    db.add(
        Membership(
            user_id=member.id,
            family_id=family_id,
            role=RoleEnum.member,
            estado=StatusEnum.activo,
        )
    )
    db.commit()

    categories = {
        category.seed_key: category
        for category in db.query(Category).filter(Category.family_id == family_id).all()
    }
    return admin, member, family_id, categories


def _create_previous_month(client, user, categories):
    response = client.post(
        "/api/v1/movements",
        json={
            "tipo": "expense",
            "monto": "100.00",
            "category_id": str(categories["food"].id),
            "fecha": "2026-10-15",
        },
        headers=auth_headers(user),
    )
    assert response.status_code == 201
    return response.json()


def test_previous_month_editable_inside_grace(client, db, frozen_day):
    admin, member, family_id, categories = _setup(client, db)
    movement = _create_previous_month(client, admin, categories)

    response = client.patch(
        f"/api/v1/movements/{movement['id']}",
        json={"monto": "120.00"},
        headers=auth_headers(admin),
    )

    assert response.status_code == 200
    assert response.json()["monto"] == "120.00"


def test_close_month_blocks_writes_and_is_idempotent(client, db, frozen_day):
    admin, member, family_id, categories = _setup(client, db)
    movement = _create_previous_month(client, admin, categories)

    closed = client.post("/api/v1/months/2026-10/close", headers=auth_headers(admin))
    assert closed.status_code == 200
    assert closed.json()["closed"] is True

    again = client.post("/api/v1/months/2026-10/close", headers=auth_headers(admin))
    assert again.status_code == 200
    assert again.json()["closed"] is True

    edit = client.patch(
        f"/api/v1/movements/{movement['id']}",
        json={"monto": "120.00"},
        headers=auth_headers(admin),
    )
    assert edit.status_code == 409
    assert edit.json()["detail"]["code"] == "period_closed"

    delete = client.delete(
        f"/api/v1/movements/{movement['id']}", headers=auth_headers(admin)
    )
    assert delete.status_code == 409

    blocked = client.post(
        "/api/v1/movements",
        json={
            "tipo": "expense",
            "monto": "10.00",
            "category_id": str(categories["food"].id),
            "fecha": "2026-10-20",
        },
        headers=auth_headers(admin),
    )
    assert blocked.status_code == 409
    assert blocked.json()["detail"]["code"] == "period_closed"


def test_only_admin_can_close_and_only_previous_month(client, db, frozen_day):
    admin, member, family_id, categories = _setup(client, db)

    member_close = client.post("/api/v1/months/2026-10/close", headers=auth_headers(member))
    assert member_close.status_code == 403
    assert member_close.json()["detail"]["code"] == "admin_only"

    current_close = client.post("/api/v1/months/2026-11/close", headers=auth_headers(admin))
    assert current_close.status_code == 409
    assert current_close.json()["detail"]["code"] == "period_not_closable"


def test_delete_and_restore_within_window(client, db, frozen_day):
    admin, member, family_id, categories = _setup(client, db)
    movement = _create_previous_month(client, admin, categories)

    assert (
        client.delete(
            f"/api/v1/movements/{movement['id']}", headers=auth_headers(admin)
        ).status_code
        == 204
    )
    assert (
        client.get(f"/api/v1/movements/{movement['id']}", headers=auth_headers(admin)).status_code
        == 404
    )

    restored = client.post(
        f"/api/v1/movements/{movement['id']}/restore", headers=auth_headers(admin)
    )
    assert restored.status_code == 200
    assert restored.json()["deleted_at"] is None


def test_member_cannot_delete_others_movement(client, db, frozen_day):
    admin, member, family_id, categories = _setup(client, db)
    movement = _create_previous_month(client, admin, categories)

    response = client.delete(
        f"/api/v1/movements/{movement['id']}", headers=auth_headers(member)
    )

    assert response.status_code == 403


def test_list_months_reports_status(client, db, frozen_day):
    admin, member, family_id, categories = _setup(client, db)

    response = client.get("/api/v1/months?count=2", headers=auth_headers(admin))

    assert response.status_code == 200
    items = response.json()["items"]
    assert items[0]["period"] == "2026-11"
    assert items[1]["period"] == "2026-10"
    assert items[1]["can_close"] is True
    assert items[1]["grace_ends_on"] == "2026-11-07"
