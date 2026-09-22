"""SQLAlchemy ORM models for Phase 6 persistence.

One EvaluationRun represents one complete comparison/evaluation session. Its
children are stored relationally rather than as one opaque JSON blob:

    EvaluationRun 1--N PolicyChangeRecord
    EvaluationRun 1--N TestCaseRecord
    TestCaseRecord 1--1 ExecutionRecord
    TestCaseRecord 1--1 RegressionResultRecord

TestCaseRecord intentionally does not duplicate the observed decisions or
classification already owned by ExecutionRecord/RegressionResultRecord, and
RegressionResultRecord does not duplicate the expected decisions already
owned by TestCaseRecord — each fact is stored once and joined on read.

`expected_affected_behaviors` is the one naturally list-shaped field, so it
is stored as JSON/JSONB rather than a child table.
"""

import uuid
from datetime import datetime

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

# JSONB on PostgreSQL for indexability; plain JSON on SQLite (used by tests),
# since SQLite has no JSONB type.
JSONType = JSONB().with_variant(JSON(), "sqlite")


class EvaluationRun(Base):
    __tablename__ = "evaluation_runs"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    old_policy: Mapped[str] = mapped_column(Text, nullable=False)
    new_policy: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="completed")

    # Denormalized aggregate metrics, copied from RegressionSummary at write
    # time so the lightweight history list never has to join/aggregate.
    total_tests: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    passed_tests: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    failed_tests: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    expected_changes: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    stable_behaviors: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    unexpected_regressions: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    pre_existing_failures: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    unresolved: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    regression_rate: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    policy_changes: Mapped[list["PolicyChangeRecord"]] = relationship(
        back_populates="run",
        cascade="all, delete-orphan",
        order_by="PolicyChangeRecord.position",
    )
    test_cases: Mapped[list["TestCaseRecord"]] = relationship(
        back_populates="run",
        cascade="all, delete-orphan",
        order_by="TestCaseRecord.position",
    )


class PolicyChangeRecord(Base):
    __tablename__ = "policy_change_records"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    run_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("evaluation_runs.id", ondelete="CASCADE"), nullable=False
    )
    position: Mapped[int] = mapped_column(Integer, nullable=False)

    rule_name: Mapped[str] = mapped_column(String(255), nullable=False)
    change_type: Mapped[str] = mapped_column(String(32), nullable=False)
    old_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    new_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    impact: Mapped[str] = mapped_column(String(16), nullable=False)
    expected_affected_behaviors: Mapped[list[str]] = mapped_column(JSONType, nullable=False, default=list)

    run: Mapped["EvaluationRun"] = relationship(back_populates="policy_changes")


class TestCaseRecord(Base):
    __tablename__ = "test_case_records"
    __table_args__ = (
        UniqueConstraint("run_id", "test_case_id", name="uq_test_case_records_run_id_test_case_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    run_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("evaluation_runs.id", ondelete="CASCADE"), nullable=False
    )
    position: Mapped[int] = mapped_column(Integer, nullable=False)

    # Logical ID from the API payload (e.g. "affected-1"), unique per run but
    # not globally — `id` above is the surrogate primary key.
    test_case_id: Mapped[str] = mapped_column(String(255), nullable=False)
    test_type: Mapped[str] = mapped_column(String(16), nullable=False)
    title: Mapped[str] = mapped_column(String(500), nullable=False)
    scenario: Mapped[str] = mapped_column(Text, nullable=False)
    source_rule: Mapped[str] = mapped_column(String(255), nullable=False)
    expected_old_behavior: Mapped[str] = mapped_column(Text, nullable=False)
    expected_new_behavior: Mapped[str] = mapped_column(Text, nullable=False)
    expected_old_decision: Mapped[str] = mapped_column(String(16), nullable=False)
    expected_new_decision: Mapped[str] = mapped_column(String(16), nullable=False)
    rationale: Mapped[str] = mapped_column(Text, nullable=False)

    run: Mapped["EvaluationRun"] = relationship(back_populates="test_cases")
    execution: Mapped["ExecutionRecord | None"] = relationship(
        back_populates="test_case", cascade="all, delete-orphan", uselist=False
    )
    regression_result: Mapped["RegressionResultRecord | None"] = relationship(
        back_populates="test_case", cascade="all, delete-orphan", uselist=False
    )


class ExecutionRecord(Base):
    __tablename__ = "execution_records"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    test_case_record_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("test_case_records.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )

    old_decision: Mapped[str] = mapped_column(String(16), nullable=False)
    old_explanation: Mapped[str] = mapped_column(Text, nullable=False)
    old_policy_evidence: Mapped[str] = mapped_column(Text, nullable=False)
    new_decision: Mapped[str] = mapped_column(String(16), nullable=False)
    new_explanation: Mapped[str] = mapped_column(Text, nullable=False)
    new_policy_evidence: Mapped[str] = mapped_column(Text, nullable=False)

    test_case: Mapped["TestCaseRecord"] = relationship(back_populates="execution")


class RegressionResultRecord(Base):
    __tablename__ = "regression_result_records"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    test_case_record_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("test_case_records.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )

    classification: Mapped[str] = mapped_column(String(32), nullable=False)
    passed: Mapped[bool] = mapped_column(Boolean, nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    observed_old_decision: Mapped[str] = mapped_column(String(16), nullable=False)
    observed_new_decision: Mapped[str] = mapped_column(String(16), nullable=False)

    test_case: Mapped["TestCaseRecord"] = relationship(back_populates="regression_result")
