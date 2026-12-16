import uuid
from datetime import timedelta

import pytest
from starlette.websockets import WebSocketDisconnect

from app.core.config import settings
from app.core.security import create_access_token
from app.core.security import create_refresh_token
from app.models.membership import FamilyRoleEnum, Membership, RoleEnum, StatusEnum
from app.realtime.manager import ConnectionManager, manager
from tests.conftest import auth_headers, create_user


def _create_family(client, user, nombre="Familia Test"):
    response = client.post(
        "/api/v1/families",
        json={"nombre": nombre, "moneda_local": "MXN"},
        headers=auth_headers(user),
    )
    assert response.status_code == 201
    return uuid.UUID(response.json()["family"]["id"])


def _token(user):
    return create_access_token(
        {"user_id": str(user.id), "family_id": None, "role": None}
    )


def _add_member(db, family_id, user, role=RoleEnum.member, rol_familiar=FamilyRoleEnum.hijo):
    db.add(
        Membership(
            user_id=user.id,
            family_id=family_id,
            role=role,
            rol_familiar=rol_familiar,
            estado=StatusEnum.activo,
        )
    )
    db.commit()


def _close(websocket):
    websocket.__exit__(None, None, None)


def test_websocket_rejects_malformed_first_message(client, db):
    user = create_user(db, email="ws-malformed@example.com")
    _create_family(client, user)

    with client.websocket_connect("/api/v1/ws/family") as ws:
        ws.send_json({"type": "hello"})
        with pytest.raises(WebSocketDisconnect) as exc:
            ws.receive_json()

    assert exc.value.code == 4400


def test_websocket_rejects_invalid_token(client, db):
    user = create_user(db, email="ws-invalid@example.com")
    _create_family(client, user)

    with client.websocket_connect("/api/v1/ws/family") as ws:
        ws.send_json({"type": "auth", "token": "not-a-token"})
        with pytest.raises(WebSocketDisconnect) as exc:
            ws.receive_json()

    assert exc.value.code == 4401


def test_websocket_rejects_user_without_family(client, db):
    user = create_user(db, email="ws-no-family@example.com")

    with client.websocket_connect("/api/v1/ws/family") as ws:
        ws.send_json({"type": "auth", "token": _token(user)})
        with pytest.raises(WebSocketDisconnect) as exc:
            ws.receive_json()

    assert exc.value.code == 4403


def test_websocket_rejects_origin_not_allowed(client, db):
    user = create_user(db, email="ws-origin@example.com")
    _create_family(client, user)

    with pytest.raises(WebSocketDisconnect) as exc:
        with client.websocket_connect(
            "/api/v1/ws/family",
            headers={"origin": "http://evil.example"},
        ) as ws:
            ws.send_json({"type": "auth", "token": _token(user)})
            ws.receive_json()

    assert exc.value.code == 1008


def test_websocket_auth_timeout(client, db, monkeypatch):
    monkeypatch.setattr(settings, "REALTIME_AUTH_TIMEOUT_SECONDS", 0.05)
    user = create_user(db, email="ws-timeout@example.com")
    _create_family(client, user)

    with client.websocket_connect("/api/v1/ws/family") as ws:
        with pytest.raises(WebSocketDisconnect) as exc:
            ws.receive_json()

    assert exc.value.code == 4408


def test_websocket_rejects_refresh_token(client, db):
    user = create_user(db, email="ws-refresh@example.com")
    _create_family(client, user)

    with client.websocket_connect("/api/v1/ws/family") as ws:
        ws.send_json(
            {
                "type": "auth",
                "token": create_refresh_token(
                    {"user_id": str(user.id), "family_id": None, "role": None}
                ),
            }
        )
        with pytest.raises(WebSocketDisconnect) as exc:
            ws.receive_json()

    assert exc.value.code == 4401


def test_websocket_closes_when_access_token_expires(client, db):
    user = create_user(db, email="ws-expiry@example.com")
    _create_family(client, user)
    token = create_access_token(
        {"user_id": str(user.id), "family_id": None, "role": None},
        expires_delta=timedelta(seconds=1),
    )

    with client.websocket_connect("/api/v1/ws/family") as ws:
        ws.send_json({"type": "auth", "token": token})
        assert ws.receive_json()["type"] == "ready"
        with pytest.raises(WebSocketDisconnect) as exc:
            ws.receive_json()

    assert exc.value.code == 4401


def test_websocket_ready_and_ping_pong(client, db):
    user = create_user(db, email="ws-ready@example.com")
    family_id = _create_family(client, user)

    with client.websocket_connect("/api/v1/ws/family") as ws:
        ws.send_json({"type": "auth", "token": _token(user)})
        ready = ws.receive_json()
        assert ready == {
            "type": "ready",
            "protocol": 1,
            "family_id": str(family_id),
        }
        ws.send_json({"type": "ping"})
        assert ws.receive_json() == {"type": "pong"}


def test_invitation_creation_emits_invitations_changed(client, db):
    admin = create_user(db, email="ws-invite-admin@example.com")
    family_id = _create_family(client, admin)

    with client.websocket_connect("/api/v1/ws/family") as ws:
        ws.send_json({"type": "auth", "token": _token(admin)})
        assert ws.receive_json()["type"] == "ready"

        response = client.post(
            "/api/v1/families/me/invitations",
            json={"rol_familiar": "hijo"},
            headers=auth_headers(admin),
        )
        assert response.status_code == 201
        assert ws.receive_json() == {
            "type": "invitations.changed",
            "family_id": str(family_id),
        }


def test_profile_update_emits_family_changed(client, db):
    admin = create_user(db, email="ws-profile@example.com")
    family_id = _create_family(client, admin)

    with client.websocket_connect("/api/v1/ws/family") as ws:
        ws.send_json({"type": "auth", "token": _token(admin)})
        assert ws.receive_json()["type"] == "ready"

        response = client.put(
            "/api/v1/users/me/profile",
            json={
                "nombre_visualizacion": "Ana Profesional",
                "foto_avatar": "https://example.com/ana.png",
            },
            headers=auth_headers(admin),
        )
        assert response.status_code == 200
        assert ws.receive_json() == {
            "type": "family.changed",
            "family_id": str(family_id),
        }


def test_join_emits_family_and_invitation_events(client, db):
    admin = create_user(db, email="ws-join-admin@example.com")
    family_id = _create_family(client, admin)
    invitation = client.post(
        "/api/v1/families/me/invitations",
        json={"rol_familiar": "hijo"},
        headers=auth_headers(admin),
    ).json()
    invited = create_user(db, email="ws-join-invited@example.com")

    with client.websocket_connect("/api/v1/ws/family") as ws:
        ws.send_json({"type": "auth", "token": _token(admin)})
        assert ws.receive_json()["type"] == "ready"

        response = client.post(
            "/api/v1/invitations/join",
            json={"codigo": invitation["codigo"]},
            headers=auth_headers(invited),
        )
        assert response.status_code == 200
        assert ws.receive_json() == {
            "type": "family.changed",
            "family_id": str(family_id),
        }
        assert ws.receive_json() == {
            "type": "invitations.changed",
            "family_id": str(family_id),
        }


def test_remove_member_notifies_then_closes_removed_connection(client, db):
    admin = create_user(db, email="ws-remove-admin@example.com")
    family_id = _create_family(client, admin)
    member = create_user(db, email="ws-remove-member@example.com")
    _add_member(db, family_id, member)

    admin_ws = client.websocket_connect("/api/v1/ws/family")
    admin_ws_conn = admin_ws.__enter__()
    admin_ws_conn.send_json({"type": "auth", "token": _token(admin)})
    assert admin_ws_conn.receive_json()["type"] == "ready"

    member_ws = client.websocket_connect("/api/v1/ws/family")
    member_ws_conn = member_ws.__enter__()
    member_ws_conn.send_json({"type": "auth", "token": _token(member)})
    assert member_ws_conn.receive_json()["type"] == "ready"

    try:
        response = client.delete(
            f"/api/v1/families/me/members/{member.id}",
            headers=auth_headers(admin),
        )
        assert response.status_code == 200
        expected = {"type": "family.changed", "family_id": str(family_id)}
        assert admin_ws_conn.receive_json() == expected
        assert member_ws_conn.receive_json() == expected
        with pytest.raises(WebSocketDisconnect) as exc:
            member_ws_conn.receive_json()
        assert exc.value.code == 4403
    finally:
        _close(member_ws)
        _close(admin_ws)


def test_delete_family_notifies_and_closes_all_connections(client, db):
    admin = create_user(db, email="ws-delete-admin@example.com")
    family_id = _create_family(client, admin)

    with client.websocket_connect("/api/v1/ws/family") as ws:
        ws.send_json({"type": "auth", "token": _token(admin)})
        assert ws.receive_json()["type"] == "ready"

        response = client.delete("/api/v1/families/me", headers=auth_headers(admin))
        assert response.status_code == 200
        assert ws.receive_json() == {
            "type": "family.changed",
            "family_id": str(family_id),
        }
        with pytest.raises(WebSocketDisconnect) as exc:
            ws.receive_json()
        assert exc.value.code == 4403


# --- Pruebas de emisión por mutación (sin esperar al socket) ---


def test_invitation_mutations_emit_events(client, db, monkeypatch):
    admin = create_user(db, email="emit-inv-admin@example.com")
    family_id = _create_family(client, admin)

    invitation_events = []
    family_events = []
    monkeypatch.setattr(
        "app.services.invitation_service.publish_invitations_changed",
        lambda fid: invitation_events.append(("invitations", fid)),
    )
    monkeypatch.setattr(
        "app.services.invitation_service.publish_family_changed",
        lambda fid: family_events.append(("family", fid)),
    )

    created = client.post(
        "/api/v1/families/me/invitations",
        json={"rol_familiar": "hijo"},
        headers=auth_headers(admin),
    )
    assert created.status_code == 201
    invitation_id = created.json()["invitation_id"]
    assert invitation_events[-1] == ("invitations", family_id)

    revoke = client.delete(
        f"/api/v1/families/me/invitations/{invitation_id}",
        headers=auth_headers(admin),
    )
    assert revoke.status_code == 204
    assert invitation_events[-1] == ("invitations", family_id)

    second = client.post(
        "/api/v1/families/me/invitations",
        json={"rol_familiar": "hijo"},
        headers=auth_headers(admin),
    )
    assert second.status_code == 201
    invited = create_user(db, email="emit-inv-joined@example.com")
    join = client.post(
        "/api/v1/invitations/join",
        json={"codigo": second.json()["codigo"]},
        headers=auth_headers(invited),
    )
    assert join.status_code == 200
    assert family_events[-1] == ("family", family_id)
    assert invitation_events[-1] == ("invitations", family_id)


def test_failed_invitation_does_not_emit_event(client, db, monkeypatch):
    admin = create_user(db, email="noemit-admin@example.com")
    family_id = _create_family(client, admin)
    member = create_user(db, email="noemit-member@example.com")
    _add_member(db, family_id, member)
    calls = []
    monkeypatch.setattr(
        "app.services.invitation_service.publish_invitations_changed",
        lambda fid: calls.append(fid),
    )

    response = client.post(
        "/api/v1/families/me/invitations",
        json={"rol_familiar": "hijo"},
        headers=auth_headers(member),
    )
    assert response.status_code == 403
    assert calls == []


def test_family_mutations_emit_events(client, db, monkeypatch):
    admin = create_user(db, email="emit-fam-admin@example.com")
    family_id = _create_family(client, admin)
    member = create_user(db, email="emit-fam-member@example.com")
    _add_member(db, family_id, member)
    other = create_user(db, email="emit-fam-other@example.com")
    _add_member(db, family_id, other)

    calls = []
    monkeypatch.setattr(
        "app.services.family_service.publish_family_changed",
        lambda fid, **kwargs: calls.append((fid, kwargs)),
    )

    response = client.post(
        f"/api/v1/families/me/members/{member.id}/promote",
        headers=auth_headers(admin),
    )
    assert response.status_code == 200
    assert calls[-1] == (family_id, {})

    response = client.post(
        f"/api/v1/families/me/members/{member.id}/revoke-admin",
        headers=auth_headers(admin),
    )
    assert response.status_code == 200
    assert calls[-1] == (family_id, {})

    response = client.delete(
        f"/api/v1/families/me/members/{other.id}",
        headers=auth_headers(admin),
    )
    assert response.status_code == 200
    assert calls[-1] == (family_id, {"close_user_id": other.id})


def test_leave_and_delete_family_emit_events(client, db, monkeypatch):
    admin = create_user(db, email="emit-leave-admin@example.com")
    family_id = _create_family(client, admin)
    member = create_user(db, email="emit-leave-member@example.com")
    _add_member(db, family_id, member)

    calls = []
    monkeypatch.setattr(
        "app.services.family_service.publish_family_changed",
        lambda fid, **kwargs: calls.append((fid, kwargs)),
    )

    response = client.post("/api/v1/families/me/leave", headers=auth_headers(member))
    assert response.status_code == 200
    assert calls[-1] == (family_id, {"close_user_id": member.id})

    response = client.delete("/api/v1/families/me", headers=auth_headers(admin))
    assert response.status_code == 200
    assert calls[-1] == (family_id, {"close_all": True})


def test_delete_account_emits_events(client, db, monkeypatch):
    admin = create_user(db, email="emit-delete-admin@example.com")
    family_id = _create_family(client, admin)
    member = create_user(db, email="emit-delete-member@example.com")
    _add_member(db, family_id, member)

    calls = []
    monkeypatch.setattr(
        "app.services.user_service.publish_family_changed",
        lambda fid, **kwargs: calls.append((fid, kwargs)),
    )

    response = client.delete("/api/v1/users/me", headers=auth_headers(admin))
    assert response.status_code == 204
    assert calls[-1] == (family_id, {"close_user_id": admin.id})

    response = client.delete("/api/v1/users/me", headers=auth_headers(member))
    assert response.status_code == 204
    assert calls[-1] == (family_id, {"close_all": True})


def test_profile_update_emits_event_only_with_membership(client, db, monkeypatch):
    user = create_user(db, nombre=None, avatar=None)
    calls = []
    monkeypatch.setattr(
        "app.services.user_service.publish_family_changed",
        lambda fid, **kwargs: calls.append((fid, kwargs)),
    )

    response = client.put(
        "/api/v1/users/me/profile",
        json={
            "nombre_visualizacion": "Ana",
            "foto_avatar": "https://example.com/a.png",
        },
        headers=auth_headers(user),
    )
    assert response.status_code == 200
    assert calls == []


class _FakeWebSocket:
    def __init__(self):
        self.sent = []
        self.closed = None

    async def send_json(self, message):
        self.sent.append(message)

    async def close(self, code=1000, reason=""):
        self.closed = (code, reason)


@pytest.mark.asyncio
async def test_manager_isolates_families_and_closes_only_target_user():
    local = ConnectionManager()
    family_a = uuid.uuid4()
    family_b = uuid.uuid4()
    user_a = uuid.uuid4()
    user_b = uuid.uuid4()
    ws_a = _FakeWebSocket()
    ws_b = _FakeWebSocket()
    ws_other_family = _FakeWebSocket()

    await local.register(ws_a, user_a, family_a, "admin")
    await local.register(ws_b, user_b, family_a, "member")
    await local.register(ws_other_family, user_b, family_b, "admin")

    await local.broadcast(family_a, {"type": "family.changed", "family_id": str(family_a)})
    assert len(ws_a.sent) == 1
    assert len(ws_b.sent) == 1
    assert ws_other_family.sent == []

    await local.close_user_family(user_b, family_a, 4403, "membership_changed")
    assert ws_a.closed is None
    assert ws_b.closed == (4403, "membership_changed")
    assert ws_other_family.closed is None


@pytest.mark.asyncio
async def test_manager_broadcast_drops_dead_connections():
    local = ConnectionManager()
    family_id = uuid.uuid4()
    user_id = uuid.uuid4()

    class _BrokenWebSocket(_FakeWebSocket):
        async def send_json(self, message):
            raise RuntimeError("closed")

    live = _FakeWebSocket()
    broken = _BrokenWebSocket()
    await local.register(live, user_id, family_id)
    await local.register(broken, user_id, family_id)

    await local.broadcast(family_id, {"type": "invitations.changed", "family_id": str(family_id)})
    assert len(live.sent) == 1
    # La conexión rota se retiró, pero la viva sigue registrada.
    assert local.has_connections(family_id) is True


def test_publish_without_connections_is_noop():
    # No debe lanzar ni necesitar loop cuando no hay clientes conectados.
    manager.reset()
    manager.publish_events(uuid.uuid4(), ("family",))
