import enum
import uuid

from sqlalchemy import (
    CheckConstraint,
    Column,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Numeric,
    String,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func

from app.db.base import Base


class MovementTypeEnum(str, enum.Enum):
    expense = "expense"
    income = "income"


class Movement(Base):
    __tablename__ = "movements"
    __table_args__ = (
        CheckConstraint("monto > 0", name="ck_movements_monto_positive"),
        CheckConstraint(
            "product_id IS NULL OR tipo = 'expense'",
            name="ck_movements_product_expense_only",
        ),
        Index(
            "uq_movements_family_client_id",
            "family_id",
            "client_id",
            unique=True,
            postgresql_where=text("client_id IS NOT NULL"),
            sqlite_where=text("client_id IS NOT NULL"),
        ),
        Index("ix_movements_family_fecha", "family_id", "fecha"),
        Index("ix_movements_family_category_fecha", "family_id", "category_id", "fecha"),
        Index("ix_movements_family_author_fecha", "family_id", "author_user_id", "fecha"),
        Index("ix_movements_family_product_fecha", "family_id", "product_id", "fecha"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    family_id = Column(
        UUID(as_uuid=True), ForeignKey("families.id", ondelete="CASCADE"), nullable=False
    )
    author_user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    tipo = Column(Enum(MovementTypeEnum), nullable=False)
    monto = Column(Numeric(12, 2), nullable=False)
    category_id = Column(
        UUID(as_uuid=True), ForeignKey("categories.id", ondelete="RESTRICT"), nullable=False
    )
    product_id = Column(
        UUID(as_uuid=True), ForeignKey("products.id", ondelete="RESTRICT"), nullable=True
    )
    fecha = Column(Date, nullable=False)
    nota = Column(String(280), nullable=True)
    client_id = Column(UUID(as_uuid=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )
    deleted_at = Column(DateTime(timezone=True), nullable=True)
