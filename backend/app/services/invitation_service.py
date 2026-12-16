import re
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import create_access_token, create_refresh_token
from app.models.family import Family, FamilyStatusEnum
from app.models.invitation import Invitation
from app.models.membership import (
    FAMILY_ADMIN_LIMIT,
    FAMILY_MEMBER_LIMIT,
    PARENT_ROLES,
    Membership,
    RoleEnum,
    StatusEnum,
)
from app.realtime.events import publish_family_changed, publish_invitations_changed

INVITATION_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
INVITATION_CODE_LENGTH = 8
INVITATION_EXPIRY_DAYS = 7

_NON_ALPHANUMERIC = re.compile(r"[^A-Z0-9]")


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _normalize_invitation_code(code: str) -> str:
    """Mirror the client normalization: uppercase, no spaces or separators."""
    return _NON_ALPHANUMERIC.sub("", code.upper())


def _generate_invitation_code(db: Session) -> str:
    for _ in range(10):
        code = "".join(
            secrets.choice(INVITATION_CODE_ALPHABET) for _ in range(INVITATION_CODE_LENGTH)
        )
        exists = db.query(Invitation).filter(Invitation.codigo == code).first()
        if not exists:
            return code
    raise HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail="Could not generate invitation code",
    )


def _ensure_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _active_membership(db: Session, user_id):
    return (
        db.query(Membership)
        .filter(
            Membership.user_id == user_id,
            Membership.estado == StatusEnum.activo,
        )
        .first()
    )


def _active_member_count(db: Session, family_id) -> int:
    return (
        db.query(Membership)
        .filter(
            Membership.family_id == family_id,
            Membership.estado == StatusEnum.activo,
        )
        .count()
    )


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


def create_invitation(db: Session, user_id, request):
    membership = _active_membership(db, user_id)
    if not membership or membership.role != RoleEnum.admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only admins can create invitations",
        )

    family = (
        db.query(Family)
        .filter(Family.id == membership.family_id)
        .with_for_update()
        .first()
    )
    if not family or family.estado != FamilyStatusEnum.activo:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Family not found",
        )

    member_count = _active_member_count(db, membership.family_id)
    if member_count >= FAMILY_MEMBER_LIMIT:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Family has reached maximum member limit",
        )

    admin_count = _active_admin_count(db, membership.family_id)
    if admin_count > FAMILY_ADMIN_LIMIT or (
        request.rol_familiar in PARENT_ROLES and admin_count >= FAMILY_ADMIN_LIMIT
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Family has reached maximum admin limit",
        )

    codigo = _generate_invitation_code(db)
    expira_en = _utcnow() + timedelta(days=INVITATION_EXPIRY_DAYS)

    family_id = membership.family_id
    invitation = Invitation(
        family_id=family_id,
        codigo=codigo,
        token=None,
        generado_por=user_id,
        expira_en=expira_en,
        usado=False,
        rol_familiar=request.rol_familiar,
        parentesco=None,
    )
    db.add(invitation)
    db.commit()
    db.refresh(invitation)
    publish_invitations_changed(family_id)

    from app.schemas.invitation import InvitationResponse

    return InvitationResponse(
        invitation_id=str(invitation.id),
        codigo=codigo,
        rol_familiar=invitation.rol_familiar,
        expira_en=_ensure_utc(invitation.expira_en),
        usado=False,
    )


def get_invitation(db: Session, user_id, invitation_id):
    membership = _active_membership(db, user_id)
    if not membership or membership.role != RoleEnum.admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only admins can view invitations",
        )

    invitation = (
        db.query(Invitation)
        .filter(
            Invitation.id == invitation_id,
            Invitation.family_id == membership.family_id,
        )
        .first()
    )
    if not invitation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invitation not found",
        )

    from app.schemas.invitation import InvitationResponse

    return InvitationResponse(
        invitation_id=str(invitation.id),
        codigo=invitation.codigo,
        rol_familiar=invitation.rol_familiar,
        expira_en=_ensure_utc(invitation.expira_en),
        usado=invitation.usado,
    )


def list_invitations(db: Session, user_id):
    membership = _active_membership(db, user_id)
    if not membership or membership.role != RoleEnum.admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only admins can view invitations",
        )

    from app.schemas.invitation import InvitationResponse

    invitations = (
        db.query(Invitation)
        .filter(
            Invitation.family_id == membership.family_id,
            Invitation.usado.is_(False),
            Invitation.revocada_en.is_(None),
            Invitation.expira_en > _utcnow(),
        )
        .order_by(Invitation.fecha_creacion.desc())
        .all()
    )

    return [
        InvitationResponse(
            invitation_id=str(invitation.id),
            codigo=invitation.codigo,
            rol_familiar=invitation.rol_familiar,
            expira_en=_ensure_utc(invitation.expira_en),
            usado=invitation.usado,
        )
        for invitation in invitations
    ]


def revoke_invitation(db: Session, user_id, invitation_id):
    membership = _active_membership(db, user_id)
    if not membership or membership.role != RoleEnum.admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only admins can revoke invitations",
        )

    invitation = (
        db.query(Invitation)
        .filter(
            Invitation.id == invitation_id,
            Invitation.family_id == membership.family_id,
        )
        .with_for_update()
        .first()
    )
    if not invitation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invitation not found",
        )

    if invitation.revocada_en is not None:
        return None

    if invitation.usado or _ensure_utc(invitation.expira_en) <= _utcnow():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Invitation cannot be cancelled",
        )

    family_id = membership.family_id
    invitation.revocada_en = _utcnow()
    db.commit()
    publish_invitations_changed(family_id)
    return None


def join_invitation(db: Session, user_id, request):
    if _active_membership(db, user_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User already belongs to a family",
        )

    normalized_code = _normalize_invitation_code(request.codigo or "")
    invitation = None
    if normalized_code:
        invitation = (
            db.query(Invitation)
            .filter(Invitation.codigo == normalized_code)
            .with_for_update()
            .first()
        )
    if not invitation and request.token:
        token = request.token.strip()
        invitation = (
            db.query(Invitation).filter(Invitation.token == token).with_for_update().first()
        )
    if not invitation:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid invitation code",
        )

    if invitation.usado:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invitation code already used",
        )

    if invitation.revocada_en is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invitation code revoked",
        )

    if _ensure_utc(invitation.expira_en) < _utcnow():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invitation code expired",
        )

    family = db.query(Family).filter(Family.id == invitation.family_id).with_for_update().first()
    if not family or family.estado != FamilyStatusEnum.activo:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invitation family not found",
        )

    member_count = _active_member_count(db, invitation.family_id)
    if member_count >= FAMILY_MEMBER_LIMIT:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Family has reached maximum member limit",
        )

    rol_familiar = invitation.rol_familiar
    membership_role = RoleEnum.admin if rol_familiar in PARENT_ROLES else RoleEnum.member
    admin_count = _active_admin_count(db, invitation.family_id)
    if admin_count > FAMILY_ADMIN_LIMIT or (
        membership_role == RoleEnum.admin and admin_count >= FAMILY_ADMIN_LIMIT
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Family has reached maximum admin limit",
        )

    family_id = invitation.family_id
    try:
        membership = Membership(
            user_id=user_id,
            family_id=family_id,
            role=membership_role,
            rol_familiar=rol_familiar,
            parentesco=invitation.parentesco,
            estado=StatusEnum.activo,
        )
        db.add(membership)
        invitation.usado = True
        invitation.fecha_uso = _utcnow()
        db.commit()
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
            detail="Invitation could not be completed due to a conflict",
        ) from None
    except Exception:
        db.rollback()
        raise

    publish_family_changed(family_id)
    publish_invitations_changed(family_id)

    token_data = {
        "user_id": str(user_id),
        "family_id": str(family_id),
        "role": membership_role.value,
    }
    access_token = create_access_token(token_data)
    refresh_token = create_refresh_token(token_data)

    from app.schemas.invitation import JoinInvitationResponse, TokensResponse

    return JoinInvitationResponse(
        family_id=str(family_id),
        role=membership_role.value,
        rol_familiar=rol_familiar,
        estado="activo",
        tokens=TokensResponse(access_token=access_token, refresh_token=refresh_token),
    )
