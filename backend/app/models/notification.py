import enum
import uuid

from sqlalchemy import JSON, Column, DateTime, Enum, ForeignKey, Index, String
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.sql import func

from app.db.base import Base


class NotificationTypeEnum(str, enum.Enum):
    month_close = "month_close"


class PushPlatformEnum(str, enum.Enum):
    web = "web"
    ios = "ios"
    android = "android"


class Notification(Base):
    __tablename__ = "notifications"
    __table_args__ = (
        Index(
            "uq_notifications_family_user_type_period",
            "family_id",
            "user_id",
            "type",
            "period",
            unique=True,
        ),
        Index("ix_notifications_user_read_created", "user_id", "read_at", "created_at"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    family_id = Column(
        UUID(as_uuid=True), ForeignKey("families.id", ondelete="CASCADE"), nullable=False
    )
    user_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    type = Column(Enum(NotificationTypeEnum), nullable=False)
    period = Column(String(7), nullable=True)
    payload = Column(JSON().with_variant(JSONB, "postgresql"), nullable=False, default=dict)
    read_at = Column(DateTime(timezone=True), nullable=True)
    pushed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class PushToken(Base):
    __tablename__ = "push_tokens"
    __table_args__ = (Index("ix_push_tokens_user", "user_id"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    token = Column(String(255), nullable=False, unique=True)
    platform = Column(Enum(PushPlatformEnum), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )