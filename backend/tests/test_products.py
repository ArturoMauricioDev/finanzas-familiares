import uuid
from datetime import datetime, timezone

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


def _create_product(client, user, category_id, nombre):
    return client.post(
        f"/api/v1/categories/{category_id}/products",
        json={"nombre": nombre},
        headers=auth_headers(user),
    )


def test_product_created_then_deduplicated_by_normalized_name(client, db):
    user, family_id, categories = _setup(client, db)
    category_id = categories["food"].id

    first = _create_product(client, user, category_id, "Leche Entera")
    assert first.status_code == 201

    duplicate = _create_product(client, user, category_id, "  leche   entera ")
    assert duplicate.status_code == 200
    assert duplicate.json()["id"] == first.json()["id"]


def test_product_normalization_ignores_accents(client, db):
    user, family_id, categories = _setup(client, db)

    first = _create_product(client, user, categories["food"].id, "Café")
    second = _create_product(client, user, categories["food"].id, "cafe")

    assert first.status_code == 201
    assert second.status_code == 200
    assert first.json()["id"] == second.json()["id"]


def test_income_categories_cannot_have_products(client, db):
    user, family_id, categories = _setup(client, db)

    response = _create_product(client, user, categories["salary"].id, "Bono")

    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "category_not_expense"


def test_archived_category_rejects_new_products(client, db):
    user, family_id, categories = _setup(client, db)
    category = categories["food"]
    category.archived_at = datetime.now(timezone.utc)
    db.commit()

    response = _create_product(client, user, category.id, "Pan")

    assert response.status_code == 409
    assert response.json()["detail"]["code"] == "category_archived"


def test_list_products_filters_by_name(client, db):
    user, family_id, categories = _setup(client, db)
    _create_product(client, user, categories["food"].id, "Pan integral")
    _create_product(client, user, categories["food"].id, "Leche")

    response = client.get(
        f"/api/v1/categories/{categories['food'].id}/products?q=pan",
        headers=auth_headers(user),
    )

    assert response.status_code == 200
    items = response.json()["items"]
    assert len(items) == 1
    assert items[0]["nombre"] == "Pan integral"
