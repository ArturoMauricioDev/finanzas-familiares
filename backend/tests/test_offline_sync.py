import uuid
from datetime import datetime, timezone

from app.core.period import today as app_today
from app.models.category import Category
from tests.conftest import auth_headers, create_user


def _setup(client, db):
    user = create_user(db, email="user@example.com")
    response = client.post(
        "/api/v1/families",
        json={"nombre": "Familia", "moneda_local": "MXN"},
        headers=auth_headers(user),
    )
    family_id = uuid.UUID(response.json()["family"]["id"])
    categories = {
        category.seed_key: category
        for category in db.query(Category).filter(Category.family_id == family_id).all()
    }
    return user, family_id, categories


def test_retrying_same_client_id_does_not_duplicate(client, db):
    user, family_id, categories = _setup(client, db)
    payload = {
        "tipo": "expense",
        "monto": "88.00",
        "category_id": str(categories["food"].id),
        "fecha": app_today().isoformat(),
        "client_id": "a1111111-1111-4111-8111-111111111111",
    }

    first = client.post("/api/v1/movements", json=payload, headers=auth_headers(user))
    second = client.post("/api/v1/movements", json=payload, headers=auth_headers(user))

    assert first.status_code == 201
    assert second.status_code == 200
    assert first.json()["id"] == second.json()["id"]
    listed = client.get("/api/v1/movements", headers=auth_headers(user)).json()
    assert listed["total_count"] == 1


def test_orphan_returns_client_id_in_error_meta(client, db):
    user, family_id, categories = _setup(client, db)
    category = categories["food"]
    category.archived_at = datetime.now(timezone.utc)
    db.commit()
    client_id = "b2222222-2222-4222-8222-222222222222"

    response = client.post(
        "/api/v1/movements",
        json={
            "tipo": "expense",
            "monto": "10.00",
            "category_id": str(category.id),
            "fecha": app_today().isoformat(),
            "client_id": client_id,
        },
        headers=auth_headers(user),
    )

    assert response.status_code == 409
    detail = response.json()["detail"]
    assert detail["code"] == "category_not_available"
    assert detail["meta"]["client_id"] == client_id


def test_offline_entry_for_closed_period_is_rejected(client, db):
    user, family_id, categories = _setup(client, db)

    response = client.post(
        "/api/v1/movements",
        json={
            "tipo": "expense",
            "monto": "10.00",
            "category_id": str(categories["food"].id),
            "fecha": "2020-01-15",
            "client_id": "c3333333-3333-4333-8333-333333333333",
        },
        headers=auth_headers(user),
    )

    assert response.status_code == 409
    assert response.json()["detail"]["code"] == "period_closed"
