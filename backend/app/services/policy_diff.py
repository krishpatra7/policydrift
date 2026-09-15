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
from app.llm.stub import StubLLMProvider
from app.models.policy import PolicyChange, PolicyDiffResponse

logger = logging.getLogger(__name__)


class PolicyDiffService:
    """Orchestrates policy comparison. Routes must not call an LLM directly."""

    def __init__(self, provider: LLMProvider) -> None:
        self.provider = provider

    def diff(self, old_policy: str, new_policy: str) -> list[PolicyChange]:
        if old_policy == new_policy:
            return []

        try:
            raw = self.provider.generate_policy_diff(old_policy, new_policy)
        except LLMServiceError:
            logger.warning("LLM provider failed without returning a result")
            raise
        except Exception as exc:
            logger.exception("LLM provider raised an unexpected error")
            raise LLMProviderError("The policy-diff model provider failed.") from exc

        return self._validate_output(raw)

    def _validate_output(self, raw: object) -> list[PolicyChange]:
        try:
            parsed = PolicyDiffResponse.model_validate(raw)
        except ValidationError as exc:
            logger.warning("Invalid policy-diff provider output: %s", exc)
            raise LLMOutputValidationError(
                "The policy-diff model returned data that did not match the schema."
            ) from exc
        return parsed.changes


class StubPolicyDiffService(PolicyDiffService):
    """Backward-compatible wrapper around the stub LLM provider."""

    def __init__(self) -> None:
        super().__init__(StubLLMProvider())


def get_policy_diff_service(settings: Settings | None = None) -> PolicyDiffService:
    resolved = settings or get_settings()
    return PolicyDiffService(get_llm_provider(resolved))
