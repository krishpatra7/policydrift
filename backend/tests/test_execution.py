"""Phase 4 test-execution tests. FakeLLMProvider stands in for a real vendor
so no network call is ever made here.
"""

import pytest
from fastapi.testclient import TestClient

from app.api.routes import execute_tests_service_dep
from app.llm.base import LLMOutputValidationError, LLMProvider, LLMProviderError
from app.llm.stub import StubLLMProvider
from app.main import app
from app.models.decision import Decision
from app.models.execution import PolicyExecutionResult
from app.models.test_case import TestCase, TestCaseType
from app.services.test_execution import TestExecutionService

client = TestClient(app)

OLD_POLICY = (
    "Standard customers may return eligible purchases within 30 days.\n"
    "Damaged products may be exchanged within 60 days regardless of the normal return window."
)
NEW_POLICY = (
    "Standard customers may return eligible purchases within 14 days.\n"
    "Premium customers retain a 30-day return window.\n"
    "Damaged products may be exchanged within 60 days regardless of the normal return window."
)

AFFECTED_CASE = TestCase(
    id="affected-1",
    test_type=TestCaseType.AFFECTED,
    title="Standard customer return on day 20",
    scenario="A standard customer requests a return on day 20 after delivery.",
    source_rule="Standard Return Window",
    expected_old_behavior="Return is allowed (within the 30-day window).",
    expected_new_behavior="Return is denied (outside the 14-day window).",
    expected_old_decision=Decision.ALLOW,
    expected_new_decision=Decision.DENY,
    rationale="The standard return window was shortened from 30 to 14 days.",
)

INVARIANT_CASE = TestCase(
    id="invariant-1",
    test_type=TestCaseType.INVARIANT,
    title="Damaged-item exchange on day 45",
    scenario=(
        "A customer requests an exchange for a damaged product on day 45 after delivery."
    ),
    source_rule="Damaged Product Exchange Window",
    expected_old_behavior="Exchange is allowed (within the 60-day window).",
    expected_new_behavior="Exchange is allowed (within the 60-day window).",
    expected_old_decision=Decision.ALLOW,
    expected_new_decision=Decision.ALLOW,
    rationale="The damaged-item exchange rule was not modified.",
)


@pytest.fixture(autouse=True)
def clear_overrides() -> None:
    yield
    app.dependency_overrides.clear()


class FakeLLMProvider(LLMProvider):
    def __init__(
        self,
        results: dict[tuple[str, str], object] | None = None,
        error: Exception | None = None,
    ) -> None:
        self.results = results or {}
        self.error = error
        self.calls: list[tuple[str, str]] = []

    def generate_policy_diff(self, old_policy: str, new_policy: str) -> dict:
        raise NotImplementedError

    def execute_policy_scenario(self, policy: str, scenario: str) -> dict:
        self.calls.append((policy, scenario))
        if self.error is not None:
            raise self.error
        return self.results[(policy, scenario)]


# --- Stub provider behavior --------------------------------------------------


def test_stub_allows_within_window() -> None:
    provider = StubLLMProvider()
    result = provider.execute_policy_scenario(OLD_POLICY, AFFECTED_CASE.scenario)
    parsed = PolicyExecutionResult.model_validate(result)
    assert parsed.decision == Decision.ALLOW


def test_stub_denies_outside_window() -> None:
    provider = StubLLMProvider()
    result = provider.execute_policy_scenario(NEW_POLICY, AFFECTED_CASE.scenario)
    parsed = PolicyExecutionResult.model_validate(result)
    assert parsed.decision == Decision.DENY


def test_stub_returns_unknown_when_policy_insufficient() -> None:
    provider = StubLLMProvider()
    result = provider.execute_policy_scenario(
        "Employees must submit expense reports monthly.",
        "A customer wants to return a laptop purchased 10 days ago.",
    )
    parsed = PolicyExecutionResult.model_validate(result)
    assert parsed.decision == Decision.UNKNOWN


# --- Service layer ------------------------------------------------------------


def test_service_executes_affected_case_against_old_and_new() -> None:
    service = TestExecutionService(StubLLMProvider())
    [execution] = service.execute(OLD_POLICY, NEW_POLICY, [AFFECTED_CASE])
    assert execution.test_case_id == "affected-1"
    assert execution.old_policy_result.decision == Decision.ALLOW
    assert execution.new_policy_result.decision == Decision.DENY


def test_service_executes_invariant_case_against_old_and_new() -> None:
    service = TestExecutionService(StubLLMProvider())
    [execution] = service.execute(OLD_POLICY, NEW_POLICY, [INVARIANT_CASE])
    assert execution.test_case_id == "invariant-1"
    assert execution.old_policy_result.decision == Decision.ALLOW
    assert execution.new_policy_result.decision == Decision.ALLOW


def test_service_executes_multiple_test_cases() -> None:
    service = TestExecutionService(StubLLMProvider())
    executions = service.execute(OLD_POLICY, NEW_POLICY, [AFFECTED_CASE, INVARIANT_CASE])
    assert [execution.test_case_id for execution in executions] == [
        "affected-1",
        "invariant-1",
    ]


def test_service_raises_on_invalid_provider_output() -> None:
    fake = FakeLLMProvider(
        results={(OLD_POLICY, AFFECTED_CASE.scenario): {"decision": "MAYBE"}}
    )
    service = TestExecutionService(fake)
    with pytest.raises(LLMOutputValidationError):
        service.execute(OLD_POLICY, NEW_POLICY, [AFFECTED_CASE])


def test_service_propagates_provider_failure() -> None:
    fake = FakeLLMProvider(error=LLMProviderError("upstream unavailable"))
    service = TestExecutionService(fake)
    with pytest.raises(LLMProviderError):
        service.execute(OLD_POLICY, NEW_POLICY, [AFFECTED_CASE])


# --- Endpoint ------------------------------------------------------------------


def test_endpoint_success_with_stub_provider() -> None:
    response = client.post(
        "/api/execute-tests",
        json={
            "old_policy": OLD_POLICY,
            "new_policy": NEW_POLICY,
            "test_cases": [AFFECTED_CASE.model_dump(), INVARIANT_CASE.model_dump()],
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert len(body["executions"]) == 2

    affected = body["executions"][0]
    assert affected["test_case_id"] == "affected-1"
    assert affected["old_policy_result"]["decision"] == "ALLOW"
    assert affected["new_policy_result"]["decision"] == "DENY"
    for result in (affected["old_policy_result"], affected["new_policy_result"]):
        assert set(result.keys()) == {"decision", "explanation", "policy_evidence"}

    invariant = body["executions"][1]
    assert invariant["test_case_id"] == "invariant-1"
    assert invariant["old_policy_result"]["decision"] == "ALLOW"
    assert invariant["new_policy_result"]["decision"] == "ALLOW"


def test_endpoint_rejects_missing_fields() -> None:
    response = client.post(
        "/api/execute-tests", json={"old_policy": "x", "new_policy": "y"}
    )
    assert response.status_code == 422


def test_endpoint_rejects_empty_test_cases() -> None:
    response = client.post(
        "/api/execute-tests",
        json={"old_policy": "x", "new_policy": "y", "test_cases": []},
    )
    assert response.status_code == 422


def test_endpoint_rejects_whitespace_only_policy() -> None:
    response = client.post(
        "/api/execute-tests",
        json={
            "old_policy": "   ",
            "new_policy": NEW_POLICY,
            "test_cases": [AFFECTED_CASE.model_dump()],
        },
    )
    assert response.status_code == 422


def test_endpoint_provider_failure_returns_error_not_fake_success() -> None:
    fake = FakeLLMProvider(error=LLMProviderError("upstream unavailable"))
    app.dependency_overrides[execute_tests_service_dep] = lambda: TestExecutionService(fake)
    response = client.post(
        "/api/execute-tests",
        json={
            "old_policy": OLD_POLICY,
            "new_policy": NEW_POLICY,
            "test_cases": [AFFECTED_CASE.model_dump()],
        },
    )
    assert response.status_code == 502
    assert response.json() == {"detail": "upstream unavailable"}
    assert "executions" not in response.json()


def test_endpoint_invalid_provider_output_fails_cleanly() -> None:
    fake = FakeLLMProvider(
        results={
            (OLD_POLICY, AFFECTED_CASE.scenario): {"decision": "MAYBE"},
        }
    )
    app.dependency_overrides[execute_tests_service_dep] = lambda: TestExecutionService(fake)
    response = client.post(
        "/api/execute-tests",
        json={
            "old_policy": OLD_POLICY,
            "new_policy": NEW_POLICY,
            "test_cases": [AFFECTED_CASE.model_dump()],
        },
    )
    assert response.status_code == 502
    assert "did not match the schema" in response.json()["detail"]
