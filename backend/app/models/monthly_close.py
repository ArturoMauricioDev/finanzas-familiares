import enum
import uuid

from sqlalchemy import Column, DateTime, Enum, ForeignKey, Index, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func

from app.db.base import Base


class MonthlyCloseOriginEnum(str, enum.Enum):
    manual = "manual"


class MonthlyClose(Base):
    __tablename__ = "monthly_closes"
    __table_args__ = (Index("uq_monthly_closes_family_period", "family_id", "period", unique=True),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    family_id = Column(
        UUID(as_uuid=True), ForeignKey("families.id", ondelete="CASCADE"), nullable=False
    )
    period = Column(String(7), nullable=False)
    closed_by = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    closed_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    origin = Column(
        Enum(MonthlyCloseOriginEnum), nullable=False, default=MonthlyCloseOriginEnum.manual
    )
