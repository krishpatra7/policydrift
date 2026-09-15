"""OpenAI provider. Uses the Responses API's structured-output parsing so
replies are validated against PolicyDiffResponse by the SDK itself, not by
parsing prose.
"""

from openai import OpenAI, OpenAIError

from app.llm.base import LLMOutputValidationError, LLMProvider, LLMProviderError
from app.llm.prompts import (
    POLICY_AGENT_SYSTEM_PROMPT,
    POLICY_DIFF_SYSTEM_PROMPT,
    TEST_CASE_SYSTEM_PROMPT,
    build_policy_agent_user_prompt,
    build_policy_diff_user_prompt,
    build_test_case_user_prompt,
)
from app.models.execution import PolicyExecutionResult
from app.models.policy import PolicyChange, PolicyDiffResponse
from app.models.test_case import TestCaseGenerationResponse


class OpenAIProvider(LLMProvider):
    """Real vendor provider. `client` is injectable so tests never touch the network."""

    def __init__(self, api_key: str, model: str, client: OpenAI | None = None) -> None:
        self.model = model
        self._client = client or OpenAI(api_key=api_key)

    def generate_policy_diff(self, old_policy: str, new_policy: str) -> dict:
        try:
            response = self._client.responses.parse(
                model=self.model,
                input=[
                    {"role": "system", "content": POLICY_DIFF_SYSTEM_PROMPT},
                    {
                        "role": "user",
                        "content": build_policy_diff_user_prompt(old_policy, new_policy),
                    },
                ],
                text_format=PolicyDiffResponse,
            )
        except OpenAIError as exc:
            raise LLMProviderError(f"OpenAI request failed: {exc}") from exc

        parsed = response.output_parsed
        if parsed is None:
            raise LLMOutputValidationError(
                "OpenAI did not return a parsed structured result "
                "(the model may have refused or returned an incomplete response)."
            )

        return parsed.model_dump()

    def execute_policy_scenario(self, policy: str, scenario: str) -> dict:
        try:
            response = self._client.responses.parse(
                model=self.model,
                input=[
                    {"role": "system", "content": POLICY_AGENT_SYSTEM_PROMPT},
                    {
                        "role": "user",
                        "content": build_policy_agent_user_prompt(policy, scenario),
                    },
                ],
                text_format=PolicyExecutionResult,
            )
        except OpenAIError as exc:
            raise LLMProviderError(f"OpenAI request failed: {exc}") from exc

        parsed = response.output_parsed
        if parsed is None:
            raise LLMOutputValidationError(
                "OpenAI did not return a parsed structured result "
                "(the model may have refused or returned an incomplete response)."
            )

        return parsed.model_dump()

    def generate_test_cases(
        self, old_policy: str, new_policy: str, changes: list[PolicyChange]
    ) -> dict:
        try:
            response = self._client.responses.parse(
                model=self.model,
                input=[
                    {"role": "system", "content": TEST_CASE_SYSTEM_PROMPT},
                    {
                        "role": "user",
                        "content": build_test_case_user_prompt(
                            old_policy,
                            new_policy,
                            [change.model_dump() for change in changes],
                        ),
                    },
                ],
                text_format=TestCaseGenerationResponse,
            )
        except OpenAIError as exc:
            raise LLMProviderError(f"OpenAI request failed: {exc}") from exc

        parsed = response.output_parsed
        if parsed is None:
            raise LLMOutputValidationError(
                "OpenAI did not return a parsed structured result "
                "(the model may have refused or returned an incomplete response)."
            )

        return parsed.model_dump()
