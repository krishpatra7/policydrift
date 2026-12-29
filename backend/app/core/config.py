from functools import lru_cache

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings loaded from environment variables and optional .env."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        populate_by_name=True,
    )

    app_name: str = "policydrift-api"
    environment: str = "development"
    cors_origins: str = (
        "http://localhost:5173,http://127.0.0.1:5173,"
        "http://localhost:8080,http://127.0.0.1:8080"
    )
    llm_provider: str = Field(
        default="stub",
        validation_alias=AliasChoices("LLM_PROVIDER", "POLICY_DIFF_PROVIDER"),
    )
    llm_model: str | None = Field(default=None, validation_alias=AliasChoices("LLM_MODEL"))
    llm_api_key: str | None = Field(default=None, validation_alias=AliasChoices("LLM_API_KEY"))

    # Local-development default matches docker-compose.yml's postgres service.
    # Override via the DATABASE_URL env var for any other environment; never
    # put real credentials in committed files.
    database_url: str = "postgresql+psycopg://policydrift:policydrift@localhost:5432/policydrift"

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
