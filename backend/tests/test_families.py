import uuid

from app.models.family import Family, FamilyStatusEnum
from app.models.membership import FamilyRoleEnum, Membership, RoleEnum, StatusEnum
from tests.conftest import auth_headers, create_user


def _create_family(client, user, nombre="Familia Pérez", moneda="MXN"):
    return client.post(
        "/api/v1/families",
        json={"nombre": nombre, "moneda_local": moneda},
        headers=auth_headers(user),
    )


def test_create_family_assigns_admin_role(client, db):
    user = create_user(db)
    response = _create_family(client, user, moneda="mxn")

    assert response.status_code == 201
    body = response.json()
    assert body["family"]["moneda_local"] == "MXN"
    assert body["membership"]["role"] == "admin"
    assert body["tokens"]["access_token"]


def test_create_family_records_family_role(client, db):
    user = create_user(db)
    response = client.post(
        "/api/v1/families",
        json={"nombre": "Familia", "moneda_local": "MXN", "rol_familiar": "madre"},
        headers=auth_headers(user),
    )

    assert response.status_code == 201
    membership = db.query(Membership).filter(Membership.user_id == user.id).first()
    assert membership is not None
    assert membership.role == RoleEnum.admin
    assert membership.rol_familiar == FamilyRoleEnum.madre


def test_create_family_defaults_creator_to_parent_role(client, db):
    user = create_user(db)
    response = _create_family(client, user)

    assert response.status_code == 201
    membership = db.query(Membership).filter(Membership.user_id == user.id).first()
    assert membership is not None
    assert membership.rol_familiar == FamilyRoleEnum.padre


def test_create_family_rejects_child_role_for_creator(client, db):
    user = create_user(db)
    response = client.post(
        "/api/v1/families",
        json={"nombre": "Familia", "moneda_local": "MXN", "rol_familiar": "hijo"},
        headers=auth_headers(user),
    )

    assert response.status_code == 422


def test_family_detail_exposes_family_role(client, db):
    admin = create_user(db, email="admin@example.com")
    response = client.post(
        "/api/v1/families",
        json={"nombre": "Familia", "moneda_local": "MXN", "rol_familiar": "madre"},
        headers=auth_headers(admin),
    )
    assert response.status_code == 201

    detail = client.get("/api/v1/families/me", headers=auth_headers(admin))
    assert detail.status_code == 200
    member = detail.json()["members"][0]
    assert member["rol_familiar"] == "madre"
    assert member["rol_permiso"] == "admin"


def test_second_family_is_rejected(client, db):
    user = create_user(db)
    assert _create_family(client, user).status_code == 201

    response = _create_family(client, user, nombre="Otra familia")
    assert response.status_code == 400


def test_invalid_currency_is_rejected(client, db):
    user = create_user(db)
    response = _create_family(client, user, moneda="MXNX")
    assert response.status_code == 422
    assert isinstance(response.json()["detail"], str)


def test_non_iso_currency_codes_are_rejected(client, db):
    for index, code in enumerate(["AAA", "ZZZ"]):
        user = create_user(db, email=f"currency-{index}@example.com")
        response = _create_family(client, user, moneda=code)
        assert response.status_code == 422


def test_get_family_without_membership_returns_403(client, db):
    user = create_user(db)
    response = client.get("/api/v1/families/me", headers=auth_headers(user))
    assert response.status_code == 403


def test_family_detail_lists_active_members(client, db):
    admin = create_user(db, email="admin@example.com")
    create_response = _create_family(client, admin)
    family_id = uuid.UUID(create_response.json()["family"]["id"])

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

    response = client.get("/api/v1/families/me", headers=auth_headers(admin))
    assert response.status_code == 200
    assert response.json()["member_count"] == 2


def test_admin_cannot_remove_self(client, db):
    admin = create_user(db, email="admin@example.com")
    _create_family(client, admin)

    response = client.delete(
        f"/api/v1/families/me/members/{admin.id}",
        headers=auth_headers(admin),
    )
    assert response.status_code == 400


def test_admin_can_promote_and_remove_member(client, db):
    admin = create_user(db, email="admin@example.com")
    create_response = _create_family(client, admin)
    family_id = uuid.UUID(create_response.json()["family"]["id"])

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

    promote = client.post(
        f"/api/v1/families/me/members/{member.id}/promote",
        headers=auth_headers(admin),
    )
    assert promote.status_code == 200
    assert promote.json() == {"success": True}

    remove = client.delete(
        f"/api/v1/families/me/members/{member.id}",
        headers=auth_headers(admin),
    )
    assert remove.status_code == 200


def _add_member(db, family_id, email):
    member = create_user(db, email=email)
    db.add(
        Membership(
            user_id=member.id,
            family_id=family_id,
            role=RoleEnum.member,
            estado=StatusEnum.activo,
        )
    )
    db.commit()
    db.refresh(member)
    return member


def test_member_cannot_promote_member(client, db):
    admin = create_user(db, email="admin@example.com")
    create_response = _create_family(client, admin)
    family_id = uuid.UUID(create_response.json()["family"]["id"])

    actor = _add_member(db, family_id, "actor@example.com")
    target = _add_member(db, family_id, "target@example.com")

    response = client.post(
        f"/api/v1/families/me/members/{target.id}/promote",
        headers=auth_headers(actor, family_id=family_id, role="member"),
    )

    assert response.status_code == 403


def test_member_cannot_remove_member(client, db):
    admin = create_user(db, email="admin@example.com")
    create_response = _create_family(client, admin)
    family_id = uuid.UUID(create_response.json()["family"]["id"])

    actor = _add_member(db, family_id, "actor@example.com")
    target = _add_member(db, family_id, "target@example.com")

    response = client.delete(
        f"/api/v1/families/me/members/{target.id}",
        headers=auth_headers(actor, family_id=family_id, role="member"),
    )

    assert response.status_code == 403


def test_last_admin_cannot_be_removed(client, db):
    admin = create_user(db, email="admin@example.com")
    create_response = _create_family(client, admin)
    family_id = uuid.UUID(create_response.json()["family"]["id"])

    response = client.delete(
        f"/api/v1/families/me/members/{admin.id}",
        headers=auth_headers(admin, family_id=family_id, role="admin"),
    )

    assert response.status_code == 400
    membership = (
        db.query(Membership)
        .filter(Membership.user_id == admin.id, Membership.family_id == family_id)
        .first()
    )
    assert membership is not None
    assert membership.estado == StatusEnum.activo


def test_admin_can_remove_another_admin_when_one_remains(client, db):
    admin = create_user(db, email="admin@example.com")
    create_response = _create_family(client, admin)
    family_id = uuid.UUID(create_response.json()["family"]["id"])

    other_admin = create_user(db, email="other-admin@example.com")
    db.add(
        Membership(
            user_id=other_admin.id,
            family_id=family_id,
            role=RoleEnum.admin,
            estado=StatusEnum.activo,
        )
    )
    db.commit()

    response = client.delete(
        f"/api/v1/families/me/members/{other_admin.id}",
        headers=auth_headers(admin, family_id=family_id, role="admin"),
    )

    assert response.status_code == 200
    db.expire_all()
    removed = (
        db.query(Membership)
        .filter(
            Membership.user_id == other_admin.id,
            Membership.family_id == family_id,
        )
        .one()
    )
    remaining = (
        db.query(Membership)
        .filter(Membership.user_id == admin.id, Membership.family_id == family_id)
        .one()
    )
    assert removed.estado == StatusEnum.inactivo
    assert remaining.estado == StatusEnum.activo


def test_single_member_can_delete_family_with_soft_delete(client, db):
    admin = create_user(db)
    response = _create_family(client, admin)
    family_id = uuid.UUID(response.json()["family"]["id"])

    delete = client.delete("/api/v1/families/me", headers=auth_headers(admin))
    assert delete.status_code == 200
    assert delete.json()["success"] is True

    db.expire_all()
    family = db.query(Family).filter(Family.id == family_id).one()
    membership = (
        db.query(Membership)
        .filter(Membership.user_id == admin.id, Membership.family_id == family_id)
        .one()
    )
    assert family.estado == FamilyStatusEnum.eliminado
    assert family.fecha_eliminacion is not None
    assert membership.estado == StatusEnum.inactivo

    detail = client.get("/api/v1/families/me", headers=auth_headers(admin))
    assert detail.status_code == 403


def test_delete_family_with_more_than_one_member_is_rejected(client, db):
    admin = create_user(db, email="admin@example.com")
    response = _create_family(client, admin)
    family_id = uuid.UUID(response.json()["family"]["id"])
    _add_member(db, family_id, "second@example.com")

    delete = client.delete("/api/v1/families/me", headers=auth_headers(admin))
    assert delete.status_code == 400
    assert "one member" in delete.json()["detail"]

    family = db.query(Family).filter(Family.id == family_id).one()
    assert family.estado == FamilyStatusEnum.activo


def test_leave_family_reassigns_oldest_member_as_admin(client, db):
    admin = create_user(db, email="admin@example.com")
    response = _create_family(client, admin)
    family_id = uuid.UUID(response.json()["family"]["id"])
    _add_member(db, family_id, "oldest@example.com")
    _add_member(db, family_id, "newest@example.com")

    expected = (
        db.query(Membership)
        .filter(
            Membership.family_id == family_id,
            Membership.estado == StatusEnum.activo,
            Membership.user_id != admin.id,
        )
        .order_by(Membership.fecha_union.asc(), Membership.id.asc())
        .first()
    )
    assert expected is not None
    expected_user_id = expected.user_id

    leave = client.post("/api/v1/families/me/leave", headers=auth_headers(admin))
    assert leave.status_code == 200
    assert leave.json()["success"] is True

    db.expire_all()
    reassigned = (
        db.query(Membership)
        .filter(
            Membership.user_id == expected_user_id,
            Membership.family_id == family_id,
            Membership.estado == StatusEnum.activo,
        )
        .one()
    )
    assert reassigned.role == RoleEnum.admin


def test_leave_family_with_one_member_is_rejected(client, db):
    admin = create_user(db)
    _create_family(client, admin)

    leave = client.post("/api/v1/families/me/leave", headers=auth_headers(admin))
    assert leave.status_code == 400
    assert "one member" in leave.json()["detail"]


def _add_member_with_role(db, family_id, email, role=RoleEnum.member, rol_familiar=None):
    member = create_user(db, email=email)
    db.add(
        Membership(
            user_id=member.id,
            family_id=family_id,
            role=role,
            rol_familiar=rol_familiar,
            estado=StatusEnum.activo,
        )
    )
    db.commit()
    db.refresh(member)
    return member


def _add_admin(db, family_id, email, rol_familiar=FamilyRoleEnum.madre):
    return _add_member_with_role(
        db,
        family_id,
        email,
        role=RoleEnum.admin,
        rol_familiar=rol_familiar,
    )


def test_promotion_blocked_at_admin_limit(client, db):
    admin = create_user(db, email="admin@example.com")
    create_response = _create_family(client, admin)
    family_id = uuid.UUID(create_response.json()["family"]["id"])
    _add_admin(db, family_id, "second-admin@example.com")
    member = _add_member_with_role(
        db,
        family_id,
        "member@example.com",
        rol_familiar=FamilyRoleEnum.hijo,
    )

    response = client.post(
        f"/api/v1/families/me/members/{member.id}/promote",
        headers=auth_headers(admin, family_id=family_id, role="admin"),
    )
    assert response.status_code == 400
    assert "admin limit" in response.json()["detail"].lower()
    db.expire_all()
    persisted = (
        db.query(Membership)
        .filter(Membership.user_id == member.id, Membership.family_id == family_id)
        .one()
    )
    assert persisted.role == RoleEnum.member


def test_promoted_admin_can_promote_when_slot_free(client, db):
    # Legacy family whose sole admin is a non-parent promoted admin.
    family_owner = create_user(db, email="owner@example.com")
    family_response = _create_family(client, family_owner)
    family_id = uuid.UUID(family_response.json()["family"]["id"])
    admin_membership = (
        db.query(Membership)
        .filter(Membership.user_id == family_owner.id, Membership.family_id == family_id)
        .one()
    )
    admin_membership.role = RoleEnum.admin
    admin_membership.rol_familiar = FamilyRoleEnum.hijo
    target = _add_member_with_role(
        db,
        family_id,
        "target@example.com",
        rol_familiar=FamilyRoleEnum.hijo,
    )
    db.commit()

    response = client.post(
        f"/api/v1/families/me/members/{target.id}/promote",
        headers=auth_headers(family_owner, family_id=family_id, role="admin"),
    )
    assert response.status_code == 200
    db.expire_all()
    persisted = (
        db.query(Membership)
        .filter(Membership.user_id == target.id, Membership.family_id == family_id)
        .one()
    )
    assert persisted.role == RoleEnum.admin
    assert persisted.rol_familiar == FamilyRoleEnum.hijo


def test_parent_admin_can_revoke_promoted_admin(client, db):
    admin = create_user(db, email="admin@example.com")
    create_response = _create_family(client, admin)
    family_id = uuid.UUID(create_response.json()["family"]["id"])
    member = _add_member_with_role(
        db,
        family_id,
        "member@example.com",
        rol_familiar=FamilyRoleEnum.hijo,
    )
    promote = client.post(
        f"/api/v1/families/me/members/{member.id}/promote",
        headers=auth_headers(admin, family_id=family_id, role="admin"),
    )
    assert promote.status_code == 200

    response = client.post(
        f"/api/v1/families/me/members/{member.id}/revoke-admin",
        headers=auth_headers(admin, family_id=family_id, role="admin"),
    )
    assert response.status_code == 200
    assert response.json() == {"success": True}
    db.expire_all()
    persisted = (
        db.query(Membership)
        .filter(Membership.user_id == member.id, Membership.family_id == family_id)
        .one()
    )
    assert persisted.role == RoleEnum.member
    assert persisted.rol_familiar == FamilyRoleEnum.hijo
    assert persisted.estado == StatusEnum.activo


def test_mother_admin_can_revoke_promoted_admin(client, db):
    admin = create_user(db, email="mother@example.com")
    response = client.post(
        "/api/v1/families",
        json={"nombre": "Familia Madre", "moneda_local": "MXN", "rol_familiar": "madre"},
        headers=auth_headers(admin),
    )
    assert response.status_code == 201
    family_id = uuid.UUID(response.json()["family"]["id"])
    member = _add_member_with_role(
        db,
        family_id,
        "member@example.com",
        rol_familiar=FamilyRoleEnum.sobrino,
    )
    assert (
        client.post(
            f"/api/v1/families/me/members/{member.id}/promote",
            headers=auth_headers(admin, family_id=family_id, role="admin"),
        ).status_code
        == 200
    )

    revoke = client.post(
        f"/api/v1/families/me/members/{member.id}/revoke-admin",
        headers=auth_headers(admin, family_id=family_id, role="admin"),
    )
    assert revoke.status_code == 200


def test_promoted_admin_cannot_revoke_parent_or_another_admin(client, db):
    parent = create_user(db, email="parent@example.com")
    create_response = _create_family(client, parent)
    family_id = uuid.UUID(create_response.json()["family"]["id"])
    promoted = _add_member_with_role(
        db,
        family_id,
        "promoted@example.com",
        rol_familiar=FamilyRoleEnum.hijo,
    )
    assert (
        client.post(
            f"/api/v1/families/me/members/{promoted.id}/promote",
            headers=auth_headers(parent, family_id=family_id, role="admin"),
        ).status_code
        == 200
    )
    other_admin = _add_admin(db, family_id, "other-admin@example.com", FamilyRoleEnum.hija)

    parent_response = client.post(
        f"/api/v1/families/me/members/{parent.id}/revoke-admin",
        headers=auth_headers(promoted, family_id=family_id, role="admin"),
    )
    assert parent_response.status_code == 403

    other_response = client.post(
        f"/api/v1/families/me/members/{other_admin.id}/revoke-admin",
        headers=auth_headers(promoted, family_id=family_id, role="admin"),
    )
    assert other_response.status_code == 403


def test_parent_admin_cannot_revoke_parent_admin(client, db):
    parent = create_user(db, email="parent@example.com")
    create_response = _create_family(client, parent)
    family_id = uuid.UUID(create_response.json()["family"]["id"])
    mother = _add_admin(db, family_id, "mother@example.com", FamilyRoleEnum.madre)

    response = client.post(
        f"/api/v1/families/me/members/{mother.id}/revoke-admin",
        headers=auth_headers(parent, family_id=family_id, role="admin"),
    )
    assert response.status_code == 400
    assert "parent" in response.json()["detail"].lower()


def test_parent_admin_cannot_revoke_self(client, db):
    parent = create_user(db, email="parent@example.com")
    create_response = _create_family(client, parent)
    family_id = uuid.UUID(create_response.json()["family"]["id"])

    response = client.post(
        f"/api/v1/families/me/members/{parent.id}/revoke-admin",
        headers=auth_headers(parent, family_id=family_id, role="admin"),
    )
    assert response.status_code == 400
    assert "themselves" in response.json()["detail"].lower()


def test_leave_family_does_not_promote_when_another_admin_remains(client, db):
    admin = create_user(db, email="admin@example.com")
    create_response = _create_family(client, admin)
    family_id = uuid.UUID(create_response.json()["family"]["id"])
    other_admin = _add_admin(db, family_id, "other-admin@example.com", FamilyRoleEnum.madre)
    member = _add_member_with_role(
        db,
        family_id,
        "member@example.com",
        rol_familiar=FamilyRoleEnum.hijo,
    )

    leave = client.post("/api/v1/families/me/leave", headers=auth_headers(admin))
    assert leave.status_code == 200

    db.expire_all()
    remaining_admin = (
        db.query(Membership)
        .filter(Membership.user_id == other_admin.id, Membership.family_id == family_id)
        .one()
    )
    remaining_member = (
        db.query(Membership)
        .filter(Membership.user_id == member.id, Membership.family_id == family_id)
        .one()
    )
    assert remaining_admin.role == RoleEnum.admin
    assert remaining_member.role == RoleEnum.member
