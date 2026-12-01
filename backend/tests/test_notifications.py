import uuid

from app.models.membership import Membership, RoleEnum, StatusEnum
from app.models.notification import PushToken
from app.services import notification_service
from tests.conftest import auth_headers, create_user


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
    return admin, member, family_id


def test_month_close_notifications_go_only_to_admins_and_are_idempotent(client, db):
    admin, member, family_id = _setup(client, db)

    created = notification_service.create_month_close_notifications(db, family_id, "2026-10")
    created_again = notification_service.create_month_close_notifications(db, family_id, "2026-10")

    assert len(created) == 1
    assert created_again == []

    admin_notifications = client.get("/api/v1/notifications", headers=auth_headers(admin)).json()
    assert admin_notifications["unread_count"] == 1

    member_notifications = client.get("/api/v1/notifications", headers=auth_headers(member)).json()
    assert member_notifications["unread_count"] == 0
    assert member_notifications["items"] == []


def test_mark_read_and_read_all(client, db):
    admin, member, family_id = _setup(client, db)
    notification = notification_service.create_month_close_notifications(
        db, family_id, "2026-10"
    )[0]

    read = client.post(
        f"/api/v1/notifications/{notification.id}/read", headers=auth_headers(admin)
    )
    assert read.status_code == 200
    assert read.json()["read_at"] is not None

    notification_service.create_month_close_notifications(db, family_id, "2026-09")
    all_read = client.post("/api/v1/notifications/read-all", headers=auth_headers(admin))
    assert all_read.status_code == 200
    assert all_read.json()["unread_count"] == 0


def test_push_token_register_reassign_and_delete(client, db):
    admin, member, family_id = _setup(client, db)
    token_value = "ExponentPushToken[test-token]"

    first = client.post(
        "/api/v1/notifications/push-tokens",
        json={"token": token_value, "platform": "web"},
        headers=auth_headers(admin),
    )
    assert first.status_code == 200

    reassigned = client.post(
        "/api/v1/notifications/push-tokens",
        json={"token": token_value, "platform": "ios"},
        headers=auth_headers(member),
    )
    assert reassigned.status_code == 200
    assert reassigned.json()["platform"] == "ios"

    stored = db.query(PushToken).filter(PushToken.token == token_value).first()
    assert stored.user_id == member.id

    removed = client.delete(
        f"/api/v1/notifications/push-tokens/{token_value}", headers=auth_headers(member)
    )
    assert removed.status_code == 204
    assert db.query(PushToken).filter(PushToken.token == token_value).first() is None


def test_push_token_requires_family(client, db):
    user = create_user(db)

    response = client.post(
        "/api/v1/notifications/push-tokens",
        json={"token": "abc", "platform": "web"},
        headers=auth_headers(user),
    )

    assert response.status_code == 403

def test_month_close_notifications_are_silenced_after_close(client, db):
    from app.models.monthly_close import MonthlyClose

    admin, member, family_id = _setup(client, db)
    db.add(MonthlyClose(family_id=family_id, period="2026-10", closed_by=admin.id))
    db.commit()

    created = notification_service.create_month_close_notifications(db, family_id, "2026-10")

    assert created == []
    notifications = client.get("/api/v1/notifications", headers=auth_headers(admin)).json()
    assert notifications["items"] == []
