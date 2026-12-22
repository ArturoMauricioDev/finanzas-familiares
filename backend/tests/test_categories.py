import importlib.util
import uuid
from pathlib import Path

from app.core.period import today as app_today
from app.models.category import Category, CategoryTypeEnum
from app.models.membership import Membership, RoleEnum, StatusEnum
from app.services.category_seed import seed_family_categories
from tests.conftest import auth_headers, create_user


def _create_family(client, user, nombre="Familia Pérez", moneda="MXN"):
    response = client.post(
        "/api/v1/families",
        json={"nombre": nombre, "moneda_local": moneda},
        headers=auth_headers(user),
    )
    assert response.status_code == 201
    return uuid.UUID(response.json()["family"]["id"])


def test_new_family_receives_expense_and_income_seed(client, db):
    user = create_user(db)
    family_id = _create_family(client, user)

    categories = db.query(Category).filter(Category.family_id == family_id).all()
    expense = [c for c in categories if c.tipo == CategoryTypeEnum.expense]
    income = [c for c in categories if c.tipo == CategoryTypeEnum.income]

    assert len(expense) == 10
    assert len(income) == 5
    seed_keys = {c.seed_key for c in categories}
    assert {"food", "salary"} <= seed_keys
    assert "other_expense" not in seed_keys
    assert "other_income" not in seed_keys


def test_seed_is_idempotent(client, db):
    user = create_user(db)
    family_id = _create_family(client, user)

    seed_family_categories(db, family_id)
    seed_family_categories(db, family_id)
    db.commit()

    count = db.query(Category).filter(Category.family_id == family_id).count()
    assert count == 15


def test_migration_012_archives_legacy_otros_without_deleting_history(client, db):
    user = create_user(db)
    family_id = _create_family(client, user)

    other_expense = Category(
        family_id=family_id,
        tipo=CategoryTypeEnum.expense,
        nombre="Otros",
        nombre_normalizado="otros",
        icono="more-horizontal",
        color_rol="secondary",
        orden=10,
        seed_key="other_expense",
    )
    other_income = Category(
        family_id=family_id,
        tipo=CategoryTypeEnum.income,
        nombre="Otros",
        nombre_normalizado="otros",
        icono="more-horizontal",
        color_rol="success",
        orden=5,
        seed_key="other_income",
    )
    db.add_all([other_expense, other_income])
    db.commit()
    db.refresh(other_expense)
    db.refresh(other_income)

    movement = client.post(
        "/api/v1/movements",
        json={
            "tipo": "expense",
            "monto": "50.00",
            "category_id": str(other_expense.id),
            "fecha": app_today().isoformat(),
        },
        headers=auth_headers(user),
    )
    assert movement.status_code == 201
    movement_id = movement.json()["id"]

    migration_path = (
        Path(__file__).resolve().parents[1] / "alembic/versions/012_archive_other_categories.py"
    )
    spec = importlib.util.spec_from_file_location("migration_012", migration_path)
    migration = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(migration)

    class _FakeOp:
        def execute(self, statement):
            db.execute(statement)

    migration.op = _FakeOp()
    migration.upgrade()
    migration.upgrade()
    db.commit()
    db.refresh(other_expense)
    db.refresh(other_income)
    assert other_expense.archived_at is not None
    assert other_income.archived_at is not None
    assert (
        db.query(Category)
        .filter(
            Category.family_id == family_id,
            Category.seed_key.in_(["other_expense", "other_income"]),
        )
        .count()
        == 2
    )

    historical = client.get(f"/api/v1/movements/{movement_id}", headers=auth_headers(user))
    assert historical.status_code == 200
    assert historical.json()["category"]["nombre"] == "Otros"
    assert historical.json()["monto"] == "50.00"

    migration.downgrade()
    db.commit()
    db.refresh(other_expense)
    db.refresh(other_income)
    assert other_expense.archived_at is None
    assert other_income.archived_at is None


def test_list_categories_requires_family(client, db):
    user = create_user(db)

    response = client.get("/api/v1/categories", headers=auth_headers(user))

    assert response.status_code == 403


def test_list_categories_requires_authentication(client):
    response = client.get("/api/v1/categories")

    assert response.status_code == 401


def test_list_categories_filters_by_type_and_excludes_archived(client, db):
    from datetime import datetime, timezone

    user = create_user(db)
    _create_family(client, user)

    archived = db.query(Category).filter(Category.seed_key == "leisure").first()
    archived.archived_at = datetime.now(timezone.utc)
    db.commit()

    response = client.get("/api/v1/categories?tipo=expense", headers=auth_headers(user))

    assert response.status_code == 200
    items = response.json()["items"]
    assert all(item["tipo"] == "expense" for item in items)
    assert len(items) == 9
    assert all(item["seed_key"] != "leisure" for item in items)


def test_categories_are_isolated_by_family(client, db):
    first = create_user(db, email="one@example.com")
    second = create_user(db, email="two@example.com")
    first_family = _create_family(client, first, nombre="Uno")
    second_family = _create_family(client, second, nombre="Dos")

    db.add(
        Category(
            family_id=second_family,
            tipo=CategoryTypeEnum.expense,
            nombre="Solo Dos",
            nombre_normalizado="solo dos",
            icono="tag",
            color_rol="primary",
            orden=99,
        )
    )
    db.commit()

    response = client.get("/api/v1/categories", headers=auth_headers(first))
    names = {item["nombre"] for item in response.json()["items"]}

    assert response.status_code == 200
    assert "Solo Dos" not in names
    assert first_family != second_family


def _family_with_member(client, db):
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
    return admin, member, family_id


def test_admin_can_create_rename_and_archive_category(client, db):
    admin, member, family_id = _family_with_member(client, db)

    created = client.post(
        "/api/v1/categories",
        json={"tipo": "expense", "nombre": "Colegio", "icono": "book-open", "color_rol": "primary"},
        headers=auth_headers(admin),
    )
    assert created.status_code == 201
    body = created.json()
    assert body["seed_key"] is None
    assert body["nombre"] == "Colegio"

    renamed = client.patch(
        f"/api/v1/categories/{body['id']}",
        json={"nombre": "Educación hijos"},
        headers=auth_headers(admin),
    )
    assert renamed.status_code == 200
    assert renamed.json()["nombre"] == "Educación hijos"

    archived = client.post(f"/api/v1/categories/{body['id']}/archive", headers=auth_headers(admin))
    assert archived.status_code == 200
    assert archived.json()["archived_at"] is not None

    again = client.post(f"/api/v1/categories/{body['id']}/archive", headers=auth_headers(admin))
    assert again.status_code == 200


def test_member_cannot_manage_categories(client, db):
    admin, member, family_id = _family_with_member(client, db)

    create = client.post(
        "/api/v1/categories",
        json={"tipo": "expense", "nombre": "Nueva"},
        headers=auth_headers(member),
    )
    assert create.status_code == 403
    assert create.json()["detail"]["code"] == "admin_only"

    archive = client.patch(
        f"/api/v1/categories/{create.json().get('id', uuid.uuid4())}",
        json={"nombre": "X"},
        headers=auth_headers(member),
    )
    assert archive.status_code == 403


def test_duplicate_category_name_is_rejected_case_and_accent_insensitive(client, db):
    admin, member, family_id = _family_with_member(client, db)

    response = client.post(
        "/api/v1/categories",
        json={"tipo": "expense", "nombre": "  alimentacion "},
        headers=auth_headers(admin),
    )

    assert response.status_code == 409
    assert response.json()["detail"]["code"] == "category_duplicate"


def test_icon_and_color_outside_catalog_are_rejected(client, db):
    admin, member, family_id = _family_with_member(client, db)

    bad_icon = client.post(
        "/api/v1/categories",
        json={"tipo": "expense", "nombre": "Rara", "icono": "rocket"},
        headers=auth_headers(admin),
    )
    assert bad_icon.status_code == 422

    bad_color = client.post(
        "/api/v1/categories",
        json={"tipo": "expense", "nombre": "Otra", "color_rol": "purple"},
        headers=auth_headers(admin),
    )
    assert bad_color.status_code == 422


def test_archiving_category_keeps_historical_movements(client, db):

    from app.core.period import today as app_today
    from app.models.movement import Movement

    admin, member, family_id = _family_with_member(client, db)
    category = db.query(Category).filter(Category.seed_key == "food").first()

    movement = client.post(
        "/api/v1/movements",
        json={
            "tipo": "expense",
            "monto": "50.00",
            "category_id": str(category.id),
            "fecha": app_today().isoformat(),
        },
        headers=auth_headers(admin),
    )
    assert movement.status_code == 201

    client.post(f"/api/v1/categories/{category.id}/archive", headers=auth_headers(admin))

    still_there = db.query(Movement).filter(Movement.id == uuid.UUID(movement.json()["id"])).first()
    assert still_there is not None
    listed = client.get("/api/v1/movements", headers=auth_headers(admin)).json()
    assert listed["total_count"] == 1
