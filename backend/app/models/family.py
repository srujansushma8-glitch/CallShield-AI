import uuid
from typing import Optional

from sqlalchemy import Boolean, ForeignKey, Index, Integer, String, Text, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class FamilyGroup(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "family_groups"

    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_by_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    require_callback_verification: Mapped[bool] = mapped_column(
        Boolean, default=True, nullable=False
    )
    safe_word_cooldown_seconds: Mapped[int] = mapped_column(Integer, default=300, nullable=False)

    members = relationship("FamilyMember", back_populates="family", cascade="all, delete-orphan")
    trusted_contacts = relationship(
        "TrustedContact", back_populates="family", cascade="all, delete-orphan"
    )
    safe_words = relationship(
        "SafeWordCredential", back_populates="family", cascade="all, delete-orphan"
    )
    challenge_questions = relationship(
        "ChallengeQuestion", back_populates="family", cascade="all, delete-orphan"
    )
    verification_attempts = relationship(
        "VerificationAttempt", back_populates="family", cascade="all, delete-orphan"
    )
    proof_verification_events = relationship(
        "ProofVerificationEvent", back_populates="family", cascade="all, delete-orphan"
    )
    action_approvals = relationship(
        "ActionApproval", back_populates="family", cascade="all, delete-orphan"
    )


class FamilyMember(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "family_members"

    family_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("family_groups.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    invited_email: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    display_name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    role: Mapped[str] = mapped_column(String(32), default="member", nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="active", nullable=False)
    invite_token_hash: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    rotation_counter: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )

    family = relationship("FamilyGroup", back_populates="members")
    user = relationship("User", back_populates="family_memberships")

    __table_args__ = (
        UniqueConstraint("family_id", "invited_email", name="uq_family_member_email"),
        Index("ix_family_members_family_status", "family_id", "status"),
    )


class TrustedContact(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "trusted_contacts"

    family_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("family_groups.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    created_by_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    relationship_label: Mapped[str] = mapped_column(String(80), nullable=False)
    phone_number: Mapped[str] = mapped_column(String(40), nullable=False)
    email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    verification_channel: Mapped[str] = mapped_column(
        String(120), default="Direct callback on saved number", nullable=False
    )
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    family = relationship("FamilyGroup", back_populates="trusted_contacts")
