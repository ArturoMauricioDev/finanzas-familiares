import uuid

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.security import verify_token
from app.db.session import SessionLocal
from app.models.membership import Membership, StatusEnum
from app.models.user import User, UserStatusEnum

security = HTTPBearer(auto_error=False)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_session_factory():
    """Devuelve la fábrica de sesiones para usos puntuales fuera de Depends(get_db).

    Se inyecta como dependencia para que los tests puedan sustituirla por la
    sesión SQLite de pruebas sin mantener una sesión abierta durante toda la
    vida de un WebSocket.
    """
    return SessionLocal


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
    db: Session = Depends(get_db),
):
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing authentication token",
        )
    token = credentials.credentials
    payload = verify_token(token)
    if payload is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        )
    if payload.get("type") != "access":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token type",
        )

    user_id = payload.get("user_id")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token payload",
        )

    try:
        payload["user_id"] = uuid.UUID(str(user_id))
    except (ValueError, TypeError, AttributeError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token payload",
        ) from None

    family_id = payload.get("family_id")
    if family_id:
        try:
            payload["family_id"] = uuid.UUID(str(family_id))
        except (ValueError, TypeError, AttributeError):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token payload",
            ) from None

    user = db.query(User).filter(User.id == payload["user_id"]).first()
    if not user or user.estado != UserStatusEnum.activo:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User no longer exists",
        )

    return payload


def require_active_membership(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict:
    membership = (
        db.query(Membership)
        .filter(
            Membership.user_id == current_user["user_id"],
            Membership.estado == StatusEnum.activo,
        )
        .first()
    )
    if membership is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User does not belong to a family",
        )
    return {
        "user_id": current_user["user_id"],
        "family_id": membership.family_id,
        "role": membership.role,
        "membership": membership,
    }
