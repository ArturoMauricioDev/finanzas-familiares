import uuid
from datetime import datetime, timedelta, timezone

from app.models.invitation import Invitation
from app.models.membership import FamilyRoleEnum, Membership, RoleEnum, StatusEnum
from tests.conftest import auth_headers, create_user


def _create_family(client, user):
    response = client.post(
        "/api/v1/families",
        json={"nombre": "Familia Test", "moneda_local": "MXN"},
        headers=auth_headers(user),
    )
    assert response.status_code == 201
    return uuid.UUID(response.json()["family"]["id"])


def _create_invitation(client, admin, rol_familiar="hijo"):
    response = client.post(
        "/api/v1/families/me/invitations",
        json={"rol_familiar": rol_familiar},
        headers=auth_headers(admin),
    )
    assert response.status_code == 201
    body = response.json()
    assert body["codigo"]
    assert "link" not in body
    return body


def test_create_invitation_requires_role(client, db):
    admin = create_user(db, email="admin@example.com")
    _create_family(client, admin)

    response = client.post(
        "/api/v1/families/me/invitations",
        json={},
        headers=auth_headers(admin),
    )
    assert response.status_code == 422


def test_create_invitation_rejects_invalid_role(client, db):
    admin = create_user(db, email="admin@example.com")
    _create_family(client, admin)

    response = client.post(
        "/api/v1/families/me/invitations",
        json={"rol_familiar": "primo"},
        headers=auth_headers(admin),
    )
    assert response.status_code == 422


def test_create_invitation_returns_and_persists_role(client, db):
    admin = create_user(db, email="admin@example.com")
    _create_family(client, admin)

    response = client.post(
        "/api/v1/families/me/invitations",
        json={"rol_familiar": "otro"},
        headers=auth_headers(admin),
    )

    assert response.status_code == 201
    body = response.json()
    assert body["rol_familiar"] == "otro"
    assert "parentesco" not in body
    invitation = db.query(Invitation).filter(Invitation.codigo == body["codigo"]).first()
    assert invitation is not None
    assert invitation.rol_familiar == FamilyRoleEnum.otro
    assert invitation.parentesco is None


def test_create_invitation_accepts_extended_roles(client, db):
    admin = create_user(db, email="admin@example.com")
    _create_family(client, admin)

    for role in ("tia", "abuela", "sobrino", "sobrina"):
        invitation = _create_invitation(client, admin, rol_familiar=role)
        assert invitation["rol_familiar"] == role


def test_create_invitation_ignores_legacy_kinship_field(client, db):
    admin = create_user(db, email="admin@example.com")
    _create_family(client, admin)

    response = client.post(
        "/api/v1/families/me/invitations",
        json={"rol_familiar": "abuela", "parentesco": "Cuñada"},
        headers=auth_headers(admin),
    )

    assert response.status_code == 201
    assert response.json()["rol_familiar"] == "abuela"
    invitation = db.query(Invitation).filter(Invitation.codigo == response.json()["codigo"]).first()
    assert invitation is not None
    assert invitation.parentesco is None


def test_member_cannot_create_invitation(client, db):
    admin = create_user(db, email="admin@example.com")
    family_id = _create_family(client, admin)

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

    response = client.post(
        "/api/v1/families/me/invitations",
        json={"rol_familiar": "hijo"},
        headers=auth_headers(member),
    )
    assert response.status_code == 403


def test_invitation_join_creates_member(client, db):
    admin = create_user(db, email="admin@example.com")
    _create_family(client, admin)
    invitation = _create_invitation(client, admin)

    invited = create_user(db, email="invited@example.com")
    response = client.post(
        "/api/v1/invitations/join",
        json={"codigo": invitation["codigo"]},
        headers=auth_headers(invited),
    )

    assert response.status_code == 200
    assert response.json()["role"] == "member"
    assert response.json()["rol_familiar"] == "hijo"
    assert response.json()["tokens"]["access_token"]


def test_invitation_cannot_be_reused(client, db):
    admin = create_user(db, email="admin@example.com")
    _create_family(client, admin)
    invitation = _create_invitation(client, admin)

    first = create_user(db, email="first@example.com")
    assert (
        client.post(
            "/api/v1/invitations/join",
            json={"codigo": invitation["codigo"]},
            headers=auth_headers(first),
        ).status_code
        == 200
    )

    second = create_user(db, email="second@example.com")
    response = client.post(
        "/api/v1/invitations/join",
        json={"codigo": invitation["codigo"]},
        headers=auth_headers(second),
    )
    assert response.status_code == 400


def test_invitation_expires_in_seven_days(client, db):
    admin = create_user(db, email="admin@example.com")
    _create_family(client, admin)
    invitation = _create_invitation(client, admin)

    expira = datetime.fromisoformat(invitation["expira_en"].replace("Z", "+00:00"))
    delta = expira - datetime.now(expira.tzinfo)
    assert timedelta(days=6, hours=23) < delta <= timedelta(days=7, minutes=1)


def test_invitation_code_is_normalized_on_join(client, db):
    admin = create_user(db, email="admin@example.com")
    _create_family(client, admin)

    variants = [
        lambda code: f"  {code.lower()}  ",
        lambda code: f"{code[:4]}-{code[4:]}",
        lambda code: " ".join(code),
    ]

    for index, variant in enumerate(variants):
        invitation = _create_invitation(client, admin)
        code = invitation["codigo"]

        invited = create_user(db, email=f"normalized{index}@example.com")
        response = client.post(
            "/api/v1/invitations/join",
            json={"codigo": variant(code)},
            headers=auth_headers(invited),
        )
        assert response.status_code == 200, response.text


def test_invalid_invitation_code_is_rejected(client, db):
    user = create_user(db)
    response = client.post(
        "/api/v1/invitations/join",
        json={"codigo": "doesnotexist"},
        headers=auth_headers(user),
    )
    assert response.status_code == 400


def test_expired_invitation_is_rejected(client, db):
    admin = create_user(db, email="admin@example.com")
    family_id = _create_family(client, admin)

    invitation = Invitation(
        family_id=family_id,
        codigo="EXPIRED1",
        token="expired-token",
        generado_por=admin.id,
        expira_en=datetime.utcnow() - timedelta(hours=1),
        usado=False,
    )
    db.add(invitation)
    db.commit()

    user = create_user(db, email="late@example.com")
    response = client.post(
        "/api/v1/invitations/join",
        json={"codigo": "EXPIRED1"},
        headers=auth_headers(user),
    )
    assert response.status_code == 400


def test_member_limit_is_enforced(client, db):
    admin = create_user(db, email="admin@example.com")
    family_id = _create_family(client, admin)
    invitation = _create_invitation(client, admin)

    for index in range(4):
        member = create_user(db, email=f"member{index}@example.com")
        db.add(
            Membership(
                user_id=member.id,
                family_id=family_id,
                role=RoleEnum.member,
                estado=StatusEnum.activo,
            )
        )
    db.commit()

    extra = create_user(db, email="extra@example.com")
    response = client.post(
        "/api/v1/invitations/join",
        json={"codigo": invitation["codigo"]},
        headers=auth_headers(extra),
    )
    assert response.status_code == 400
    assert "limit" in response.json()["detail"].lower()


def test_inactive_members_do_not_count_towards_limit(client, db):
    admin = create_user(db, email="admin@example.com")
    family_id = _create_family(client, admin)
    invitation = _create_invitation(client, admin)

    for index in range(9):
        member = create_user(db, email=f"inactive{index}@example.com")
        db.add(
            Membership(
                user_id=member.id,
                family_id=family_id,
                role=RoleEnum.member,
                estado=StatusEnum.inactivo,
            )
        )
    db.commit()

    extra = create_user(db, email="extra@example.com")
    response = client.post(
        "/api/v1/invitations/join",
        json={"codigo": invitation["codigo"]},
        headers=auth_headers(extra),
    )
    assert response.status_code == 200


def test_join_as_parent_grants_admin_role(client, db):
    admin = create_user(db, email="admin@example.com")
    _create_family(client, admin)
    invitation = _create_invitation(client, admin, rol_familiar="madre")

    invited = create_user(db, email="mother@example.com")
    response = client.post(
        "/api/v1/invitations/join",
        json={"codigo": invitation["codigo"]},
        headers=auth_headers(invited),
    )

    assert response.status_code == 200
    assert response.json()["role"] == "admin"
    assert response.json()["rol_familiar"] == "madre"
    membership = db.query(Membership).filter(Membership.user_id == invited.id).first()
    assert membership is not None
    assert membership.role == RoleEnum.admin
    assert membership.rol_familiar == FamilyRoleEnum.madre


def test_join_ignores_role_sent_in_request(client, db):
    admin = create_user(db, email="admin@example.com")
    _create_family(client, admin)
    invitation = _create_invitation(client, admin, rol_familiar="hijo")

    invited = create_user(db, email="father@example.com")
    response = client.post(
        "/api/v1/invitations/join",
        json={
            "codigo": invitation["codigo"],
            "rol_familiar": "padre",
            "parentesco": "Padre",
        },
        headers=auth_headers(invited),
    )

    assert response.status_code == 200
    assert response.json()["role"] == "member"
    assert response.json()["rol_familiar"] == "hijo"
    membership = db.query(Membership).filter(Membership.user_id == invited.id).first()
    assert membership is not None
    assert membership.role == RoleEnum.member
    assert membership.rol_familiar == FamilyRoleEnum.hijo
    assert membership.parentesco is None


def test_legacy_invitation_without_role_joins_as_member(client, db):
    admin = create_user(db, email="admin@example.com")
    family_id = _create_family(client, admin)
    invitation = Invitation(
        family_id=family_id,
        codigo="LEGACY01",
        token=None,
        generado_por=admin.id,
        expira_en=datetime.utcnow() + timedelta(days=1),
        usado=False,
        rol_familiar=None,
    )
    db.add(invitation)
    db.commit()

    invited = create_user(db, email="legacy@example.com")
    response = client.post(
        "/api/v1/invitations/join",
        json={"codigo": "LEGACY01"},
        headers=auth_headers(invited),
    )

    assert response.status_code == 200
    assert response.json()["role"] == "member"
    assert response.json()["rol_familiar"] is None
    membership = db.query(Membership).filter(Membership.user_id == invited.id).first()
    assert membership is not None
    assert membership.role == RoleEnum.member
    assert membership.rol_familiar is None


def test_join_as_child_stays_member(client, db):
    admin = create_user(db, email="admin@example.com")
    _create_family(client, admin)
    invitation = _create_invitation(client, admin, rol_familiar="hijo")

    invited = create_user(db, email="son@example.com")
    response = client.post(
        "/api/v1/invitations/join",
        json={"codigo": invitation["codigo"]},
        headers=auth_headers(invited),
    )

    assert response.status_code == 200
    assert response.json()["role"] == "member"
    membership = db.query(Membership).filter(Membership.user_id == invited.id).first()
    assert membership is not None
    assert membership.role == RoleEnum.member
    assert membership.rol_familiar == FamilyRoleEnum.hijo


def test_join_copies_legacy_parentesco_from_invitation(client, db):
    admin = create_user(db, email="admin@example.com")
    family_id = _create_family(client, admin)
    invitation = Invitation(
        family_id=family_id,
        codigo="LEGACY02",
        token=None,
        generado_por=admin.id,
        expira_en=datetime.utcnow() + timedelta(days=1),
        usado=False,
        rol_familiar=FamilyRoleEnum.otro,
        parentesco="Sobrina",
    )
    db.add(invitation)
    db.commit()

    invited = create_user(db, email="niece@example.com")
    response = client.post(
        "/api/v1/invitations/join",
        json={"codigo": "LEGACY02"},
        headers=auth_headers(invited),
    )

    assert response.status_code == 200
    membership = db.query(Membership).filter(Membership.user_id == invited.id).first()
    assert membership is not None
    assert membership.rol_familiar == FamilyRoleEnum.otro
    assert membership.parentesco == "Sobrina"


def test_join_as_extended_roles_stays_member(client, db):
    cases = ["tio", "tia", "abuelo", "abuela", "sobrino", "sobrina", "otro"]
    for index, role in enumerate(cases):
        admin = create_user(db, email=f"extended-admin{index}@example.com")
        _create_family(client, admin)
        invitation = _create_invitation(client, admin, rol_familiar=role)
        invited = create_user(db, email=f"extended{index}@example.com")
        response = client.post(
            "/api/v1/invitations/join",
            json={"codigo": invitation["codigo"]},
            headers=auth_headers(invited),
        )
        assert response.status_code == 200, response.text
        assert response.json()["role"] == "member"
        membership = db.query(Membership).filter(Membership.user_id == invited.id).first()
        assert membership is not None
        assert membership.role == RoleEnum.member
        assert membership.rol_familiar == FamilyRoleEnum(role)


def test_get_invitation_reports_used_status(client, db):
    admin = create_user(db, email="admin@example.com")
    _create_family(client, admin)
    invitation = _create_invitation(client, admin)

    pending = client.get(
        f"/api/v1/families/me/invitations/{invitation['invitation_id']}",
        headers=auth_headers(admin),
    )
    assert pending.status_code == 200
    assert pending.json()["usado"] is False

    invited = create_user(db, email="invited@example.com")
    assert (
        client.post(
            "/api/v1/invitations/join",
            json={"codigo": invitation["codigo"]},
            headers=auth_headers(invited),
        ).status_code
        == 200
    )

    used = client.get(
        f"/api/v1/families/me/invitations/{invitation['invitation_id']}",
        headers=auth_headers(admin),
    )
    assert used.status_code == 200
    assert used.json()["usado"] is True


def test_get_invitation_from_another_family_is_not_found(client, db):
    admin = create_user(db, email="admin@example.com")
    _create_family(client, admin)
    invitation = _create_invitation(client, admin)

    outsider = create_user(db, email="outsider@example.com")
    _create_family(client, outsider)

    response = client.get(
        f"/api/v1/families/me/invitations/{invitation['invitation_id']}",
        headers=auth_headers(outsider),
    )
    assert response.status_code == 404


def test_member_cannot_get_invitation(client, db):
    admin = create_user(db, email="admin@example.com")
    _create_family(client, admin)
    invitation = _create_invitation(client, admin)

    invited = create_user(db, email="invited@example.com")
    assert (
        client.post(
            "/api/v1/invitations/join",
            json={"codigo": invitation["codigo"]},
            headers=auth_headers(invited),
        ).status_code
        == 200
    )

    response = client.get(
        f"/api/v1/families/me/invitations/{invitation['invitation_id']}",
        headers=auth_headers(invited),
    )
    assert response.status_code == 403


def test_list_invitations_returns_only_pending(client, db):
    admin = create_user(db, email="admin@example.com")
    family_id = _create_family(client, admin)
    pending = _create_invitation(client, admin, rol_familiar="abuela")

    used = Invitation(
        family_id=family_id,
        codigo="USED0001",
        token=None,
        generado_por=admin.id,
        expira_en=datetime.utcnow() + timedelta(days=1),
        usado=True,
        rol_familiar=FamilyRoleEnum.hijo,
    )
    expired = Invitation(
        family_id=family_id,
        codigo="EXPIRED2",
        token=None,
        generado_por=admin.id,
        expira_en=datetime.utcnow() - timedelta(hours=1),
        usado=False,
        rol_familiar=FamilyRoleEnum.hija,
    )
    db.add_all([used, expired])
    db.commit()

    response = client.get(
        "/api/v1/families/me/invitations",
        headers=auth_headers(admin),
    )

    assert response.status_code == 200
    body = response.json()
    assert [item["invitation_id"] for item in body] == [pending["invitation_id"]]
    assert body[0]["rol_familiar"] == "abuela"
    assert body[0]["usado"] is False


def test_list_invitations_is_empty_without_pending_codes(client, db):
    admin = create_user(db, email="admin@example.com")
    _create_family(client, admin)

    response = client.get(
        "/api/v1/families/me/invitations",
        headers=auth_headers(admin),
    )

    assert response.status_code == 200
    assert response.json() == []


def test_member_cannot_list_invitations(client, db):
    admin = create_user(db, email="admin@example.com")
    family_id = _create_family(client, admin)
    _create_invitation(client, admin)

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

    response = client.get(
        "/api/v1/families/me/invitations",
        headers=auth_headers(member),
    )

    assert response.status_code == 403


def _load_invitation(db, invitation_id):
    return db.query(Invitation).filter(Invitation.id == uuid.UUID(invitation_id)).first()


def test_revoke_invitation_hides_it_from_the_list(client, db):
    admin = create_user(db, email="admin@example.com")
    _create_family(client, admin)
    first = _create_invitation(client, admin, rol_familiar="hijo")
    second = _create_invitation(client, admin, rol_familiar="abuelo")

    response = client.delete(
        f"/api/v1/families/me/invitations/{first['invitation_id']}",
        headers=auth_headers(admin),
    )

    assert response.status_code == 204
    assert _load_invitation(db, first["invitation_id"]).revocada_en is not None

    listing = client.get(
        "/api/v1/families/me/invitations",
        headers=auth_headers(admin),
    )
    assert listing.status_code == 200
    assert [item["invitation_id"] for item in listing.json()] == [second["invitation_id"]]


def test_revoke_invitation_is_idempotent(client, db):
    admin = create_user(db, email="admin@example.com")
    _create_family(client, admin)
    invitation = _create_invitation(client, admin)

    url = f"/api/v1/families/me/invitations/{invitation['invitation_id']}"
    first = client.delete(url, headers=auth_headers(admin))
    second = client.delete(url, headers=auth_headers(admin))

    assert first.status_code == 204
    assert second.status_code == 204


def test_member_cannot_revoke_invitation(client, db):
    admin = create_user(db, email="admin@example.com")
    family_id = _create_family(client, admin)
    invitation = _create_invitation(client, admin)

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

    response = client.delete(
        f"/api/v1/families/me/invitations/{invitation['invitation_id']}",
        headers=auth_headers(member),
    )

    assert response.status_code == 403


def test_revoke_unknown_invitation_returns_404(client, db):
    admin = create_user(db, email="admin@example.com")
    _create_family(client, admin)

    response = client.delete(
        f"/api/v1/families/me/invitations/{uuid.uuid4()}",
        headers=auth_headers(admin),
    )

    assert response.status_code == 404


def test_revoke_used_invitation_conflicts(client, db):
    admin = create_user(db, email="admin@example.com")
    _create_family(client, admin)
    invitation = _create_invitation(client, admin)
    stored = _load_invitation(db, invitation["invitation_id"])
    stored.usado = True
    db.commit()

    response = client.delete(
        f"/api/v1/families/me/invitations/{invitation['invitation_id']}",
        headers=auth_headers(admin),
    )

    assert response.status_code == 409


def test_revoke_expired_invitation_conflicts(client, db):
    admin = create_user(db, email="admin@example.com")
    _create_family(client, admin)
    invitation = _create_invitation(client, admin)
    stored = _load_invitation(db, invitation["invitation_id"])
    stored.expira_en = datetime.now(timezone.utc) - timedelta(days=1)
    db.commit()

    response = client.delete(
        f"/api/v1/families/me/invitations/{invitation['invitation_id']}",
        headers=auth_headers(admin),
    )

    assert response.status_code == 409


def test_join_revoked_invitation_fails(client, db):
    admin = create_user(db, email="admin@example.com")
    _create_family(client, admin)
    invitation = _create_invitation(client, admin)

    client.delete(
        f"/api/v1/families/me/invitations/{invitation['invitation_id']}",
        headers=auth_headers(admin),
    )

    newcomer = create_user(db, email="newcomer@example.com")
    response = client.post(
        "/api/v1/invitations/join",
        json={"codigo": invitation["codigo"]},
        headers=auth_headers(newcomer),
    )

    assert response.status_code == 400
    assert response.json()["detail"] == "Invitation code revoked"


def test_create_invitation_blocked_at_member_limit(client, db):
    admin = create_user(db, email="admin@example.com")
    family_id = _create_family(client, admin)
    for index in range(4):
        member = create_user(db, email=f"limit-member{index}@example.com")
        db.add(
            Membership(
                user_id=member.id,
                family_id=family_id,
                role=RoleEnum.member,
                rol_familiar=FamilyRoleEnum.hijo,
                estado=StatusEnum.activo,
            )
        )
    db.commit()

    response = client.post(
        "/api/v1/families/me/invitations",
        json={"rol_familiar": "hijo"},
        headers=auth_headers(admin),
    )
    assert response.status_code == 400
    assert "member limit" in response.json()["detail"].lower()


def test_parent_invitation_blocked_when_admin_slots_full(client, db):
    admin = create_user(db, email="admin@example.com")
    family_id = _create_family(client, admin)
    second_admin = create_user(db, email="second-admin@example.com")
    db.add(
        Membership(
            user_id=second_admin.id,
            family_id=family_id,
            role=RoleEnum.admin,
            rol_familiar=FamilyRoleEnum.madre,
            estado=StatusEnum.activo,
        )
    )
    db.commit()

    blocked = client.post(
        "/api/v1/families/me/invitations",
        json={"rol_familiar": "padre"},
        headers=auth_headers(admin),
    )
    assert blocked.status_code == 400
    assert "admin limit" in blocked.json()["detail"].lower()

    allowed = client.post(
        "/api/v1/families/me/invitations",
        json={"rol_familiar": "hijo"},
        headers=auth_headers(admin),
    )
    assert allowed.status_code == 201


def test_join_parent_blocked_when_admin_slots_full(client, db):
    admin = create_user(db, email="admin@example.com")
    family_id = _create_family(client, admin)
    invitation = _create_invitation(client, admin, rol_familiar="madre")

    second_admin = create_user(db, email="second-admin@example.com")
    db.add(
        Membership(
            user_id=second_admin.id,
            family_id=family_id,
            role=RoleEnum.admin,
            rol_familiar=FamilyRoleEnum.padre,
            estado=StatusEnum.activo,
        )
    )
    db.commit()

    invited = create_user(db, email="mother@example.com")
    response = client.post(
        "/api/v1/invitations/join",
        json={"codigo": invitation["codigo"]},
        headers=auth_headers(invited),
    )
    assert response.status_code == 400
    assert "admin limit" in response.json()["detail"].lower()
    assert (
        db.query(Membership)
        .filter(Membership.user_id == invited.id, Membership.family_id == family_id)
        .first()
        is None
    )
    db.refresh(admin)
    persisted = db.query(Invitation).filter(Invitation.codigo == invitation["codigo"]).one()
    assert persisted.usado is False


def test_legacy_family_over_member_limit_blocks_invitation_and_join(client, db):
    admin = create_user(db, email="admin@example.com")
    family_id = _create_family(client, admin)
    invitation = _create_invitation(client, admin, rol_familiar="hijo")

    for index in range(5):
        member = create_user(db, email=f"legacy-member{index}@example.com")
        db.add(
            Membership(
                user_id=member.id,
                family_id=family_id,
                role=RoleEnum.member,
                rol_familiar=FamilyRoleEnum.hijo,
                estado=StatusEnum.activo,
            )
        )
    db.commit()

    create_response = client.post(
        "/api/v1/families/me/invitations",
        json={"rol_familiar": "hijo"},
        headers=auth_headers(admin),
    )
    assert create_response.status_code == 400
    assert "member limit" in create_response.json()["detail"].lower()

    invited = create_user(db, email="late@example.com")
    join_response = client.post(
        "/api/v1/invitations/join",
        json={"codigo": invitation["codigo"]},
        headers=auth_headers(invited),
    )
    assert join_response.status_code == 400
    assert "member limit" in join_response.json()["detail"].lower()

    active_count = (
        db.query(Membership)
        .filter(Membership.family_id == family_id, Membership.estado == StatusEnum.activo)
        .count()
    )
    assert active_count == 6


def test_legacy_family_over_admin_limit_blocks_invitation_and_join(client, db):
    admin = create_user(db, email="admin@example.com")
    family_id = _create_family(client, admin)
    invitation = _create_invitation(client, admin, rol_familiar="hijo")

    for index in range(2):
        extra_admin = create_user(db, email=f"legacy-admin{index}@example.com")
        db.add(
            Membership(
                user_id=extra_admin.id,
                family_id=family_id,
                role=RoleEnum.admin,
                rol_familiar=FamilyRoleEnum.hijo,
                estado=StatusEnum.activo,
            )
        )
    db.commit()

    create_response = client.post(
        "/api/v1/families/me/invitations",
        json={"rol_familiar": "hijo"},
        headers=auth_headers(admin),
    )
    assert create_response.status_code == 400
    assert "admin limit" in create_response.json()["detail"].lower()

    invited = create_user(db, email="late@example.com")
    join_response = client.post(
        "/api/v1/invitations/join",
        json={"codigo": invitation["codigo"]},
        headers=auth_headers(invited),
    )
    assert join_response.status_code == 400
    assert "admin limit" in join_response.json()["detail"].lower()

    admin_count = (
        db.query(Membership)
        .filter(
            Membership.family_id == family_id,
            Membership.estado == StatusEnum.activo,
            Membership.role == RoleEnum.admin,
        )
        .count()
    )
    assert admin_count == 3
