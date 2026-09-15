import logging

from pydantic import ValidationError

from app.core.config import Settings, get_settings
from app.llm.base import (
    LLMOutputValidationError,
    LLMProvider,
    LLMProviderError,
    LLMServiceError,
)
from app.llm.provider import get_llm_provider
from app.models.execution import PolicyExecutionResult, TestExecutionResult
from app.models.test_case import TestCase

logger = logging.getLogger(__name__)


class TestExecutionService:
    """Runs each supplied test case's scenario against the old and new policy
    text and returns the observed decision under each version.

    Does not regenerate test cases and does not classify regressions — that is
    Phase 5's job. Routes must not call an LLM directly.
    """

    __test__ = False  # not a pytest test class, just named "Test..."

    def __init__(self, provider: LLMProvider) -> None:
        self.provider = provider

    def execute(
        self, old_policy: str, new_policy: str, test_cases: list[TestCase]
    ) -> list[TestExecutionResult]:
        return [
            TestExecutionResult(
                test_case_id=test_case.id,
                old_policy_result=self._run(old_policy, test_case.scenario),
                new_policy_result=self._run(new_policy, test_case.scenario),
            )
            for test_case in test_cases
        ]

    def _run(self, policy: str, scenario: str) -> PolicyExecutionResult:
        try:
            raw = self.provider.execute_policy_scenario(policy, scenario)
        except LLMServiceError:
            logger.warning("LLM provider failed without returning a result")
            raise
        except Exception as exc:
            logger.exception("LLM provider raised an unexpected error")
            raise LLMProviderError("The policy-execution model provider failed.") from exc

        return self._validate_output(raw)

    def _validate_output(self, raw: object) -> PolicyExecutionResult:
        try:
            return PolicyExecutionResult.model_validate(raw)
        except ValidationError as exc:
            logger.warning("Invalid policy-execution provider output: %s", exc)
            raise LLMOutputValidationError(
                "The policy-execution model returned data that did not match the schema."
            ) from exc


def get_test_execution_service(settings: Settings | None = None) -> TestExecutionService:
    resolved = settings or get_settings()
    return TestExecutionService(get_llm_provider(resolved))
