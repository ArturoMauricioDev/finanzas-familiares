import enum
import uuid

from sqlalchemy import Column, DateTime, Enum, ForeignKey, Index, Integer, String, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func

from app.db.base import Base


class CategoryTypeEnum(str, enum.Enum):
    expense = "expense"
    income = "income"


class Category(Base):
    __tablename__ = "categories"
    __table_args__ = (
        Index(
            "uq_categories_family_seed_key",
            "family_id",
            "seed_key",
            unique=True,
            postgresql_where=text("seed_key IS NOT NULL"),
            sqlite_where=text("seed_key IS NOT NULL"),
        ),
        Index(
            "uq_categories_family_tipo_nombre",
            "family_id",
            "tipo",
            "nombre_normalizado",
            unique=True,
        ),
        Index("ix_categories_family_tipo_archived", "family_id", "tipo", "archived_at"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    family_id = Column(
        UUID(as_uuid=True), ForeignKey("families.id", ondelete="CASCADE"), nullable=False
    )
    tipo = Column(Enum(CategoryTypeEnum), nullable=False)
    nombre = Column(String(60), nullable=False)
    nombre_normalizado = Column(String(60), nullable=False)
    icono = Column(String(40), nullable=False)
    color_rol = Column(String(30), nullable=False, default="primary")
    orden = Column(Integer, nullable=False, default=0)
    seed_key = Column(String(40), nullable=True)
    archived_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class Product(Base):
    __tablename__ = "products"
    __table_args__ = (
        Index("uq_products_category_nombre", "category_id", "nombre_normalizado", unique=True),
        Index("ix_products_family_category", "family_id", "category_id"),
        Index("ix_products_family_nombre", "family_id", "nombre_normalizado"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    family_id = Column(
        UUID(as_uuid=True), ForeignKey("families.id", ondelete="CASCADE"), nullable=False
    )
    category_id = Column(
        UUID(as_uuid=True), ForeignKey("categories.id", ondelete="RESTRICT"), nullable=False
    )
    nombre = Column(String(80), nullable=False)
    nombre_normalizado = Column(String(80), nullable=False)
    created_by = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
