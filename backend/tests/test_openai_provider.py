"""OpenAIProvider tests. A fake client stands in for the SDK client so no
network call is ever made here.
"""

from dataclasses import dataclass

import pytest
from openai import OpenAIError

from app.core.config import Settings
from app.llm.base import LLMConfigurationError, LLMOutputValidationError, LLMProviderError
from app.llm.openai_provider import OpenAIProvider
from app.llm.provider import get_llm_provider
from app.models.decision import Decision
from app.models.execution import PolicyExecutionResult
from app.models.policy import ChangeType, ImpactLevel, PolicyChange, PolicyDiffResponse
from app.models.test_case import TestCase, TestCaseGenerationResponse, TestCaseType

OLD_POLICY = "Standard customers may return eligible purchases within 30 days."
NEW_POLICY = "Standard customers may return eligible purchases within 14 days."


@dataclass
class FakeParsedResponse:
    output_parsed: object


class FakeResponses:
    def __init__(self, result: object) -> None:
        self.result = result
        self.calls: list[dict] = []

    def parse(self, **kwargs):
        self.calls.append(kwargs)
        if isinstance(self.result, Exception):
            raise self.result
        return FakeParsedResponse(output_parsed=self.result)


class FakeOpenAIClient:
    def __init__(self, result: object) -> None:
        self.responses = FakeResponses(result)


def test_factory_builds_openai_provider_with_valid_config() -> None:
    provider = get_llm_provider(
        Settings(llm_provider="openai", llm_api_key="sk-fake", llm_model="gpt-4o-mini")
    )
    assert isinstance(provider, OpenAIProvider)
    assert provider.model == "gpt-4o-mini"


def test_factory_rejects_openai_without_api_key() -> None:
    with pytest.raises(LLMConfigurationError):
        get_llm_provider(Settings(llm_provider="openai", llm_api_key=None, llm_model="gpt-4o-mini"))


def test_factory_rejects_openai_without_model() -> None:
    with pytest.raises(LLMConfigurationError):
        get_llm_provider(Settings(llm_provider="openai", llm_api_key="sk-fake", llm_model=None))


def test_openai_provider_returns_structured_result_via_fake_client() -> None:
    parsed = PolicyDiffResponse(
        changes=[
            PolicyChange(
                rule_name="Standard Return Window",
                change_type=ChangeType.MODIFIED,
                old_text=OLD_POLICY,
                new_text=NEW_POLICY,
                expected_affected_behaviors=["Returns requested on days 15-30"],
                impact=ImpactLevel.HIGH,
            )
        ]
    )
    fake_client = FakeOpenAIClient(result=parsed)
    provider = OpenAIProvider(api_key="sk-fake", model="gpt-4o-mini", client=fake_client)

    result = provider.generate_policy_diff(OLD_POLICY, NEW_POLICY)

    assert result == parsed.model_dump()
    assert fake_client.responses.calls[0]["model"] == "gpt-4o-mini"
    assert fake_client.responses.calls[0]["text_format"] is PolicyDiffResponse


def test_openai_provider_raises_on_sdk_error_not_fake_success() -> None:
    fake_client = FakeOpenAIClient(result=OpenAIError("upstream failure"))
    provider = OpenAIProvider(api_key="sk-fake", model="gpt-4o-mini", client=fake_client)

    with pytest.raises(LLMProviderError):
        provider.generate_policy_diff(OLD_POLICY, NEW_POLICY)


def test_openai_provider_raises_when_output_not_parsed() -> None:
    fake_client = FakeOpenAIClient(result=None)
    provider = OpenAIProvider(api_key="sk-fake", model="gpt-4o-mini", client=fake_client)

    with pytest.raises(LLMOutputValidationError):
        provider.generate_policy_diff(OLD_POLICY, NEW_POLICY)


def test_openai_provider_generates_test_cases_via_fake_client() -> None:
    parsed = TestCaseGenerationResponse(
        test_cases=[
            TestCase(
                id="affected-1",
                test_type=TestCaseType.AFFECTED,
                title="Standard customer return on day 20",
                scenario="A standard customer requests a return on day 20 after delivery.",
                source_rule="Standard Return Window",
                expected_old_behavior="Return is allowed.",
                expected_new_behavior="Return is denied.",
                expected_old_decision=Decision.ALLOW,
                expected_new_decision=Decision.DENY,
                rationale="The standard return window was shortened.",
            )
        ]
    )
    fake_client = FakeOpenAIClient(result=parsed)
    provider = OpenAIProvider(api_key="sk-fake", model="gpt-4o-mini", client=fake_client)
    change = PolicyChange(
        rule_name="Standard Return Window",
        change_type=ChangeType.MODIFIED,
        old_text=OLD_POLICY,
        new_text=NEW_POLICY,
        expected_affected_behaviors=[],
        impact=ImpactLevel.HIGH,
    )

    result = provider.generate_test_cases(OLD_POLICY, NEW_POLICY, changes=[change])

    assert result == parsed.model_dump()
    assert fake_client.responses.calls[0]["model"] == "gpt-4o-mini"
    assert fake_client.responses.calls[0]["text_format"] is TestCaseGenerationResponse


def test_openai_provider_test_cases_raises_on_sdk_error() -> None:
    fake_client = FakeOpenAIClient(result=OpenAIError("upstream failure"))
    provider = OpenAIProvider(api_key="sk-fake", model="gpt-4o-mini", client=fake_client)

    with pytest.raises(LLMProviderError):
        provider.generate_test_cases(OLD_POLICY, NEW_POLICY, changes=[])


def test_openai_provider_test_cases_raises_when_output_not_parsed() -> None:
    fake_client = FakeOpenAIClient(result=None)
    provider = OpenAIProvider(api_key="sk-fake", model="gpt-4o-mini", client=fake_client)

    with pytest.raises(LLMOutputValidationError):
        provider.generate_test_cases(OLD_POLICY, NEW_POLICY, changes=[])


def test_openai_provider_executes_policy_scenario_via_fake_client() -> None:
    parsed = PolicyExecutionResult(
        decision=Decision.ALLOW,
        explanation="The scenario falls within the stated return window.",
        policy_evidence=OLD_POLICY,
    )
    fake_client = FakeOpenAIClient(result=parsed)
    provider = OpenAIProvider(api_key="sk-fake", model="gpt-4o-mini", client=fake_client)

    result = provider.execute_policy_scenario(
        OLD_POLICY, "A standard customer requests a return on day 20 after delivery."
    )

    assert result == parsed.model_dump()
    assert fake_client.responses.calls[0]["model"] == "gpt-4o-mini"
    assert fake_client.responses.calls[0]["text_format"] is PolicyExecutionResult


def test_openai_provider_execute_policy_scenario_raises_on_sdk_error() -> None:
    fake_client = FakeOpenAIClient(result=OpenAIError("upstream failure"))
    provider = OpenAIProvider(api_key="sk-fake", model="gpt-4o-mini", client=fake_client)

    with pytest.raises(LLMProviderError):
        provider.execute_policy_scenario(OLD_POLICY, "some scenario")


def test_openai_provider_execute_policy_scenario_raises_when_output_not_parsed() -> None:
    fake_client = FakeOpenAIClient(result=None)
    provider = OpenAIProvider(api_key="sk-fake", model="gpt-4o-mini", client=fake_client)

    with pytest.raises(LLMOutputValidationError):
        provider.execute_policy_scenario(OLD_POLICY, "some scenario")
