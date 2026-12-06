import uuid
from typing import Any, Dict, List, Optional

from sqlalchemy import JSON, Boolean, ForeignKey, Index, Integer, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class Scan(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "scans"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    family_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("family_groups.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    communication_type: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    input_text: Mapped[str] = mapped_column(Text, nullable=False)
    input_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    risk_score: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    risk_category: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    identity_verification_status: Mapped[str] = mapped_column(
        String(80), default="unverified_independent_callback_required", nullable=False
    )
    ai_second_opinion: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON, nullable=True)
    suggested_next_steps: Mapped[List[str]] = mapped_column(JSON, default=list, nullable=False)
    limitations: Mapped[List[str]] = mapped_column(JSON, default=list, nullable=False)
    saved: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    user = relationship("User", back_populates="scans")
    signals = relationship("DetectedSignal", back_populates="scan", cascade="all, delete-orphan")
    incidents = relationship("Incident", back_populates="scan")

    __table_args__ = (
        Index("ix_scans_user_created", "user_id", "created_at"),
        Index("ix_scans_user_saved_created", "user_id", "saved", "created_at"),
        Index("ix_scans_family_saved_created", "family_id", "saved", "created_at"),
    )


class DetectedSignal(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "detected_signals"

    scan_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("scans.id", ondelete="CASCADE"), nullable=False, index=True
    )
    signal_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    evidence: Mapped[str] = mapped_column(Text, nullable=False)
    severity: Mapped[str] = mapped_column(String(24), nullable=False)
    raw_points: Mapped[int] = mapped_column(Integer, nullable=False)
    assigned_points: Mapped[int] = mapped_column(Integer, nullable=False)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)

    scan = relationship("Scan", back_populates="signals")


class Incident(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "incidents"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    family_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("family_groups.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    scan_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("scans.id", ondelete="SET NULL"), nullable=True
    )
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    channel: Mapped[str] = mapped_column(String(40), nullable=False)
    claimed_identity: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    severity: Mapped[str] = mapped_column(String(24), default="high", nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(32), default="open", nullable=False, index=True)
    callback_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    user = relationship("User", back_populates="incidents")
    scan = relationship("Scan", back_populates="incidents")

    __table_args__ = (
        Index("ix_incidents_user_created", "user_id", "created_at"),
        Index("ix_incidents_family_created", "family_id", "created_at"),
    )
