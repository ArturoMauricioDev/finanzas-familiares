"""archive legacy Otros categories

Revision ID: 012
Revises: 011
Create Date: 2026-12-18 12:00:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "012"
down_revision: Union[str, None] = "011"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

LEGACY_OTHER_SEED_KEYS = ("other_expense", "other_income")


def upgrade() -> None:
    """Archive legacy Otros rows without deleting them or their movements."""
    op.execute(
        sa.text(
            "UPDATE categories "
            "SET archived_at = CURRENT_TIMESTAMP "
            "WHERE seed_key IN ('other_expense', 'other_income') "
            "AND archived_at IS NULL"
        )
    )


def downgrade() -> None:
    op.execute(
        sa.text(
            "UPDATE categories "
            "SET archived_at = NULL "
            "WHERE seed_key IN ('other_expense', 'other_income')"
        )
    )
