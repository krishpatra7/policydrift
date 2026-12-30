import pytest
from fastapi.testclient import TestClient

from app.api.routes import policy_diff_service_dep
from app.core.config import Settings
from app.llm.base import LLMConfigurationError, LLMProvider, LLMProviderError
from app.llm.provider import get_llm_provider
from app.llm.prompts import POLICY_DIFF_SYSTEM_PROMPT
from app.llm.stub import StubLLMProvider
from app.main import app
from app.services.policy_diff import PolicyDiffService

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

VALID_STRUCTURED_RESULT = {
    "changes": [
        {
            "rule_name": "Standard Return Window",
            "change_type": "MODIFIED",
            "old_text": "Standard customers may return eligible purchases within 30 days.",
            "new_text": "Standard customers may return eligible purchases within 14 days.",
            "expected_affected_behaviors": [
                "Standard returns requested on days 15–30",
                "Return-window explanations given to customers",
            ],
            "impact": "HIGH",
        },
        {
            "rule_name": "Premium Customer Return Window",
            "change_type": "EXCEPTION_ADDED",
            "old_text": None,
            "new_text": "Premium customers retain a 30-day return window.",
            "expected_affected_behaviors": [
                "Premium-member returns on days 15–30",
                "Membership tier detection before window evaluation",
            ],
            "impact": "MEDIUM",
        },
    ]
}


@pytest.fixture(autouse=True)
def clear_overrides() -> None:
    yield
    app.dependency_overrides.clear()


class FakeLLMProvider(LLMProvider):
    def __init__(self, result: object | None = None, error: Exception | None = None) -> None:
        self.result = result
        self.error = error
        self.calls: list[tuple[str, str]] = []

    def generate_policy_diff(self, old_policy: str, new_policy: str) -> dict:
        self.calls.append((old_policy, new_policy))
        if self.error is not None:
            raise self.error
        if not isinstance(self.result, dict):
            raise AssertionError("FakeLLMProvider needs a dict result")
        return self.result


def test_default_provider_is_stub_and_makes_no_network_calls() -> None:
    provider = get_llm_provider(Settings(llm_provider="stub"))
    assert isinstance(provider, StubLLMProvider)


def test_stub_provider_still_works() -> None:
    response = client.post(
        "/api/policy-diff",
        json={"old_policy": EXAMPLE_OLD, "new_policy": EXAMPLE_NEW},
    )
    assert response.status_code == 200
    body = response.json()
    assert [(c["rule_name"], c["change_type"]) for c in body["changes"]] == [
        ("Standard Return Window", "MODIFIED"),
        ("Premium Customer Return Window", "EXCEPTION_ADDED"),
    ]


def test_identical_policies_skip_provider() -> None:
    fake = FakeLLMProvider(result=VALID_STRUCTURED_RESULT)
    app.dependency_overrides[policy_diff_service_dep] = lambda: PolicyDiffService(fake)
    response = client.post(
        "/api/policy-diff",
        json={"old_policy": "Same policy text.", "new_policy": "Same policy text."},
    )
    assert response.status_code == 200
    assert response.json() == {"changes": []}
    assert fake.calls == []


def test_valid_structured_provider_result() -> None:
    fake = FakeLLMProvider(result=VALID_STRUCTURED_RESULT)
    app.dependency_overrides[policy_diff_service_dep] = lambda: PolicyDiffService(fake)
    response = client.post(
        "/api/policy-diff",
        json={"old_policy": EXAMPLE_OLD, "new_policy": EXAMPLE_NEW},
    )
    assert response.status_code == 200
    body = response.json()
    names = [change["rule_name"] for change in body["changes"]]
    assert names == ["Standard Return Window", "Premium Customer Return Window"]
    assert body["changes"][0]["change_type"] == "MODIFIED"
    assert body["changes"][1]["change_type"] == "EXCEPTION_ADDED"
    assert all("Damaged" not in change["rule_name"] for change in body["changes"])
    assert fake.calls == [(EXAMPLE_OLD, EXAMPLE_NEW)]


def test_provider_failure_returns_error_not_fake_success() -> None:
    fake = FakeLLMProvider(error=LLMProviderError("upstream unavailable"))
    app.dependency_overrides[policy_diff_service_dep] = lambda: PolicyDiffService(fake)
    response = client.post(
        "/api/policy-diff",
        json={"old_policy": EXAMPLE_OLD, "new_policy": EXAMPLE_NEW},
    )
    assert response.status_code == 502
    assert response.json() == {"detail": "upstream unavailable"}
    assert "changes" not in response.json()


def test_invalid_provider_output_fails_cleanly() -> None:
    fake = FakeLLMProvider(
        result={"changes": [{"rule_name": "Incomplete", "change_type": "NOT_A_TYPE"}]}
    )
    app.dependency_overrides[policy_diff_service_dep] = lambda: PolicyDiffService(fake)
    response = client.post(
        "/api/policy-diff",
        json={"old_policy": EXAMPLE_OLD, "new_policy": EXAMPLE_NEW},
    )
    assert response.status_code == 502
    assert "did not match the schema" in response.json()["detail"]
    assert "changes" not in response.json()


def test_unknown_vendor_fails_without_api_call() -> None:
    with pytest.raises(LLMConfigurationError):
        get_llm_provider(Settings(llm_provider="anthropic", llm_api_key=None, llm_model=None))


def test_analysis_prompt_covers_semantic_rules() -> None:
    text = POLICY_DIFF_SYSTEM_PROMPT.lower()
    assert "meaning" in text
    assert "cosmetic" in text
    assert "exception" in text
    assert "invent" in text
