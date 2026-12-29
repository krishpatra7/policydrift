import uuid
from datetime import datetime

from pydantic import BaseModel, Field, model_validator

from app.models.execution import TestExecutionResult
from app.models.policy import PolicyChange
from app.models.regression import ClassifyRegressionsResponse, RegressionSummary
from app.models.test_case import TestCase


class RunCreateRequest(BaseModel):
    """Persists one already-completed evaluation session. This endpoint does
    not call an LLM or regenerate anything — the caller supplies results
    already produced by /api/policy-diff, /api/test-cases, /api/execute-tests,
    and /api/classify-regressions.
    """

    name: str | None = Field(default=None, max_length=255)
    old_policy: str = Field(..., min_length=1)
    new_policy: str = Field(..., min_length=1)
    policy_changes: list[PolicyChange] = Field(default_factory=list)
    test_cases: list[TestCase] = Field(..., min_length=1)
    executions: list[TestExecutionResult] = Field(..., min_length=1)
    regression: ClassifyRegressionsResponse

    @model_validator(mode="after")
    def _validate_consistency(self) -> "RunCreateRequest":
        test_ids = [test_case.id for test_case in self.test_cases]
        dup_test_ids = sorted({i for i in test_ids if test_ids.count(i) > 1})
        if dup_test_ids:
            raise ValueError(f"Duplicate test_case id(s): {', '.join(dup_test_ids)}")

        exec_ids = [execution.test_case_id for execution in self.executions]
        dup_exec_ids = sorted({i for i in exec_ids if exec_ids.count(i) > 1})
        if dup_exec_ids:
            raise ValueError(f"Duplicate execution(s) for test_case_id: {', '.join(dup_exec_ids)}")

        result_ids = [result.test_case_id for result in self.regression.results]
        dup_result_ids = sorted({i for i in result_ids if result_ids.count(i) > 1})
        if dup_result_ids:
            raise ValueError(
                f"Duplicate regression result(s) for test_case_id: {', '.join(dup_result_ids)}"
            )

        test_id_set = set(test_ids)
        exec_id_set = set(exec_ids)
        result_id_set = set(result_ids)

        unknown_execs = sorted(exec_id_set - test_id_set)
        if unknown_execs:
            raise ValueError(f"Execution(s) reference unknown test_case_id: {', '.join(unknown_execs)}")

        missing_execs = sorted(test_id_set - exec_id_set)
        if missing_execs:
            raise ValueError(f"Test case(s) missing an execution: {', '.join(missing_execs)}")

        unknown_results = sorted(result_id_set - test_id_set)
        if unknown_results:
            raise ValueError(
                f"Regression result(s) reference unknown test_case_id: {', '.join(unknown_results)}"
            )

        missing_results = sorted(test_id_set - result_id_set)
        if missing_results:
            raise ValueError(f"Test case(s) missing a regression result: {', '.join(missing_results)}")

        return self


class RunSummary(BaseModel):
    """Lightweight run-history list item — no policy documents or nested
    records, just enough to render a history table.
    """

    id: uuid.UUID
    name: str | None
    status: str
    created_at: datetime
    updated_at: datetime
    policy_change_count: int
    total_tests: int
    passed_tests: int
    failed_tests: int
    unexpected_regressions: int
    regression_rate: float


class RunCreateResponse(BaseModel):
    id: uuid.UUID
    created_at: datetime
    status: str
    summary: RegressionSummary


class RunDetail(BaseModel):
    """Full persisted run, reconstructed into the same shapes returned by the
    live pipeline endpoints (PolicyChange, TestCase, TestExecutionResult,
    ClassifyRegressionsResponse) so the frontend can reuse existing rendering
    logic for both live and historical runs.
    """

    id: uuid.UUID
    name: str | None
    status: str
    created_at: datetime
    updated_at: datetime
    old_policy: str
    new_policy: str
    policy_changes: list[PolicyChange]
    test_cases: list[TestCase]
    executions: list[TestExecutionResult]
    regression: ClassifyRegressionsResponse
