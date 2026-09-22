import uuid

from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, selectinload

from app.db import models as db_models
from app.models.decision import Decision
from app.models.execution import PolicyExecutionResult, TestExecutionResult
from app.models.policy import ChangeType, ImpactLevel, PolicyChange
from app.models.regression import (
    ClassifyRegressionsResponse,
    RegressionClassification,
    RegressionResult,
    RegressionSummary,
)
from app.models.run import RunCreateRequest, RunDetail, RunSummary
from app.models.test_case import TestCase, TestCaseType


class RunPersistenceError(RuntimeError):
    """A run failed to persist because of a database error. Registered as a
    FastAPI exception handler (see app.main) so it surfaces as a 500 instead
    of being silently swallowed.
    """


class RunService:
    """Reads and writes EvaluationRun aggregates. Deliberately not a generic
    repository — each method matches one persistence endpoint 1:1, which
    keeps the transaction boundary obvious.
    """

    def __init__(self, db: Session) -> None:
        self.db = db

    def create_run(self, payload: RunCreateRequest) -> db_models.EvaluationRun:
        """Builds the full ORM object graph for one run and writes it in a
        single transaction: either every row (run, policy changes, test
        cases, executions, regression results) is committed, or none are.
        """
        summary = payload.regression.summary

        run = db_models.EvaluationRun(
            name=payload.name,
            old_policy=payload.old_policy,
            new_policy=payload.new_policy,
            status="completed",
            total_tests=summary.total_tests,
            passed_tests=summary.passed_tests,
            failed_tests=summary.failed_tests,
            expected_changes=summary.expected_changes,
            stable_behaviors=summary.stable_behaviors,
            unexpected_regressions=summary.unexpected_regressions,
            pre_existing_failures=summary.pre_existing_failures,
            unresolved=summary.unresolved,
            regression_rate=summary.regression_rate,
        )

        run.policy_changes = [
            db_models.PolicyChangeRecord(
                position=position,
                rule_name=change.rule_name,
                change_type=change.change_type.value,
                old_text=change.old_text,
                new_text=change.new_text,
                impact=change.impact.value,
                expected_affected_behaviors=list(change.expected_affected_behaviors),
            )
            for position, change in enumerate(payload.policy_changes)
        ]

        executions_by_id = {execution.test_case_id: execution for execution in payload.executions}
        results_by_id = {result.test_case_id: result for result in payload.regression.results}

        run.test_cases = [
            self._build_test_case_record(
                position, test_case, executions_by_id[test_case.id], results_by_id[test_case.id]
            )
            for position, test_case in enumerate(payload.test_cases)
        ]

        try:
            self.db.add(run)
            self.db.commit()
        except SQLAlchemyError as exc:
            self.db.rollback()
            raise RunPersistenceError(f"Failed to persist run: {exc}") from exc

        self.db.refresh(run)
        return run

    def _build_test_case_record(
        self,
        position: int,
        test_case: TestCase,
        execution: TestExecutionResult,
        result: RegressionResult,
    ) -> db_models.TestCaseRecord:
        return db_models.TestCaseRecord(
            position=position,
            test_case_id=test_case.id,
            test_type=test_case.test_type.value,
            title=test_case.title,
            scenario=test_case.scenario,
            source_rule=test_case.source_rule,
            expected_old_behavior=test_case.expected_old_behavior,
            expected_new_behavior=test_case.expected_new_behavior,
            expected_old_decision=test_case.expected_old_decision.value,
            expected_new_decision=test_case.expected_new_decision.value,
            rationale=test_case.rationale,
            execution=db_models.ExecutionRecord(
                old_decision=execution.old_policy_result.decision.value,
                old_explanation=execution.old_policy_result.explanation,
                old_policy_evidence=execution.old_policy_result.policy_evidence,
                new_decision=execution.new_policy_result.decision.value,
                new_explanation=execution.new_policy_result.explanation,
                new_policy_evidence=execution.new_policy_result.policy_evidence,
            ),
            regression_result=db_models.RegressionResultRecord(
                classification=result.classification.value,
                passed=result.passed,
                reason=result.reason,
                observed_old_decision=result.observed_old_decision.value,
                observed_new_decision=result.observed_new_decision.value,
            ),
        )

    def list_runs(self) -> list[db_models.EvaluationRun]:
        stmt = select(db_models.EvaluationRun).order_by(db_models.EvaluationRun.created_at.desc())
        return list(self.db.execute(stmt).scalars().all())

    def get_run(self, run_id: uuid.UUID) -> db_models.EvaluationRun | None:
        stmt = (
            select(db_models.EvaluationRun)
            .options(
                selectinload(db_models.EvaluationRun.policy_changes),
                selectinload(db_models.EvaluationRun.test_cases).selectinload(
                    db_models.TestCaseRecord.execution
                ),
                selectinload(db_models.EvaluationRun.test_cases).selectinload(
                    db_models.TestCaseRecord.regression_result
                ),
            )
            .where(db_models.EvaluationRun.id == run_id)
        )
        return self.db.execute(stmt).unique().scalar_one_or_none()

    def delete_run(self, run_id: uuid.UUID) -> bool:
        run = self.db.get(db_models.EvaluationRun, run_id)
        if run is None:
            return False
        self.db.delete(run)
        self.db.commit()
        return True


def run_to_summary(run: db_models.EvaluationRun) -> RunSummary:
    return RunSummary(
        id=run.id,
        name=run.name,
        status=run.status,
        created_at=run.created_at,
        updated_at=run.updated_at,
        policy_change_count=len(run.policy_changes),
        total_tests=run.total_tests,
        passed_tests=run.passed_tests,
        failed_tests=run.failed_tests,
        unexpected_regressions=run.unexpected_regressions,
        regression_rate=run.regression_rate,
    )


def run_to_regression_summary(run: db_models.EvaluationRun) -> RegressionSummary:
    return RegressionSummary(
        total_tests=run.total_tests,
        passed_tests=run.passed_tests,
        failed_tests=run.failed_tests,
        expected_changes=run.expected_changes,
        stable_behaviors=run.stable_behaviors,
        unexpected_regressions=run.unexpected_regressions,
        pre_existing_failures=run.pre_existing_failures,
        unresolved=run.unresolved,
        regression_rate=run.regression_rate,
    )


def run_to_detail(run: db_models.EvaluationRun) -> RunDetail:
    policy_changes = [
        PolicyChange(
            rule_name=change.rule_name,
            change_type=ChangeType(change.change_type),
            old_text=change.old_text,
            new_text=change.new_text,
            expected_affected_behaviors=list(change.expected_affected_behaviors or []),
            impact=ImpactLevel(change.impact),
        )
        for change in run.policy_changes
    ]

    test_cases = [
        TestCase(
            id=record.test_case_id,
            test_type=TestCaseType(record.test_type),
            title=record.title,
            scenario=record.scenario,
            source_rule=record.source_rule,
            expected_old_behavior=record.expected_old_behavior,
            expected_new_behavior=record.expected_new_behavior,
            expected_old_decision=Decision(record.expected_old_decision),
            expected_new_decision=Decision(record.expected_new_decision),
            rationale=record.rationale,
        )
        for record in run.test_cases
    ]

    executions = [
        TestExecutionResult(
            test_case_id=record.test_case_id,
            old_policy_result=PolicyExecutionResult(
                decision=Decision(record.execution.old_decision),
                explanation=record.execution.old_explanation,
                policy_evidence=record.execution.old_policy_evidence,
            ),
            new_policy_result=PolicyExecutionResult(
                decision=Decision(record.execution.new_decision),
                explanation=record.execution.new_explanation,
                policy_evidence=record.execution.new_policy_evidence,
            ),
        )
        for record in run.test_cases
    ]

    results = [
        RegressionResult(
            test_case_id=record.test_case_id,
            test_type=TestCaseType(record.test_type),
            expected_old_decision=Decision(record.expected_old_decision),
            expected_new_decision=Decision(record.expected_new_decision),
            observed_old_decision=Decision(record.regression_result.observed_old_decision),
            observed_new_decision=Decision(record.regression_result.observed_new_decision),
            classification=RegressionClassification(record.regression_result.classification),
            passed=record.regression_result.passed,
            reason=record.regression_result.reason,
        )
        for record in run.test_cases
    ]

    return RunDetail(
        id=run.id,
        name=run.name,
        status=run.status,
        created_at=run.created_at,
        updated_at=run.updated_at,
        old_policy=run.old_policy,
        new_policy=run.new_policy,
        policy_changes=policy_changes,
        test_cases=test_cases,
        executions=executions,
        regression=ClassifyRegressionsResponse(results=results, summary=run_to_regression_summary(run)),
    )
