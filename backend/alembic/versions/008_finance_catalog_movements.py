"""finance catalog, movements, closes and notifications

Revision ID: 008
Revises: 007
Create Date: 2026-11-30 12:00:00.000000

"""

import re
import unicodedata
import uuid
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "008"
down_revision: Union[str, None] = "007"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _normalize(value: str) -> str:
    decomposed = unicodedata.normalize("NFKD", value)
    without_marks = "".join(char for char in decomposed if not unicodedata.combining(char))
    return re.sub(r"\s+", " ", without_marks).strip().lower()


# Mirrors app/services/category_seed.py. Kept inline so the migration stays immutable.
SEED = [
    ("food", "expense", "Alimentación", "utensils", "primary", 0),
    ("home", "expense", "Hogar", "home", "secondary", 1),
    ("transport", "expense", "Transporte", "car", "tertiary", 2),
    ("health", "expense", "Salud", "heart-pulse", "error", 3),
    ("education", "expense", "Educación", "book-open", "primary", 4),
    ("leisure", "expense", "Ocio", "gamepad-2", "secondary", 5),
    ("services", "expense", "Servicios", "zap", "tertiary", 6),
    ("shopping", "expense", "Compras", "shopping-bag", "primary", 7),
    ("subscriptions", "expense", "Suscripciones", "repeat", "secondary", 8),
    ("pets", "expense", "Mascotas", "paw-print", "tertiary", 9),
    ("other_expense", "expense", "Otros", "more-horizontal", "secondary", 10),
    ("salary", "income", "Salario", "briefcase", "success", 0),
    ("freelance", "income", "Freelance/Extra", "sparkles", "success", 1),
    ("sales", "income", "Ventas", "tag", "success", 2),
    ("refunds", "income", "Reembolsos", "rotate-ccw", "success", 3),
    ("gifts", "income", "Regalos", "gift", "success", 4),
    ("other_income", "income", "Otros", "more-horizontal", "success", 5),
]


def upgrade() -> None:
    bind = op.get_bind()

    # Created explicitly with checkfirst, so the CREATE TABLE statements must not
    # try to emit CREATE TYPE again.
    category_type = postgresql.ENUM(
        "expense", "income", name="categorytypeenum", create_type=False
    )
    movement_type = postgresql.ENUM(
        "expense", "income", name="movementtypeenum", create_type=False
    )
    close_origin = postgresql.ENUM("manual", name="monthlycloseoriginenum", create_type=False)
    notification_type = postgresql.ENUM(
        "month_close", name="notificationtypeenum", create_type=False
    )
    push_platform = postgresql.ENUM(
        "web", "ios", "android", name="pushplatformenum", create_type=False
    )
    for enum in (category_type, movement_type, close_origin, notification_type, push_platform):
        enum.create(bind, checkfirst=True)

    op.create_table(
        "categories",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "family_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("families.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("tipo", category_type, nullable=False),
        sa.Column("nombre", sa.String(60), nullable=False),
        sa.Column("nombre_normalizado", sa.String(60), nullable=False),
        sa.Column("icono", sa.String(40), nullable=False),
        sa.Column("color_rol", sa.String(30), nullable=False, server_default="primary"),
        sa.Column("orden", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("seed_key", sa.String(40), nullable=True),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index(
        "uq_categories_family_seed_key",
        "categories",
        ["family_id", "seed_key"],
        unique=True,
        postgresql_where=sa.text("seed_key IS NOT NULL"),
    )
    op.create_index(
        "uq_categories_family_tipo_nombre",
        "categories",
        ["family_id", "tipo", "nombre_normalizado"],
        unique=True,
    )
    op.create_index(
        "ix_categories_family_tipo_archived", "categories", ["family_id", "tipo", "archived_at"]
    )

    op.create_table(
        "products",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "family_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("families.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "category_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("categories.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("nombre", sa.String(80), nullable=False),
        sa.Column("nombre_normalizado", sa.String(80), nullable=False),
        sa.Column(
            "created_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index(
        "uq_products_category_nombre", "products", ["category_id", "nombre_normalizado"], unique=True
    )
    op.create_index("ix_products_family_category", "products", ["family_id", "category_id"])
    op.create_index("ix_products_family_nombre", "products", ["family_id", "nombre_normalizado"])

    op.create_table(
        "movements",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "family_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("families.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "author_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id"),
            nullable=False,
        ),
        sa.Column("tipo", movement_type, nullable=False),
        sa.Column("monto", sa.Numeric(12, 2), nullable=False),
        sa.Column(
            "category_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("categories.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "product_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("products.id", ondelete="RESTRICT"),
            nullable=True,
        ),
        sa.Column("fecha", sa.Date(), nullable=False),
        sa.Column("nota", sa.String(280), nullable=True),
        sa.Column("client_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("monto > 0", name="ck_movements_monto_positive"),
        sa.CheckConstraint(
            "product_id IS NULL OR tipo = 'expense'", name="ck_movements_product_expense_only"
        ),
    )
    op.create_index(
        "uq_movements_family_client_id",
        "movements",
        ["family_id", "client_id"],
        unique=True,
        postgresql_where=sa.text("client_id IS NOT NULL"),
    )
    op.create_index("ix_movements_family_fecha", "movements", ["family_id", "fecha"])
    op.create_index("ix_movements_family_category_fecha", "movements", ["family_id", "category_id", "fecha"])
    op.create_index("ix_movements_family_author_fecha", "movements", ["family_id", "author_user_id", "fecha"])
    op.create_index("ix_movements_family_product_fecha", "movements", ["family_id", "product_id", "fecha"])

    op.create_table(
        "monthly_closes",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "family_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("families.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("period", sa.String(7), nullable=False),
        sa.Column(
            "closed_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False
        ),
        sa.Column("closed_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("origin", close_origin, nullable=False, server_default="manual"),
    )
    op.create_index(
        "uq_monthly_closes_family_period", "monthly_closes", ["family_id", "period"], unique=True
    )

    op.create_table(
        "notifications",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "family_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("families.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("type", notification_type, nullable=False),
        sa.Column("period", sa.String(7), nullable=True),
        sa.Column("payload", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("pushed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index(
        "uq_notifications_family_user_type_period",
        "notifications",
        ["family_id", "user_id", "type", "period"],
        unique=True,
    )
    op.create_index(
        "ix_notifications_user_read_created", "notifications", ["user_id", "read_at", "created_at"]
    )

    op.create_table(
        "push_tokens",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("token", sa.String(255), nullable=False, unique=True),
        sa.Column("platform", push_platform, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_push_tokens_user", "push_tokens", ["user_id"])

    families = bind.execute(sa.text("SELECT id FROM families WHERE estado = 'activo'")).fetchall()
    for (family_id,) in families:
        for seed_key, tipo, nombre, icono, color_rol, orden in SEED:
            exists = bind.execute(
                sa.text(
                    "SELECT 1 FROM categories WHERE family_id = :family_id AND seed_key = :seed_key"
                ),
                {"family_id": family_id, "seed_key": seed_key},
            ).first()
            if exists:
                continue
            bind.execute(
                sa.text(
                    "INSERT INTO categories "
                    "(id, family_id, tipo, nombre, nombre_normalizado, icono, color_rol, orden, seed_key) "
                    "VALUES (:id, :family_id, :tipo, :nombre, :nombre_normalizado, :icono, :color_rol, :orden, :seed_key)"
                ),
                {
                    "id": str(uuid.uuid4()),
                    "family_id": family_id,
                    "tipo": tipo,
                    "nombre": nombre,
                    "nombre_normalizado": _normalize(nombre),
                    "icono": icono,
                    "color_rol": color_rol,
                    "orden": orden,
                    "seed_key": seed_key,
                },
            )


def downgrade() -> None:
    op.drop_table("push_tokens")
    op.drop_table("notifications")
    op.drop_table("monthly_closes")
    op.drop_table("movements")
    op.drop_table("products")
    op.drop_table("categories")
    for name in (
        "pushplatformenum",
        "notificationtypeenum",
        "monthlycloseoriginenum",
        "movementtypeenum",
        "categorytypeenum",
    ):
        op.execute(f"DROP TYPE IF EXISTS {name}")