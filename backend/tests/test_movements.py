import uuid
from datetime import date, datetime, timedelta, timezone

from app.core.period import today as app_today
from app.models.category import Category, Product
from tests.conftest import auth_headers, create_user


def _setup(client, db, email="user@example.com"):
    user = create_user(db, email=email)
    response = client.post(
        "/api/v1/families",
        json={"nombre": "Familia", "moneda_local": "MXN"},
        headers=auth_headers(user),
    )
    assert response.status_code == 201
    family_id = uuid.UUID(response.json()["family"]["id"])

    categories = {
        category.seed_key: category
        for category in db.query(Category).filter(Category.family_id == family_id).all()
    }
    return user, family_id, categories


def _create(client, headers, categories, **overrides):
    payload = {
        "tipo": "expense",
        "monto": "1234.50",
        "category_id": str(categories["food"].id),
        "fecha": app_today().isoformat(),
        "nota": "compra semanal",
    }
    payload.update(overrides)
    return client.post("/api/v1/movements", json=payload, headers=headers)


def test_create_expense_assigns_author_and_returns_amount(client, db):
    user, family_id, categories = _setup(client, db)

    response = _create(client, auth_headers(user), categories)

    assert response.status_code == 201
    body = response.json()
    assert body["monto"] == "1234.50"
    assert body["tipo"] == "expense"
    assert body["category"]["nombre"] == "Alimentación"
    assert body["author"]["user_id"] == str(user.id)
    assert body["nota"] == "compra semanal"


def test_create_income_without_product(client, db):
    user, family_id, categories = _setup(client, db)

    response = _create(
        client,
        auth_headers(user),
        categories,
        tipo="income",
        category_id=str(categories["salary"].id),
        monto="5000.00",
    )

    assert response.status_code == 201
    assert response.json()["product"] is None


def test_rejects_zero_or_negative_amount(client, db):
    user, family_id, categories = _setup(client, db)
    headers = auth_headers(user)

    assert _create(client, headers, categories, monto="0.00").status_code == 422
    assert _create(client, headers, categories, monto="-1.00").status_code == 422


def test_rejects_more_than_two_decimals(client, db):
    user, family_id, categories = _setup(client, db)

    response = _create(client, auth_headers(user), categories, monto="10.123")

    assert response.status_code == 422


def test_rejects_future_date(client, db):
    user, family_id, categories = _setup(client, db)
    tomorrow = (date.today() + timedelta(days=1)).isoformat()

    response = _create(client, auth_headers(user), categories, fecha=tomorrow)

    assert response.status_code == 422


def test_rejects_product_on_income(client, db):
    user, family_id, categories = _setup(client, db)
    product = Product(
        family_id=family_id,
        category_id=categories["food"].id,
        nombre="Leche",
        nombre_normalizado="leche",
        created_by=user.id,
    )
    db.add(product)
    db.commit()

    response = _create(
        client,
        auth_headers(user),
        categories,
        tipo="income",
        category_id=str(categories["salary"].id),
        product_id=str(product.id),
    )

    assert response.status_code == 422


def test_rejects_product_from_another_category(client, db):
    user, family_id, categories = _setup(client, db)
    product = Product(
        family_id=family_id,
        category_id=categories["transport"].id,
        nombre="Gasolina",
        nombre_normalizado="gasolina",
        created_by=user.id,
    )
    db.add(product)
    db.commit()

    response = _create(client, auth_headers(user), categories, product_id=str(product.id))

    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "product_not_available"


def test_rejects_archived_category(client, db):
    from datetime import datetime, timezone

    user, family_id, categories = _setup(client, db)
    categories["food"].archived_at = datetime.now(timezone.utc)
    db.commit()

    response = _create(client, auth_headers(user), categories)

    assert response.status_code == 409
    assert response.json()["detail"]["code"] == "category_not_available"


def test_client_id_is_idempotent(client, db):
    user, family_id, categories = _setup(client, db)
    headers = auth_headers(user)
    client_id = "7f9c2f26-9a4e-4a9f-8f2e-2f4d1c6b9a10"

    first = _create(client, headers, categories, client_id=client_id)
    second = _create(client, headers, categories, client_id=client_id)

    assert first.status_code == 201
    assert second.status_code == 200
    assert first.json()["id"] == second.json()["id"]


def test_duplicate_warns_and_can_be_allowed(client, db):
    user, family_id, categories = _setup(client, db)
    headers = auth_headers(user)

    first = _create(client, headers, categories)
    duplicate = _create(client, headers, categories)
    allowed = _create(client, headers, categories, allow_duplicate=True)

    assert first.status_code == 201
    assert duplicate.status_code == 409
    assert duplicate.json()["detail"]["code"] == "duplicate_movement"
    assert allowed.status_code == 201


def test_rejects_writes_outside_the_edit_window(client, db):
    user, family_id, categories = _setup(client, db)

    response = _create(client, auth_headers(user), categories, fecha="2020-01-15")

    assert response.status_code == 409
    assert response.json()["detail"]["code"] == "period_closed"


def test_requires_family(client, db):
    user = create_user(db)

    response = client.post(
        "/api/v1/movements",
        json={
            "tipo": "expense",
            "monto": "10.00",
            "category_id": "00000000-0000-0000-0000-000000000000",
            "fecha": app_today().isoformat(),
        },
        headers=auth_headers(user),
    )

    assert response.status_code == 403