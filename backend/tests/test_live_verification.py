"""The live-verification script, exercised with a fake client. No network."""

import json
from types import SimpleNamespace

import pytest
from openai import OpenAIError

from app.llm.stub import StubLLMProvider
from app.models.execution import PolicyExecutionResult
from app.models.policy import PolicyDiffResponse
from app.models.test_case import TestCaseGenerationResponse
from scripts import live_verification as live

FAKE_KEY = "sk-fake-not-a-real-key"


class FakeClient:
    """Answers like the Responses API, using the stub's grounded output."""

    def __init__(self, example: str = "regression", error: Exception | None = None) -> None:
        self.old, self.new = live.load_example(example)
        self.error = error
        self.calls = 0
        self.responses = self

    def parse(self, *, input, text_format, max_output_tokens, **_):
        self.calls += 1
        if self.error:
            raise self.error
        stub = StubLLMProvider()
        changes = PolicyDiffResponse.model_validate(stub.generate_policy_diff(self.old, self.new))
        if text_format is PolicyDiffResponse:
            parsed = changes
        elif text_format is TestCaseGenerationResponse:
            parsed = TestCaseGenerationResponse.model_validate(
                stub.generate_test_cases(self.old, self.new, changes.changes)
            )
        else:
            policy, scenario = input[1]["content"].split("\n\nSCENARIO:\n")
            parsed = PolicyExecutionResult.model_validate(
                stub.execute_policy_scenario(
                    policy.removeprefix("POLICY:\n"), scenario.split("\n\n")[0]
                )
            )
        usage = SimpleNamespace(input_tokens=10, output_tokens=5)
        return SimpleNamespace(output_parsed=parsed, model="fake-model-1", usage=usage)


@pytest.fixture(autouse=True)
def fake_settings(monkeypatch) -> None:
    monkeypatch.setenv("LLM_API_KEY", FAKE_KEY)
    monkeypatch.setenv("LLM_MODEL", "fake-model")


def test_refuses_to_run_without_confirmation(tmp_path) -> None:
    client, output = FakeClient(), tmp_path / "out.json"
    assert live.main(["--output", str(output)], client=client) == 2
    assert client.calls == 0
    assert not output.exists()


def test_success_saves_evidence_without_the_key(tmp_path) -> None:
    client, output = FakeClient(), tmp_path / "out.json"
    assert live.main(["--confirm-billed", "--output", str(output)], client=client) == 0
    text = output.read_text(encoding="utf-8")
    result = json.loads(text)
    assert FAKE_KEY not in text
    assert result["api_calls"] == client.calls == 2 + 2 * 3
    assert result["input_tokens"] == 10 * client.calls
    assert result["models_reported"] == ["fake-model-1"]
    assert result["regression"]["summary"]["unexpected_regressions"] == 1


def test_max_cases_limits_spend_and_is_recorded(tmp_path) -> None:
    client, output = FakeClient(), tmp_path / "out.json"
    argv = ["--confirm-billed", "--max-cases", "2", "--output", str(output)]
    assert live.main(argv, client=client) == 0
    result = json.loads(output.read_text(encoding="utf-8"))
    assert client.calls == 2 + 2 * 2
    assert (result["test_cases_generated"], result["test_cases_executed"]) == (3, 2)
    assert {c["test_type"] for c in result["test_cases"]} == {"AFFECTED", "INVARIANT"}


def test_call_limit_is_enforced() -> None:
    metered = live.MeteredClient(FakeClient(), max_calls=0)
    with pytest.raises(live.CallBudgetExceeded):
        metered.parse()


def test_failure_saves_nothing_and_does_not_echo_the_message(tmp_path, capsys) -> None:
    client = FakeClient(error=OpenAIError(f"Incorrect API key provided: {FAKE_KEY}"))
    output = tmp_path / "out.json"
    assert live.main(["--confirm-billed", "--output", str(output)], client=client) == 1
    assert not output.exists()
    captured = capsys.readouterr()
    assert "nothing saved" in captured.err
    assert FAKE_KEY not in captured.err + captured.out
