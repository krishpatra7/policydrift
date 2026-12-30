"""LLM provider exceptions and interface."""

from abc import ABC, abstractmethod

from app.models.policy import PolicyChange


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


class LLMUnsupportedInputError(LLMServiceError):
    """The provider cannot analyze this input and refuses to guess."""

    status_code = 422


class LLMProvider(ABC):
    """Compare two policies and return structured JSON (not prose).

    Concrete vendors implement `generate_policy_diff`. Validation against
    PolicyDiffResponse happens in PolicyDiffService, not in API routes.
    """

    @abstractmethod
    def generate_policy_diff(self, old_policy: str, new_policy: str) -> dict:
        """Return a dict shaped like PolicyDiffResponse: ``{"changes": [...]}``."""
        raise NotImplementedError

    def generate_test_cases(
        self, old_policy: str, new_policy: str, changes: list[PolicyChange]
    ) -> dict:
        """Return a dict shaped like TestCaseGenerationResponse: ``{"test_cases": [...]}``.

        Not abstract: existing fake providers used only for policy-diff tests
        should not be forced to implement this. Concrete vendor providers that
        support test-case generation override it.
        """
        raise NotImplementedError(
            f"{type(self).__name__} does not implement generate_test_cases."
        )

    def execute_policy_scenario(self, policy: str, scenario: str) -> dict:
        """Return a dict shaped like PolicyExecutionResult: decision/explanation/
        policy_evidence, grounded only in the supplied policy text.

        Not abstract: existing fake providers used only for earlier phases
        should not be forced to implement this. Concrete vendor providers that
        support test execution override it.
        """
        raise NotImplementedError(
            f"{type(self).__name__} does not implement execute_policy_scenario."
        )
