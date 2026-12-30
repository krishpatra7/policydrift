"""Phase 3 test-case generation tests. FakeLLMProvider stands in for a real
vendor so no network call is ever made here.
"""

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api.routes import generate_test_cases_service_dep
from app.llm.base import LLMOutputValidationError, LLMProvider, LLMProviderError
from app.llm.stub import StubLLMProvider
from app.main import app
from app.models.decision import Decision
from app.models.policy import ChangeType, ImpactLevel, PolicyChange
from app.models.test_case import TestCase, TestCaseGenerationResponse, TestCaseType
from app.services.policy_diff import PolicyDiffService
from app.services.test_case_generation import TestCaseGenerationService

client = TestClient(app)

EXAMPLE_OLD = (
    "Standard customers may return eligible purchases within 30 days.\n"
    "Damaged products may be exchanged within 60 days regardless of the normal return window."
)
EXAMPLE_NEW = (
    "Standard customers may return eligible purchases within 14 days.\n"
    "Premium customers retain a 30-day return window.\n"
    "Damaged products may be exchanged within 60 days regardless of the normal return window."
)

SAMPLE_CHANGE = PolicyChange(
    rule_name="Standard Return Window",
    change_type=ChangeType.MODIFIED,
    old_text="Standard customers may return eligible purchases within 30 days.",
    new_text="Standard customers may return eligible purchases within 14 days.",
    expected_affected_behaviors=["Standard returns requested on days 15-30"],
    impact=ImpactLevel.HIGH,
)

VALID_STRUCTURED_RESULT = {
    "test_cases": [
        {
            "id": "affected-1",
            "test_type": "AFFECTED",
            "title": "Standard customer return on day 20",
            "scenario": "A standard customer requests a return on day 20 after delivery.",
            "source_rule": "Standard Return Window",
            "expected_old_behavior": "Return is allowed (within the 30-day window).",
            "expected_new_behavior": "Return is denied (outside the 14-day window).",
            "expected_old_decision": "ALLOW",
            "expected_new_decision": "DENY",
            "rationale": "The standard return window was shortened from 30 to 14 days.",
        },
        {
            "id": "invariant-1",
            "test_type": "INVARIANT",
            "title": "Damaged-item exchange on day 45",
            "scenario": "A customer exchanges a damaged product on day 45 after delivery.",
            "source_rule": "Damaged Product Exchange Window",
            "expected_old_behavior": "Exchange is allowed (within the 60-day window).",
            "expected_new_behavior": "Exchange is allowed (within the 60-day window).",
            "expected_old_decision": "ALLOW",
            "expected_new_decision": "ALLOW",
            "rationale": "The damaged-item exchange rule was not modified.",
        },
    ]
}


@pytest.fixture(autouse=True)
def clear_overrides() -> None:
    yield
    app.dependency_overrides.clear()


class FakeLLMProvider(LLMProvider):
    def __init__(
        self,
        diff_result: dict | None = None,
        test_case_result: object | None = None,
        error: Exception | None = None,
    ) -> None:
        self.diff_result = diff_result if diff_result is not None else {"changes": []}
        self.test_case_result = test_case_result
        self.error = error
        self.test_case_calls: list[tuple[str, str, list[PolicyChange]]] = []

    def generate_policy_diff(self, old_policy: str, new_policy: str) -> dict:
        return self.diff_result

    def generate_test_cases(
        self, old_policy: str, new_policy: str, changes: list[PolicyChange]
    ) -> dict:
        self.test_case_calls.append((old_policy, new_policy, changes))
        if self.error is not None:
            raise self.error
        if not isinstance(self.test_case_result, dict):
            raise AssertionError("FakeLLMProvider needs a dict test_case_result")
        return self.test_case_result


# --- Pydantic model validation -----------------------------------------


def test_test_case_model_accepts_valid_payload() -> None:
    parsed = TestCaseGenerationResponse.model_validate(VALID_STRUCTURED_RESULT)
    assert len(parsed.test_cases) == 2
    assert parsed.test_cases[0].test_type == TestCaseType.AFFECTED
    assert parsed.test_cases[1].test_type == TestCaseType.INVARIANT


def test_test_case_model_rejects_invalid_test_type() -> None:
    with pytest.raises(ValidationError):
        TestCase.model_validate(
            {
                "id": "bad-1",
                "test_type": "NOT_A_TYPE",
                "title": "x",
                "scenario": "x",
                "source_rule": "x",
                "expected_old_behavior": "x",
                "expected_new_behavior": "x",
                "rationale": "x",
            }
        )


def test_test_case_model_rejects_missing_fields() -> None:
    with pytest.raises(ValidationError):
        TestCase.model_validate({"id": "bad-2", "test_type": "AFFECTED"})


def test_test_case_model_rejects_affected_with_identical_decisions() -> None:
    """AFFECTED means the observable decision changes. A rule can gain new
    wording (or a new exception) while resolving to the same decision — that
    is an INVARIANT case, not AFFECTED, regardless of the rule text.
    """
    with pytest.raises(ValidationError, match="AFFECTED"):
        TestCase(
            id="bad-affected",
            test_type=TestCaseType.AFFECTED,
            title="x",
            scenario="x",
            source_rule="x",
            expected_old_behavior="Allowed.",
            expected_new_behavior="Still allowed.",
            expected_old_decision=Decision.ALLOW,
            expected_new_decision=Decision.ALLOW,
            rationale="x",
        )


def test_test_case_model_rejects_invariant_with_different_decisions() -> None:
    with pytest.raises(ValidationError, match="INVARIANT"):
        TestCase(
            id="bad-invariant",
            test_type=TestCaseType.INVARIANT,
            title="x",
            scenario="x",
            source_rule="x",
            expected_old_behavior="Allowed.",
            expected_new_behavior="Denied.",
            expected_old_decision=Decision.ALLOW,
            expected_new_decision=Decision.DENY,
            rationale="x",
        )


def test_test_case_model_accepts_invariant_when_rule_text_changed_but_decision_did_not() -> None:
    """The premium-exception scenario: the rule text changed (a new
    exception was added) but the decision it produces did not move, so this
    must validate as INVARIANT.
    """
    test_case = TestCase(
        id="premium-1",
        test_type=TestCaseType.INVARIANT,
        title="Premium customer stays allowed under the new exception",
        scenario="A premium customer requests a return on day 20 after delivery.",
        source_rule="Premium Customer Return Window",
        expected_old_behavior="Allowed under the general 30-day rule.",
        expected_new_behavior="Allowed under the new premium-customer exception.",
        expected_old_decision=Decision.ALLOW,
        expected_new_decision=Decision.ALLOW,
        rationale="A new exception was added specifically to preserve this decision.",
    )
    assert test_case.test_type == TestCaseType.INVARIANT


# --- Stub provider behavior ----------------------------------------------


def test_stub_provider_returns_no_test_cases_when_no_changes() -> None:
    provider = StubLLMProvider()
    result = provider.generate_test_cases(EXAMPLE_OLD, EXAMPLE_OLD, changes=[])
    assert result == {"test_cases": []}


def test_stub_provider_generates_affected_and_invariant_cases() -> None:
    provider = StubLLMProvider()
    result = provider.generate_test_cases(EXAMPLE_OLD, EXAMPLE_NEW, changes=[SAMPLE_CHANGE])
    parsed = TestCaseGenerationResponse.model_validate(result)

    affected = [tc for tc in parsed.test_cases if tc.test_type == TestCaseType.AFFECTED]
    invariant = [tc for tc in parsed.test_cases if tc.test_type == TestCaseType.INVARIANT]
    assert len(affected) == 1
    # EXAMPLE_OLD states no premium rule, so there is no grounded old-side
    # expectation for a premium case; only the damaged-item one is generated.
    assert [tc.id for tc in invariant] == ["invariant-1"]

    for case in affected:
        assert case.expected_old_decision != case.expected_new_decision
    for case in invariant:
        assert case.expected_old_decision == case.expected_new_decision


# --- Service layer ---------------------------------------------------------


def test_service_generates_affected_case_via_diff_context() -> None:
    provider = StubLLMProvider()
    service = TestCaseGenerationService(provider, PolicyDiffService(provider))
    test_cases = service.generate(EXAMPLE_OLD, EXAMPLE_NEW)
    assert any(tc.test_type == TestCaseType.AFFECTED for tc in test_cases)


def test_service_generates_invariant_case_via_diff_context() -> None:
    provider = StubLLMProvider()
    service = TestCaseGenerationService(provider, PolicyDiffService(provider))
    test_cases = service.generate(EXAMPLE_OLD, EXAMPLE_NEW)
    assert any(tc.test_type == TestCaseType.INVARIANT for tc in test_cases)


def test_service_passes_computed_changes_to_provider() -> None:
    fake = FakeLLMProvider(
        diff_result={
            "changes": [
                {
                    "rule_name": "Standard Return Window",
                    "change_type": "MODIFIED",
                    "old_text": "30 days",
                    "new_text": "14 days",
                    "expected_affected_behaviors": [],
                    "impact": "HIGH",
                }
            ]
        },
        test_case_result=VALID_STRUCTURED_RESULT,
    )
    service = TestCaseGenerationService(fake, PolicyDiffService(fake))
    service.generate(EXAMPLE_OLD, EXAMPLE_NEW)

    assert len(fake.test_case_calls) == 1
    _, _, changes_passed = fake.test_case_calls[0]
    assert len(changes_passed) == 1
    assert isinstance(changes_passed[0], PolicyChange)
    assert changes_passed[0].rule_name == "Standard Return Window"


def test_service_raises_on_invalid_provider_output() -> None:
    fake = FakeLLMProvider(test_case_result={"test_cases": [{"id": "bad"}]})
    service = TestCaseGenerationService(fake, PolicyDiffService(fake))
    with pytest.raises(LLMOutputValidationError):
        service.generate(EXAMPLE_OLD, EXAMPLE_NEW)


def test_service_propagates_provider_failure() -> None:
    fake = FakeLLMProvider(error=LLMProviderError("upstream unavailable"))
    service = TestCaseGenerationService(fake, PolicyDiffService(fake))
    with pytest.raises(LLMProviderError):
        service.generate(EXAMPLE_OLD, EXAMPLE_NEW)


# --- Endpoint ---------------------------------------------------------------


def test_endpoint_success_with_stub_provider() -> None:
    response = client.post(
        "/api/test-cases",
        json={"old_policy": EXAMPLE_OLD, "new_policy": EXAMPLE_NEW},
    )
    assert response.status_code == 200
    body = response.json()
    assert "test_cases" in body
    types = {tc["test_type"] for tc in body["test_cases"]}
    assert types == {"AFFECTED", "INVARIANT"}
    for tc in body["test_cases"]:
        assert set(tc.keys()) == {
            "id",
            "test_type",
            "title",
            "scenario",
            "source_rule",
            "expected_old_behavior",
            "expected_new_behavior",
            "expected_old_decision",
            "expected_new_decision",
            "rationale",
        }


def test_endpoint_identical_policies_yield_no_test_cases() -> None:
    response = client.post(
        "/api/test-cases",
        json={"old_policy": "Same policy text.", "new_policy": "Same policy text."},
    )
    assert response.status_code == 200
    assert response.json() == {"test_cases": []}


def test_endpoint_rejects_missing_fields() -> None:
    response = client.post("/api/test-cases", json={"old_policy": "only one side"})
    assert response.status_code == 422


def test_endpoint_rejects_whitespace_only_input() -> None:
    response = client.post(
        "/api/test-cases",
        json={"old_policy": "   ", "new_policy": "A new policy."},
    )
    assert response.status_code == 422


def test_endpoint_with_valid_fake_provider_output() -> None:
    fake = FakeLLMProvider(test_case_result=VALID_STRUCTURED_RESULT)
    app.dependency_overrides[generate_test_cases_service_dep] = (
        lambda: TestCaseGenerationService(fake, PolicyDiffService(fake))
    )
    response = client.post(
        "/api/test-cases",
        json={"old_policy": EXAMPLE_OLD, "new_policy": EXAMPLE_NEW},
    )
    assert response.status_code == 200
    body = response.json()
    assert len(body["test_cases"]) == 2
    assert body["test_cases"][0]["test_type"] == "AFFECTED"
    assert body["test_cases"][1]["test_type"] == "INVARIANT"


def test_endpoint_invalid_provider_output_fails_cleanly() -> None:
    fake = FakeLLMProvider(test_case_result={"test_cases": [{"id": "bad"}]})
    app.dependency_overrides[generate_test_cases_service_dep] = (
        lambda: TestCaseGenerationService(fake, PolicyDiffService(fake))
    )
    response = client.post(
        "/api/test-cases",
        json={"old_policy": EXAMPLE_OLD, "new_policy": EXAMPLE_NEW},
    )
    assert response.status_code == 502
    assert "did not match the schema" in response.json()["detail"]
    assert "test_cases" not in response.json()


def test_endpoint_provider_failure_returns_error_not_fake_success() -> None:
    fake = FakeLLMProvider(error=LLMProviderError("upstream unavailable"))
    app.dependency_overrides[generate_test_cases_service_dep] = (
        lambda: TestCaseGenerationService(fake, PolicyDiffService(fake))
    )
    response = client.post(
        "/api/test-cases",
        json={"old_policy": EXAMPLE_OLD, "new_policy": EXAMPLE_NEW},
    )
    assert response.status_code == 502
    assert response.json() == {"detail": "upstream unavailable"}
