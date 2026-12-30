"""Run the pipeline once against the real OpenAI API and save the evidence.

This makes real, billed calls, so it refuses to start without --confirm-billed.
It reads LLM_MODEL and LLM_API_KEY from backend/.env (LLM_PROVIDER is ignored),
uses one bundled example, and stops at a hard call limit. A result file is
written only if every stage succeeds.

    cd backend
    python -m scripts.live_verification --confirm-billed

What a result shows: the live pipeline ran and returned schema-valid output.
What it does not show: accuracy. The same model writes the expected decisions
and produces the observed ones.
"""

import argparse
import json
import re
import sys
from datetime import datetime, timezone
from importlib.metadata import version
from pathlib import Path

from openai import OpenAI

from app.core.config import Settings
from app.llm.base import LLMServiceError
from app.llm.openai_provider import OpenAIProvider
from app.models.test_case import TestCase, TestCaseType
from app.services.policy_diff import PolicyDiffService
from app.services.regression_classification import RegressionClassificationService
from app.services.test_case_generation import TestCaseGenerationService
from app.services.test_execution import TestExecutionService

REPO_ROOT = Path(__file__).resolve().parents[2]
EXAMPLES_FILE = REPO_ROOT / "src" / "lib" / "examplePolicies.ts"
DEFAULT_OUTPUT = REPO_ROOT / "docs" / "verification" / "live-openai.json"
MAX_OUTPUT_TOKENS = 8000


class CallBudgetExceeded(LLMServiceError):
    pass


class MeteredClient:
    """Wraps an OpenAI client: enforces the call limit and records usage."""

    def __init__(self, client, max_calls: int) -> None:
        self._client = client
        self._max_calls = max_calls
        self.calls = 0
        self.input_tokens = 0
        self.output_tokens = 0
        self.models: set[str] = set()
        self.responses = self  # OpenAIProvider calls client.responses.parse(...)

    def parse(self, **kwargs):
        if self.calls >= self._max_calls:
            raise CallBudgetExceeded(f"Stopped at the {self._max_calls}-call limit.")
        self.calls += 1
        response = self._client.responses.parse(max_output_tokens=MAX_OUTPUT_TOKENS, **kwargs)
        self.models.add(response.model)
        if response.usage:
            self.input_tokens += response.usage.input_tokens
            self.output_tokens += response.usage.output_tokens
        return response


class _KnownChanges:
    """Hands stage 2 the changes stage 1 already paid for."""

    def __init__(self, changes) -> None:
        self._changes = changes

    def diff(self, _old_policy: str, _new_policy: str):
        return self._changes


def load_example(key: str) -> tuple[str, str]:
    """Read a bundled policy pair ("clean" or "regression") from the frontend."""
    source = EXAMPLES_FILE.read_text(encoding="utf-8")
    old = re.search(r"const OLD_POLICY = `(.*?)`", source, re.S).group(1)
    new = re.search(rf'key: "{key}".*?newPolicy: `(.*?)`', source, re.S).group(1)
    return old, new


def select_cases(cases: list[TestCase], limit: int) -> list[TestCase]:
    """Trim to `limit` while keeping both affected and invariant cases."""
    affected = [c for c in cases if c.test_type is TestCaseType.AFFECTED]
    invariant = [c for c in cases if c.test_type is TestCaseType.INVARIANT]
    keep_affected = max(limit - len(invariant), min(len(affected), (limit + 1) // 2))
    chosen = affected[:keep_affected]
    return chosen + invariant[: limit - len(chosen)]


def run(client, model: str, example: str, max_cases: int) -> dict:
    old_policy, new_policy = load_example(example)
    # One diff, one generation, then two executions per case.
    metered = MeteredClient(client, max_calls=2 + 2 * max_cases)
    provider = OpenAIProvider(api_key="", model=model, client=metered)

    changes = PolicyDiffService(provider).diff(old_policy, new_policy)
    generated = TestCaseGenerationService(provider, _KnownChanges(changes)).generate(
        old_policy, new_policy
    )
    cases = select_cases(generated, max_cases)
    if not cases:
        raise LLMServiceError("The model generated no test cases, so there is nothing to verify.")
    executions = TestExecutionService(provider).execute(old_policy, new_policy, cases)
    regression = RegressionClassificationService().classify(cases, executions)

    return {
        "note": (
            "One live run. Shows that the pipeline works against the real API, not that "
            "its judgements are accurate: one model wrote both the expected and the "
            "observed decisions. Model output varies between runs."
        ),
        "run_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "example": example,
        "model_requested": model,
        "models_reported": sorted(metered.models),
        "openai_sdk": version("openai"),
        "api_calls": metered.calls,
        "input_tokens": metered.input_tokens,
        "output_tokens": metered.output_tokens,
        "test_cases_generated": len(generated),
        "test_cases_executed": len(cases),
        "old_policy": old_policy,
        "new_policy": new_policy,
        "policy_changes": [c.model_dump(mode="json") for c in changes],
        "test_cases": [c.model_dump(mode="json") for c in cases],
        "executions": [e.model_dump(mode="json") for e in executions],
        "regression": regression.model_dump(mode="json"),
    }


def describe_failure(exc: LLMServiceError) -> str:
    """Status and error code only: OpenAI's message can quote part of the key."""
    cause = exc.__cause__
    if cause is None:
        return exc.detail
    details = [type(cause).__name__]
    details += [str(v) for v in (getattr(cause, "status_code", None), getattr(cause, "code", None)) if v]
    return " ".join(details)


def main(argv: list[str] | None = None, client=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--confirm-billed", action="store_true", help="required: allow billed calls")
    parser.add_argument("--example", choices=["clean", "regression"], default="regression")
    parser.add_argument("--max-cases", type=int, choices=range(1, 9), default=4)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args(argv)

    if not args.confirm_billed:
        print("Refusing to make billed OpenAI calls without --confirm-billed.", file=sys.stderr)
        return 2

    settings = Settings()
    if not settings.llm_api_key or not settings.llm_model:
        print("LLM_API_KEY and LLM_MODEL must be set in backend/.env.", file=sys.stderr)
        return 2

    client = client or OpenAI(api_key=settings.llm_api_key, max_retries=1, timeout=120)
    try:
        result = run(client, settings.llm_model, args.example, args.max_cases)
    except LLMServiceError as exc:
        print(f"Live verification failed, nothing saved: {describe_failure(exc)}", file=sys.stderr)
        return 1

    text = json.dumps(result, indent=2, ensure_ascii=False) + "\n"
    if settings.llm_api_key in text:
        print("Result contained the API key, nothing saved.", file=sys.stderr)
        return 1
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(text, encoding="utf-8", newline="\n")
    summary = result["regression"]["summary"]
    print(
        f"Saved {args.output}: {result['api_calls']} calls, "
        f"{summary['passed_tests']}/{summary['total_tests']} passed, "
        f"{summary['unexpected_regressions']} regression(s)."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
