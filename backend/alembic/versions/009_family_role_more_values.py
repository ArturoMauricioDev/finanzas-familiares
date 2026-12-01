"""family role more values

Revision ID: 009
Revises: 008
Create Date: 2026-12-01 12:00:00.000000

"""

from typing import Sequence, Union

from alembic import op

revision: str = "009"
down_revision: Union[str, None] = "008"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # PostgreSQL 12+ allows ALTER TYPE ... ADD VALUE inside a transaction.
    op.execute("ALTER TYPE familyroleenum ADD VALUE IF NOT EXISTS 'tia'")
    op.execute("ALTER TYPE familyroleenum ADD VALUE IF NOT EXISTS 'abuela'")
    op.execute("ALTER TYPE familyroleenum ADD VALUE IF NOT EXISTS 'sobrino'")
    op.execute("ALTER TYPE familyroleenum ADD VALUE IF NOT EXISTS 'sobrina'")


def downgrade() -> None:
    # PostgreSQL does not support removing values from an enum type without
    # recreating it. Dropping values that may already be in use would fail or
    # corrupt data, so the added values are intentionally left in place.
    pass
