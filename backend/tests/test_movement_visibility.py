import uuid
from datetime import date

from app.core.period import period_of, today as app_today
from app.models.category import Category
from app.models.membership import Membership, RoleEnum, StatusEnum
from tests.conftest import auth_headers, create_user


def _setup(client, db):
    admin = create_user(db, email="admin@example.com", nombre="Admin")
    response = client.post(
        "/api/v1/families",
        json={"nombre": "Familia", "moneda_local": "MXN"},
        headers=auth_headers(admin),
    )
    assert response.status_code == 201
    family_id = uuid.UUID(response.json()["family"]["id"])

    member = create_user(db, email="member@example.com", nombre="Miembro")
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


def _create(client, user, categories, *, monto, seed_key="food", tipo="expense"):
    return client.post(
        "/api/v1/movements",
        json={
            "tipo": tipo,
            "monto": monto,
            "category_id": str(categories[seed_key].id),
            "fecha": app_today().isoformat(),
        },
        headers=auth_headers(user),
    )


def test_member_sees_only_own_movements_with_family_totals(client, db):
    admin, member, family_id, categories = _setup(client, db)
    assert _create(client, admin, categories, monto="100.00").status_code == 201
    assert _create(client, member, categories, monto="250.00").status_code == 201

    response = client.get("/api/v1/movements", headers=auth_headers(member))

    assert response.status_code == 200
    body = response.json()
    assert body["scope"] == "self"
    assert body["totals"]["expense"] == "250.00"
    assert body["family_totals"]["expense"] == "350.00"
    movements = [m for day in body["days"] for m in day["movements"]]
    assert len(movements) == 1
    assert movements[0]["author"]["user_id"] == str(member.id)


def test_admin_sees_all_and_totals_match_family(client, db):
    admin, member, family_id, categories = _setup(client, db)
    _create(client, admin, categories, monto="100.00")
    _create(client, member, categories, monto="250.00")

    response = client.get("/api/v1/movements", headers=auth_headers(admin))

    body = response.json()
    assert body["scope"] == "family"
    assert body["totals"]["expense"] == "350.00"
    assert body["totals"] == body["family_totals"]
    assert body["total_count"] == 2


def test_admin_can_filter_by_author_but_member_cannot(client, db):
    admin, member, family_id, categories = _setup(client, db)
    _create(client, admin, categories, monto="100.00")
    _create(client, member, categories, monto="250.00")

    admin_view = client.get(
        f"/api/v1/movements?author_user_id={member.id}", headers=auth_headers(admin)
    )
    assert admin_view.status_code == 200
    assert admin_view.json()["totals"]["expense"] == "250.00"

    member_view = client.get(
        f"/api/v1/movements?author_user_id={admin.id}", headers=auth_headers(member)
    )
    assert member_view.status_code == 403
    assert member_view.json()["detail"]["code"] == "author_filter_forbidden"


def test_search_by_note(client, db):
    admin, member, family_id, categories = _setup(client, db)
    client.post(
        "/api/v1/movements",
        json={
            "tipo": "expense",
            "monto": "99.00",
            "category_id": str(categories["food"].id),
            "fecha": app_today().isoformat(),
            "nota": "Compra semanal",
        },
        headers=auth_headers(admin),
    )

    response = client.get("/api/v1/movements?q=semanal", headers=auth_headers(admin))

    assert response.status_code == 200
    assert response.json()["total_count"] == 1


def test_summary_breaks_down_by_role(client, db):
    admin, member, family_id, categories = _setup(client, db)
    _create(client, admin, categories, monto="100.00")
    _create(client, member, categories, monto="250.00")

    member_summary = client.get("/api/v1/movements/summary", headers=auth_headers(member)).json()
    assert member_summary["scope"] == "self"
    assert member_summary["totals"]["expense"] == "250.00"
    assert member_summary["family_totals"]["expense"] == "350.00"
    assert member_summary["by_category"][0]["expense"] == "250.00"
    assert member_summary["last_movement"]["monto"] == "250.00"

    admin_summary = client.get("/api/v1/movements/summary", headers=auth_headers(admin)).json()
    assert admin_summary["scope"] == "family"
    assert admin_summary["by_category"][0]["expense"] == "350.00"


def test_member_cannot_open_someone_elses_movement(client, db):
    admin, member, family_id, categories = _setup(client, db)
    created = _create(client, admin, categories, monto="100.00").json()

    response = client.get(f"/api/v1/movements/{created['id']}", headers=auth_headers(member))

    assert response.status_code == 403
    assert response.json()["detail"]["code"] == "forbidden_movement"


def test_totals_only_count_the_requested_period(client, db):
    admin, member, family_id, categories = _setup(client, db)
    _create(client, admin, categories, monto="100.00")

    response = client.get("/api/v1/movements?period=2000-01", headers=auth_headers(admin))

    assert response.status_code == 200
    assert response.json()["totals"]["expense"] == "0.00"
