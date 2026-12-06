"""add query performance indexes

Revision ID: 7c4e9b2a1d10
Revises: 3bd903b00408
Create Date: 2026-12-04 16:30:00.000000

"""

from typing import Sequence, Union

from alembic import op

revision: str = "7c4e9b2a1d10"
down_revision: Union[str, Sequence[str], None] = "3bd903b00408"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_index(
        "ix_scans_user_saved_created", "scans", ["user_id", "saved", "created_at"], unique=False
    )
    op.create_index(
        "ix_scans_family_saved_created", "scans", ["family_id", "saved", "created_at"], unique=False
    )
    op.create_index(
        "ix_incidents_user_created", "incidents", ["user_id", "created_at"], unique=False
    )
    op.create_index(
        "ix_incidents_family_created", "incidents", ["family_id", "created_at"], unique=False
    )
    op.create_index(
        "ix_drill_attempts_family_scenario",
        "drill_attempts",
        ["family_id", "scenario_id"],
        unique=False,
    )
    op.create_index(
        "ix_voice_analyses_user_created", "voice_analyses", ["user_id", "created_at"], unique=False
    )


def downgrade() -> None:
    op.drop_index("ix_voice_analyses_user_created", table_name="voice_analyses")
    op.drop_index("ix_drill_attempts_family_scenario", table_name="drill_attempts")
    op.drop_index("ix_incidents_family_created", table_name="incidents")
    op.drop_index("ix_incidents_user_created", table_name="incidents")
    op.drop_index("ix_scans_family_saved_created", table_name="scans")
    op.drop_index("ix_scans_user_saved_created", table_name="scans")
