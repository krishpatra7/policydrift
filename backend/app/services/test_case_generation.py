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
from app.models.test_case import TestCase, TestCaseGenerationResponse
from app.services.policy_diff import PolicyDiffService

logger = logging.getLogger(__name__)


class TestCaseGenerationService:
    """Generates AFFECTED/INVARIANT eval test cases from a policy pair.

    Runs the semantic policy diff first so the provider gets grounded change
    context, then asks the same provider to generate test cases from it.
    Routes must not call an LLM directly.
    """

    __test__ = False  # not a pytest test class, just named "Test..."

    def __init__(self, provider: LLMProvider, diff_service: PolicyDiffService) -> None:
        self.provider = provider
        self.diff_service = diff_service

    def generate(self, old_policy: str, new_policy: str) -> list[TestCase]:
        changes = self.diff_service.diff(old_policy, new_policy)

        try:
            raw = self.provider.generate_test_cases(old_policy, new_policy, changes)
        except LLMServiceError:
            logger.warning("LLM provider failed without returning a result")
            raise
        except Exception as exc:
            logger.exception("LLM provider raised an unexpected error")
            raise LLMProviderError("The test-case generation model provider failed.") from exc

        return self._validate_output(raw)

    def _validate_output(self, raw: object) -> list[TestCase]:
        try:
            parsed = TestCaseGenerationResponse.model_validate(raw)
        except ValidationError as exc:
            logger.warning("Invalid test-case provider output: %s", exc)
            raise LLMOutputValidationError(
                "The test-case generation model returned data that did not match the schema."
            ) from exc
        return parsed.test_cases


def get_test_case_generation_service(
    settings: Settings | None = None,
) -> TestCaseGenerationService:
    resolved = settings or get_settings()
    provider = get_llm_provider(resolved)
    return TestCaseGenerationService(provider, PolicyDiffService(provider))
