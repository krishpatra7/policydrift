"""LLM provider factory. Stub needs no config; openai needs an API key and model."""

from app.core.config import Settings, get_settings
from app.llm.base import LLMConfigurationError, LLMProvider
from app.llm.openai_provider import OpenAIProvider
from app.llm.stub import StubLLMProvider


def get_llm_provider(settings: Settings | None = None) -> LLMProvider:
    resolved = settings or get_settings()
    name = resolved.llm_provider.strip().lower()
    if name in {"", "stub"}:
        return StubLLMProvider()
    if name == "openai":
        if not resolved.llm_api_key:
            raise LLMConfigurationError(
                "LLM_API_KEY is required when LLM_PROVIDER=openai."
            )
        if not resolved.llm_model:
            raise LLMConfigurationError(
                "LLM_MODEL is required when LLM_PROVIDER=openai."
            )
        return OpenAIProvider(api_key=resolved.llm_api_key, model=resolved.llm_model)
    raise LLMConfigurationError(
        f"LLM provider '{resolved.llm_provider}' is not connected yet. "
        "Set LLM_PROVIDER=stub or LLM_PROVIDER=openai."
    )
