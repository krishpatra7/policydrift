"""LLM provider exceptions and interface."""

from abc import ABC, abstractmethod


class LLMServiceError(Exception):
    """Upstream model error that should not be turned into a fake success."""

    status_code = 502

    def __init__(self, detail: str) -> None:
        self.detail = detail
        super().__init__(detail)


class LLMConfigurationError(LLMServiceError):
    status_code = 501


class LLMProviderError(LLMServiceError):
    status_code = 502


class LLMOutputValidationError(LLMServiceError):
    status_code = 502


class LLMProvider(ABC):
    """Compare two policies and return structured JSON (not prose).

    Concrete vendors implement `generate_policy_diff`. Validation against
    PolicyDiffResponse happens in PolicyDiffService, not in API routes.
    """

    @abstractmethod
    def generate_policy_diff(self, old_policy: str, new_policy: str) -> dict:
        """Return a dict shaped like PolicyDiffResponse: ``{"changes": [...]}``."""
        raise NotImplementedError
