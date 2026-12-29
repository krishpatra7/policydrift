"""Phase 5 regression-classification tests. Classification is pure
application logic — no LLMProvider is involved anywhere in this file, and
none of these tests construct one, so nothing here can call OpenAI.
"""

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.main import app
from app.models.decision import Decision
from app.models.execution import PolicyExecutionResult, TestExecutionResult
from app.models.regression import (
    ClassifyRegressionsRequest,
    RegressionClassification,
)
from app.models.test_case import TestCase, TestCaseType
from app.services.regression_classification import RegressionClassificationService

client = TestClient(app)


def make_test_case(
    id: str,
    test_type: TestCaseType,
    expected_old_decision: Decision,
    expected_new_decision: Decision,
) -> TestCase:
    return TestCase(
        id=id,
        test_type=test_type,
        title=f"title for {id}",
        scenario=f"scenario for {id}",
        source_rule="Some Rule",
        expected_old_behavior=f"expected old behavior for {id}",
        expected_new_behavior=f"expected new behavior for {id}",
        expected_old_decision=expected_old_decision,
        expected_new_decision=expected_new_decision,
        rationale=f"rationale for {id}",
    )


def make_execution(
    test_case_id: str, old_decision: Decision, new_decision: Decision
) -> TestExecutionResult:
    return TestExecutionResult(
        test_case_id=test_case_id,
        old_policy_result=PolicyExecutionResult(
            decision=old_decision,
            explanation="old explanation",
            policy_evidence="old evidence",
        ),
        new_policy_result=PolicyExecutionResult(
            decision=new_decision,
            explanation="new explanation",
            policy_evidence="new evidence",
        ),
    )


service = RegressionClassificationService()


# --- Classification rules ----------------------------------------------------


def test_expected_change_when_affected_transition_matches() -> None:
    test_case = make_test_case(
        "affected-1", TestCaseType.AFFECTED, Decision.ALLOW, Decision.DENY
    )
    execution = make_execution("affected-1", Decision.ALLOW, Decision.DENY)

    [result] = service.classify([test_case], [execution]).results

    assert result.classification == RegressionClassification.EXPECTED_CHANGE
    assert result.passed is True


def test_stable_when_invariant_holds() -> None:
    test_case = make_test_case(
        "invariant-1", TestCaseType.INVARIANT, Decision.ALLOW, Decision.ALLOW
    )
    execution = make_execution("invariant-1", Decision.ALLOW, Decision.ALLOW)

    [result] = service.classify([test_case], [execution]).results

    assert result.classification == RegressionClassification.STABLE
    assert result.passed is True


def test_unexpected_regression_when_invariant_breaks() -> None:
    test_case = make_test_case(
        "invariant-1", TestCaseType.INVARIANT, Decision.ALLOW, Decision.ALLOW
    )
    execution = make_execution("invariant-1", Decision.ALLOW, Decision.DENY)

    [result] = service.classify([test_case], [execution]).results

    assert result.classification == RegressionClassification.UNEXPECTED_REGRESSION
    assert result.passed is False


def test_unexpected_regression_when_affected_new_side_wrong() -> None:
    test_case = make_test_case(
        "affected-1", TestCaseType.AFFECTED, Decision.ALLOW, Decision.DENY
    )
    execution = make_execution("affected-1", Decision.ALLOW, Decision.ALLOW)

    [result] = service.classify([test_case], [execution]).results

    assert result.classification == RegressionClassification.UNEXPECTED_REGRESSION
    assert result.passed is False


def test_pre_existing_failure_when_old_side_already_wrong() -> None:
    test_case = make_test_case(
        "invariant-1", TestCaseType.INVARIANT, Decision.ALLOW, Decision.ALLOW
    )
    execution = make_execution("invariant-1", Decision.DENY, Decision.ALLOW)

    [result] = service.classify([test_case], [execution]).results

    assert result.classification == RegressionClassification.PRE_EXISTING_FAILURE
    assert result.passed is False


def test_pre_existing_failure_takes_priority_over_new_side_mismatch() -> None:
    """Old side is already wrong; new side is also wrong. This is one
    pre-existing problem, not a fresh regression caused by the new policy.
    """
    test_case = make_test_case(
        "affected-1", TestCaseType.AFFECTED, Decision.ALLOW, Decision.DENY
    )
    execution = make_execution("affected-1", Decision.DENY, Decision.DENY)

    [result] = service.classify([test_case], [execution]).results

    assert result.classification == RegressionClassification.PRE_EXISTING_FAILURE
    assert result.passed is False


def test_unresolved_when_old_observed_is_unknown() -> None:
    test_case = make_test_case(
        "affected-1", TestCaseType.AFFECTED, Decision.ALLOW, Decision.DENY
    )
    execution = make_execution("affected-1", Decision.UNKNOWN, Decision.DENY)

    [result] = service.classify([test_case], [execution]).results

    assert result.classification == RegressionClassification.UNRESOLVED
    assert result.passed is False


def test_unresolved_when_new_observed_is_unknown() -> None:
    test_case = make_test_case(
        "affected-1", TestCaseType.AFFECTED, Decision.ALLOW, Decision.DENY
    )
    execution = make_execution("affected-1", Decision.ALLOW, Decision.UNKNOWN)

    [result] = service.classify([test_case], [execution]).results

    assert result.classification == RegressionClassification.UNRESOLVED
    assert result.passed is False


def test_result_includes_expected_and_observed_decisions() -> None:
    test_case = make_test_case(
        "affected-1", TestCaseType.AFFECTED, Decision.ALLOW, Decision.DENY
    )
    execution = make_execution("affected-1", Decision.ALLOW, Decision.DENY)

    [result] = service.classify([test_case], [execution]).results

    assert result.test_case_id == "affected-1"
    assert result.test_type == TestCaseType.AFFECTED
    assert result.expected_old_decision == Decision.ALLOW
    assert result.expected_new_decision == Decision.DENY
    assert result.observed_old_decision == Decision.ALLOW
    assert result.observed_new_decision == Decision.DENY
    assert result.reason


# --- Multiple tests + summary metrics ----------------------------------------


def test_multiple_tests_and_summary_counts() -> None:
    test_cases = [
        make_test_case("affected-1", TestCaseType.AFFECTED, Decision.ALLOW, Decision.DENY),
        make_test_case(
            "invariant-1", TestCaseType.INVARIANT, Decision.ALLOW, Decision.ALLOW
        ),
        make_test_case(
            "invariant-2", TestCaseType.INVARIANT, Decision.ALLOW, Decision.ALLOW
        ),
        make_test_case("affected-2", TestCaseType.AFFECTED, Decision.ALLOW, Decision.DENY),
    ]
    executions = [
        make_execution("affected-1", Decision.ALLOW, Decision.DENY),  # EXPECTED_CHANGE
        make_execution("invariant-1", Decision.ALLOW, Decision.ALLOW),  # STABLE
        make_execution("invariant-2", Decision.ALLOW, Decision.DENY),  # UNEXPECTED_REGRESSION
        make_execution("affected-2", Decision.DENY, Decision.DENY),  # PRE_EXISTING_FAILURE
    ]

    response = service.classify(test_cases, executions)
    summary = response.summary

    assert len(response.results) == 4
    assert summary.total_tests == 4
    assert summary.passed_tests == 2
    assert summary.failed_tests == 2
    assert summary.expected_changes == 1
    assert summary.stable_behaviors == 1
    assert summary.unexpected_regressions == 1
    assert summary.pre_existing_failures == 1
    assert summary.unresolved == 0
    assert summary.regression_rate == pytest.approx(0.25)


def test_zero_regressions_summary() -> None:
    test_cases = [
        make_test_case("affected-1", TestCaseType.AFFECTED, Decision.ALLOW, Decision.DENY),
        make_test_case(
            "invariant-1", TestCaseType.INVARIANT, Decision.ALLOW, Decision.ALLOW
        ),
    ]
    executions = [
        make_execution("affected-1", Decision.ALLOW, Decision.DENY),
        make_execution("invariant-1", Decision.ALLOW, Decision.ALLOW),
    ]

    summary = service.classify(test_cases, executions).summary

    assert summary.unexpected_regressions == 0
    assert summary.regression_rate == 0.0
    assert summary.passed_tests == 2
    assert summary.failed_tests == 0


# --- Request validation -------------------------------------------------------


def test_request_rejects_execution_referencing_unknown_test_id() -> None:
    test_case = make_test_case(
        "affected-1", TestCaseType.AFFECTED, Decision.ALLOW, Decision.DENY
    )
    execution = make_execution("does-not-exist", Decision.ALLOW, Decision.DENY)

    with pytest.raises(ValidationError, match="unknown test_case_id"):
        ClassifyRegressionsRequest(test_cases=[test_case], executions=[execution])


def test_request_rejects_test_case_missing_an_execution() -> None:
    test_case_1 = make_test_case(
        "affected-1", TestCaseType.AFFECTED, Decision.ALLOW, Decision.DENY
    )
    test_case_2 = make_test_case(
        "invariant-1", TestCaseType.INVARIANT, Decision.ALLOW, Decision.ALLOW
    )
    execution = make_execution("affected-1", Decision.ALLOW, Decision.DENY)

    with pytest.raises(ValidationError, match="missing an execution"):
        ClassifyRegressionsRequest(
            test_cases=[test_case_1, test_case_2], executions=[execution]
        )


def test_request_rejects_duplicate_test_case_ids() -> None:
    test_case = make_test_case(
        "affected-1", TestCaseType.AFFECTED, Decision.ALLOW, Decision.DENY
    )
    execution = make_execution("affected-1", Decision.ALLOW, Decision.DENY)

    with pytest.raises(ValidationError, match="Duplicate test_case id"):
        ClassifyRegressionsRequest(
            test_cases=[test_case, test_case], executions=[execution]
        )


def test_request_rejects_duplicate_executions_for_same_test_id() -> None:
    test_case = make_test_case(
        "affected-1", TestCaseType.AFFECTED, Decision.ALLOW, Decision.DENY
    )
    execution = make_execution("affected-1", Decision.ALLOW, Decision.DENY)

    with pytest.raises(ValidationError, match="Duplicate execution"):
        ClassifyRegressionsRequest(
            test_cases=[test_case], executions=[execution, execution]
        )


def test_request_rejects_empty_test_cases() -> None:
    execution = make_execution("affected-1", Decision.ALLOW, Decision.DENY)
    with pytest.raises(ValidationError):
        ClassifyRegressionsRequest(test_cases=[], executions=[execution])


def test_request_rejects_empty_executions() -> None:
    test_case = make_test_case(
        "affected-1", TestCaseType.AFFECTED, Decision.ALLOW, Decision.DENY
    )
    with pytest.raises(ValidationError):
        ClassifyRegressionsRequest(test_cases=[test_case], executions=[])


def test_request_accepts_consistent_matching_ids() -> None:
    test_case = make_test_case(
        "affected-1", TestCaseType.AFFECTED, Decision.ALLOW, Decision.DENY
    )
    execution = make_execution("affected-1", Decision.ALLOW, Decision.DENY)

    request = ClassifyRegressionsRequest(test_cases=[test_case], executions=[execution])
    assert request.test_cases[0].id == "affected-1"


# --- Endpoint ------------------------------------------------------------------


def test_endpoint_success_classifies_and_summarizes() -> None:
    test_case = make_test_case(
        "affected-1", TestCaseType.AFFECTED, Decision.ALLOW, Decision.DENY
    )
    execution = make_execution("affected-1", Decision.ALLOW, Decision.DENY)

    response = client.post(
        "/api/classify-regressions",
        json={
            "test_cases": [test_case.model_dump()],
            "executions": [execution.model_dump()],
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert len(body["results"]) == 1
    assert body["results"][0]["classification"] == "EXPECTED_CHANGE"
    assert body["results"][0]["passed"] is True
    assert body["summary"]["total_tests"] == 1
    assert body["summary"]["passed_tests"] == 1
    assert body["summary"]["regression_rate"] == 0.0


def test_endpoint_reports_unexpected_regression() -> None:
    test_case = make_test_case(
        "invariant-1", TestCaseType.INVARIANT, Decision.ALLOW, Decision.ALLOW
    )
    execution = make_execution("invariant-1", Decision.ALLOW, Decision.DENY)

    response = client.post(
        "/api/classify-regressions",
        json={
            "test_cases": [test_case.model_dump()],
            "executions": [execution.model_dump()],
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert body["results"][0]["classification"] == "UNEXPECTED_REGRESSION"
    assert body["results"][0]["passed"] is False
    assert body["summary"]["unexpected_regressions"] == 1
    assert body["summary"]["regression_rate"] == 1.0


def test_endpoint_rejects_execution_with_unknown_test_id() -> None:
    test_case = make_test_case(
        "affected-1", TestCaseType.AFFECTED, Decision.ALLOW, Decision.DENY
    )
    execution = make_execution("does-not-exist", Decision.ALLOW, Decision.DENY)

    response = client.post(
        "/api/classify-regressions",
        json={
            "test_cases": [test_case.model_dump()],
            "executions": [execution.model_dump()],
        },
    )

    assert response.status_code == 422


def test_endpoint_rejects_missing_fields() -> None:
    response = client.post("/api/classify-regressions", json={"test_cases": []})
    assert response.status_code == 422


def test_endpoint_makes_no_llm_call() -> None:
    """No LLMProvider dependency is wired into this endpoint at all, so there
    is no provider to intercept — this test documents that guarantee by
    asserting on the dependency graph rather than mocking a network call.
    """
    from app.api.routes import router

    classify_route = next(
        route for route in router.routes if route.path == "/api/classify-regressions"
    )
    dependant = classify_route.dependant
    dependency_names = {dep.call.__name__ for dep in dependant.dependencies}
    assert dependency_names == {"regression_classification_service_dep"}
