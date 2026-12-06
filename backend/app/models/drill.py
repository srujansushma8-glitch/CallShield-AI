import uuid
from typing import Any, Dict, List, Optional

from sqlalchemy import JSON, Boolean, ForeignKey, Index, Integer, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class DrillScenario(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "drill_scenarios"

    slug: Mapped[str] = mapped_column(String(100), unique=True, nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    difficulty: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(80), nullable=False)
    introduction: Mapped[str] = mapped_column(Text, nullable=False)
    simulated_conversation: Mapped[List[Dict[str, str]]] = mapped_column(JSON, nullable=False)
    options: Mapped[List[Dict[str, Any]]] = mapped_column(JSON, nullable=False)
    correct_option_id: Mapped[str] = mapped_column(String(64), nullable=False)
    correct_procedure: Mapped[str] = mapped_column(Text, nullable=False)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    max_points: Mapped[int] = mapped_column(Integer, default=100, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    attempts = relationship("DrillAttempt", back_populates="scenario", cascade="all, delete-orphan")


class DrillAttempt(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "drill_attempts"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    family_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("family_groups.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    scenario_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("drill_scenarios.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    selected_option_id: Mapped[str] = mapped_column(String(64), nullable=False)
    is_correct: Mapped[bool] = mapped_column(Boolean, nullable=False)
    points_earned: Mapped[int] = mapped_column(Integer, nullable=False)
    feedback: Mapped[str] = mapped_column(Text, nullable=False)

    user = relationship("User", back_populates="drill_attempts")
    scenario = relationship("DrillScenario", back_populates="attempts")

    __table_args__ = (
        Index("ix_drill_attempts_user_scenario", "user_id", "scenario_id"),
        Index("ix_drill_attempts_family_scenario", "family_id", "scenario_id"),
    )
