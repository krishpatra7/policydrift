from enum import Enum

from pydantic import BaseModel, Field, model_validator

from app.models.decision import Decision
from app.models.execution import TestExecutionResult
from app.models.test_case import TestCase, TestCaseType


class RegressionClassification(str, Enum):
    """See RegressionClassificationService for the exact ordered rules that
    produce each of these values.
    """

    EXPECTED_CHANGE = "EXPECTED_CHANGE"
    STABLE = "STABLE"
    UNEXPECTED_REGRESSION = "UNEXPECTED_REGRESSION"
    PRE_EXISTING_FAILURE = "PRE_EXISTING_FAILURE"
    UNRESOLVED = "UNRESOLVED"


class ClassifyRegressionsRequest(BaseModel):
    """Caller supplies already-generated test cases and already-executed
    results; this endpoint does not regenerate or re-execute anything and
    calls no LLM.
    """

    test_cases: list[TestCase] = Field(..., min_length=1)
    executions: list[TestExecutionResult] = Field(..., min_length=1)

    @model_validator(mode="after")
    def _validate_consistency(self) -> "ClassifyRegressionsRequest":
        test_ids = [test_case.id for test_case in self.test_cases]
        test_id_duplicates = sorted({i for i in test_ids if test_ids.count(i) > 1})
        if test_id_duplicates:
            raise ValueError(
                f"Duplicate test_case id(s): {', '.join(test_id_duplicates)}"
            )

        exec_ids = [execution.test_case_id for execution in self.executions]
        exec_id_duplicates = sorted({i for i in exec_ids if exec_ids.count(i) > 1})
        if exec_id_duplicates:
            raise ValueError(
                f"Duplicate execution(s) for test_case_id: {', '.join(exec_id_duplicates)}"
            )

        test_id_set = set(test_ids)
        exec_id_set = set(exec_ids)

        unknown_executions = sorted(exec_id_set - test_id_set)
        if unknown_executions:
            raise ValueError(
                "Execution(s) reference unknown test_case_id: "
                f"{', '.join(unknown_executions)}"
            )

        missing_executions = sorted(test_id_set - exec_id_set)
        if missing_executions:
            raise ValueError(
                f"Test case(s) missing an execution: {', '.join(missing_executions)}"
            )

        return self


class RegressionResult(BaseModel):
    test_case_id: str
    test_type: TestCaseType
    expected_old_decision: Decision
    expected_new_decision: Decision
    observed_old_decision: Decision
    observed_new_decision: Decision
    classification: RegressionClassification
    passed: bool
    reason: str


class RegressionSummary(BaseModel):
    total_tests: int
    passed_tests: int
    failed_tests: int
    expected_changes: int
    stable_behaviors: int
    unexpected_regressions: int
    pre_existing_failures: int
    unresolved: int
    regression_rate: float = Field(
        description="unexpected_regressions / total_tests. 0.0 when total_tests is 0."
    )


class ClassifyRegressionsResponse(BaseModel):
    results: list[RegressionResult]
    summary: RegressionSummary
