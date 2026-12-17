from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import create_access_token, create_refresh_token
from app.models.family import Family, FamilyStatusEnum
from app.models.membership import (
    FAMILY_ADMIN_LIMIT,
    PARENT_ROLES,
    Membership,
    RoleEnum,
    StatusEnum,
)
from app.models.user import User
from app.realtime.events import publish_family_changed


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _active_membership(db: Session, user_id):
    return (
        db.query(Membership)
        .filter(
            Membership.user_id == user_id,
            Membership.estado == StatusEnum.activo,
        )
        .first()
    )


def create_family(db: Session, user_id, request):
    if _active_membership(db, user_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User already belongs to a family",
        )

    try:
        family = Family(
            nombre=request.nombre,
            moneda_local=request.moneda_local,
            creado_por=user_id,
        )
        db.add(family)
        db.flush()

        membership = Membership(
            user_id=user_id,
            family_id=family.id,
            role=RoleEnum.admin,
            rol_familiar=request.rol_familiar,
            estado=StatusEnum.activo,
        )
        db.add(membership)
        db.flush()

        from app.services.category_seed import seed_family_categories

        seed_family_categories(db, family.id)
        db.commit()
        db.refresh(family)
        db.refresh(membership)
    except IntegrityError:
        db.rollback()
        if _active_membership(db, user_id):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="User already belongs to a family",
            ) from None
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Family could not be created due to a conflict",
        ) from None
    except Exception:
        db.rollback()
        raise

    token_data = {"user_id": str(user_id), "family_id": str(family.id), "role": "admin"}
    access_token = create_access_token(token_data)
    refresh_token = create_refresh_token(token_data)

    from app.schemas.family import (
        FamilyCreateResponse,
        FamilyResponse,
        MembershipInfo,
        TokensResponse,
    )

    return FamilyCreateResponse(
        family=FamilyResponse(
            id=str(family.id),
            nombre=family.nombre,
            moneda_local=family.moneda_local,
            creado_por=str(family.creado_por),
            fecha_creacion=family.fecha_creacion,
            estado=family.estado.value,
        ),
        membership=MembershipInfo(
            role="admin",
            rol_familiar=membership.rol_familiar.value if membership.rol_familiar else None,
            estado="activo",
        ),
        tokens=TokensResponse(access_token=access_token, refresh_token=refresh_token),
    )


def get_family_detail(db: Session, user_id):
    membership = _active_membership(db, user_id)
    if not membership:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User does not belong to a family",
        )

    family = (
        db.query(Family)
        .filter(Family.id == membership.family_id, Family.estado == FamilyStatusEnum.activo)
        .first()
    )
    if not family:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Family not found",
        )

    rows = (
        db.query(Membership, User)
        .join(User, Membership.user_id == User.id)
        .filter(
            Membership.family_id == family.id,
            Membership.estado == StatusEnum.activo,
        )
        .all()
    )

    from app.schemas.family import FamilyDetailResponse, FamilyResponse, MemberInfo

    members = [
        MemberInfo(
            user_id=str(user.id),
            nombre_visualizacion=user.nombre_visualizacion,
            foto_avatar=user.foto_avatar,
            role=member.role.value,
            rol_familiar=member.rol_familiar.value if member.rol_familiar else None,
            rol_permiso=member.role.value,
            parentesco=member.parentesco,
            estado=member.estado.value,
            created_at=member.fecha_union,
        )
        for member, user in rows
    ]

    return FamilyDetailResponse(
        family=FamilyResponse(
            id=str(family.id),
            nombre=family.nombre,
            moneda_local=family.moneda_local,
            creado_por=str(family.creado_por),
            fecha_creacion=family.fecha_creacion,
            estado=family.estado.value,
        ),
        members=members,
        member_count=len(members),
        puesta_en_marcha_vista=bool(membership.puesta_en_marcha_vista),
    )


def mark_setup_card_seen(db: Session, user_id):
    membership = _active_membership(db, user_id)
    if not membership:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User does not belong to a family",
        )

    family = (
        db.query(Family)
        .filter(Family.id == membership.family_id, Family.estado == FamilyStatusEnum.activo)
        .first()
    )
    if not family:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Family not found",
        )

    if not membership.puesta_en_marcha_vista:
        membership.puesta_en_marcha_vista = True
        db.commit()
    return None


def _require_admin(db: Session, user_id):
    membership = _active_membership(db, user_id)
    if not membership or membership.role != RoleEnum.admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only admins can manage members",
        )
    return membership


def _lock_family(db: Session, family_id):
    family = db.query(Family).filter(Family.id == family_id).with_for_update().first()
    if not family:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Family not found",
        )
    return family


def _lock_active_admin(db: Session, admin_id, family_id):
    admin_membership = (
        db.query(Membership)
        .filter(
            Membership.user_id == admin_id,
            Membership.family_id == family_id,
            Membership.estado == StatusEnum.activo,
        )
        .with_for_update()
        .first()
    )
    if not admin_membership or admin_membership.role != RoleEnum.admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only admins can manage members",
        )
    return admin_membership


def _active_admin_count(db: Session, family_id) -> int:
    return (
        db.query(Membership)
        .filter(
            Membership.family_id == family_id,
            Membership.estado == StatusEnum.activo,
            Membership.role == RoleEnum.admin,
        )
        .count()
    )


def promote_member(db: Session, admin_id, user_id):
    admin_membership = _require_admin(db, admin_id)
    family_id = admin_membership.family_id
    _lock_family(db, family_id)
    _lock_active_admin(db, admin_id, family_id)

    target = (
        db.query(Membership)
        .filter(
            Membership.user_id == user_id,
            Membership.family_id == family_id,
            Membership.estado == StatusEnum.activo,
        )
        .with_for_update()
        .first()
    )
    if not target:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Member not found",
        )

    if target.role == RoleEnum.admin:
        return {"success": True}

    if _active_admin_count(db, family_id) >= FAMILY_ADMIN_LIMIT:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Family has reached maximum admin limit",
        )

    target.role = RoleEnum.admin
    db.commit()
    publish_family_changed(family_id)
    return {"success": True}


def revoke_member_admin(db: Session, admin_id, user_id):
    admin_membership = _require_admin(db, admin_id)
    family_id = admin_membership.family_id
    _lock_family(db, family_id)
    admin_membership = _lock_active_admin(db, admin_id, family_id)

    if admin_membership.rol_familiar not in PARENT_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only parent admins can revoke admin access",
        )

    if str(admin_id) == str(user_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Admins cannot revoke themselves",
        )

    target = (
        db.query(Membership)
        .filter(
            Membership.user_id == user_id,
            Membership.family_id == family_id,
            Membership.estado == StatusEnum.activo,
        )
        .with_for_update()
        .first()
    )
    if not target:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Member not found",
        )

    if target.rol_familiar in PARENT_ROLES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Parent roles always remain admins",
        )

    if target.role != RoleEnum.admin:
        return {"success": True}

    target.role = RoleEnum.member
    db.commit()
    publish_family_changed(family_id)
    return {"success": True}


def remove_member(db: Session, admin_id, user_id):
    admin_membership = _require_admin(db, admin_id)

    if str(admin_id) == str(user_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Admins cannot remove themselves",
        )

    family_id = admin_membership.family_id
    _lock_family(db, family_id)

    admin_membership = (
        db.query(Membership)
        .filter(
            Membership.user_id == admin_id,
            Membership.family_id == family_id,
            Membership.estado == StatusEnum.activo,
        )
        .with_for_update()
        .first()
    )
    if not admin_membership or admin_membership.role != RoleEnum.admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only admins can manage members",
        )

    target = (
        db.query(Membership)
        .filter(
            Membership.user_id == user_id,
            Membership.family_id == family_id,
            Membership.estado == StatusEnum.activo,
        )
        .with_for_update()
        .first()
    )
    if not target:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Member not found",
        )

    if target.role == RoleEnum.admin:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Admins cannot remove other admins",
        )

    target.estado = StatusEnum.inactivo
    _rearm_setup_card_if_needed(db, family_id)
    db.commit()
    publish_family_changed(family_id, close_user_id=user_id)
    return {"success": True}


def _active_members_ordered(db: Session, family_id):
    return (
        db.query(Membership)
        .filter(
            Membership.family_id == family_id,
            Membership.estado == StatusEnum.activo,
        )
        .order_by(Membership.fecha_union.asc(), Membership.id.asc())
        .all()
    )


def _rearm_setup_card_if_needed(db: Session, family_id) -> None:
    """Reinicia la tarjeta de puesta en marcha si solo queda una persona activa (FR-068)."""
    db.flush()
    active = _active_members_ordered(db, family_id)
    if len(active) == 1:
        active[0].puesta_en_marcha_vista = False
        db.flush()


def _reassign_admin_if_needed(db: Session, family_id) -> None:
    db.flush()
    remaining_admins = (
        db.query(Membership)
        .filter(
            Membership.family_id == family_id,
            Membership.estado == StatusEnum.activo,
            Membership.role == RoleEnum.admin,
        )
        .count()
    )
    if remaining_admins > 0:
        return
    oldest = _active_members_ordered(db, family_id)
    if oldest:
        oldest[0].role = RoleEnum.admin
        db.flush()


def _lifecycle_tokens(user_id):
    from app.schemas.family import TokensResponse

    token_data = {"user_id": str(user_id), "family_id": None, "role": None}
    return TokensResponse(
        access_token=create_access_token(token_data),
        refresh_token=create_refresh_token(token_data),
    )


def leave_family(db: Session, user_id):
    membership = _active_membership(db, user_id)
    if not membership:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User does not belong to a family",
        )

    family = _lock_family(db, membership.family_id)
    if family.estado != FamilyStatusEnum.activo:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Family not found",
        )

    locked = (
        db.query(Membership)
        .filter(
            Membership.user_id == user_id,
            Membership.family_id == family.id,
            Membership.estado == StatusEnum.activo,
        )
        .with_for_update()
        .first()
    )
    if not locked:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User does not belong to a family",
        )

    members = _active_members_ordered(db, family.id)
    if len(members) <= 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Family can only be deleted when it has one member",
        )

    family_id = family.id
    locked.estado = StatusEnum.inactivo
    _reassign_admin_if_needed(db, family.id)
    _rearm_setup_card_if_needed(db, family.id)
    db.commit()
    publish_family_changed(family_id, close_user_id=user_id)

    from app.schemas.family import FamilyLifecycleResponse

    return FamilyLifecycleResponse(
        success=True,
        family_id=None,
        tokens=_lifecycle_tokens(user_id),
    )


def delete_family(db: Session, user_id):
    membership = _active_membership(db, user_id)
    if not membership:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User does not belong to a family",
        )

    family = _lock_family(db, membership.family_id)
    if family.estado != FamilyStatusEnum.activo:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Family not found",
        )

    locked = (
        db.query(Membership)
        .filter(
            Membership.user_id == user_id,
            Membership.family_id == family.id,
            Membership.estado == StatusEnum.activo,
        )
        .with_for_update()
        .first()
    )
    if not locked:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User does not belong to a family",
        )

    members = _active_members_ordered(db, family.id)
    if len(members) != 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Family can only be deleted when it has one member",
        )

    family_id = family.id
    family.estado = FamilyStatusEnum.eliminado
    family.fecha_eliminacion = _utcnow()
    locked.estado = StatusEnum.inactivo
    db.commit()
    publish_family_changed(family_id, close_all=True)

    from app.schemas.family import FamilyLifecycleResponse

    return FamilyLifecycleResponse(
        success=True,
        family_id=None,
        tokens=_lifecycle_tokens(user_id),
    )
