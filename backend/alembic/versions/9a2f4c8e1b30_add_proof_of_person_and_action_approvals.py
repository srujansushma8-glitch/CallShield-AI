"""add proof of person and action approvals

Revision ID: 9a2f4c8e1b30
Revises: 7c4e9b2a1d10
Create Date: 2026-12-06 19:22:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

revision: str = "9a2f4c8e1b30"
down_revision: Union[str, Sequence[str], None] = "7c4e9b2a1d10"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "family_members",
        sa.Column("rotation_counter", sa.Integer(), server_default="0", nullable=False),
    )

    op.create_table(
        "proof_verification_events",
        sa.Column("family_id", sa.Uuid(), nullable=False),
        sa.Column("verifier_member_id", sa.Uuid(), nullable=True),
        sa.Column("target_member_id", sa.Uuid(), nullable=True),
        sa.Column("verifier_display_name", sa.String(length=120), nullable=False),
        sa.Column("target_display_name", sa.String(length=120), nullable=True),
        sa.Column("verified", sa.Boolean(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("(CURRENT_TIMESTAMP)"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("(CURRENT_TIMESTAMP)"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["family_id"], ["family_groups.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["target_member_id"], ["family_members.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["verifier_member_id"], ["family_members.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_proof_verification_events_family_created",
        "proof_verification_events",
        ["family_id", "created_at"],
        unique=False,
    )
    op.create_index(
        op.f("ix_proof_verification_events_family_id"),
        "proof_verification_events",
        ["family_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_proof_verification_events_target_member_id"),
        "proof_verification_events",
        ["target_member_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_proof_verification_events_verified"),
        "proof_verification_events",
        ["verified"],
        unique=False,
    )
    op.create_index(
        op.f("ix_proof_verification_events_verifier_member_id"),
        "proof_verification_events",
        ["verifier_member_id"],
        unique=False,
    )

    op.create_table(
        "action_approvals",
        sa.Column("family_id", sa.Uuid(), nullable=False),
        sa.Column("requester_id", sa.Uuid(), nullable=False),
        sa.Column("approver_id", sa.Uuid(), nullable=True),
        sa.Column("action_type", sa.String(length=40), nullable=False),
        sa.Column("amount", sa.Numeric(precision=12, scale=2), nullable=True),
        sa.Column("note", sa.String(length=280), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("cooling_off_until", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("(CURRENT_TIMESTAMP)"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("(CURRENT_TIMESTAMP)"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["approver_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["family_id"], ["family_groups.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["requester_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_action_approvals_approver_id"),
        "action_approvals",
        ["approver_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_action_approvals_family_id"),
        "action_approvals",
        ["family_id"],
        unique=False,
    )
    op.create_index(
        "ix_action_approvals_family_status_created",
        "action_approvals",
        ["family_id", "status", "created_at"],
        unique=False,
    )
    op.create_index(
        op.f("ix_action_approvals_requester_id"),
        "action_approvals",
        ["requester_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_action_approvals_status"),
        "action_approvals",
        ["status"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_action_approvals_status"), table_name="action_approvals")
    op.drop_index(op.f("ix_action_approvals_requester_id"), table_name="action_approvals")
    op.drop_index("ix_action_approvals_family_status_created", table_name="action_approvals")
    op.drop_index(op.f("ix_action_approvals_family_id"), table_name="action_approvals")
    op.drop_index(op.f("ix_action_approvals_approver_id"), table_name="action_approvals")
    op.drop_table("action_approvals")

    op.drop_index(
        op.f("ix_proof_verification_events_verifier_member_id"),
        table_name="proof_verification_events",
    )
    op.drop_index(
        op.f("ix_proof_verification_events_verified"),
        table_name="proof_verification_events",
    )
    op.drop_index(
        op.f("ix_proof_verification_events_target_member_id"),
        table_name="proof_verification_events",
    )
    op.drop_index(
        op.f("ix_proof_verification_events_family_id"),
        table_name="proof_verification_events",
    )
    op.drop_index(
        "ix_proof_verification_events_family_created",
        table_name="proof_verification_events",
    )
    op.drop_table("proof_verification_events")

    op.drop_column("family_members", "rotation_counter")
