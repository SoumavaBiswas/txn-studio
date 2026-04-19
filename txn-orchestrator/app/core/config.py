from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # App
    APP_NAME: str = "txn-orchestrator"
    ENV: str = "development"
    DEBUG: bool = True

    # Server
    HOST: str = "0.0.0.0"
    PORT: int = 8000

    # Anthropic
    ANTHROPIC_API_KEY: str
    ANTHROPIC_MODEL: str = "claude-sonnet-4-6"

    # Database
    DATABASE_URL: str = "postgresql+asyncpg://app:app@localhost:5432/txn"

    # LLM
    LLM_MAX_TOKENS: int = 300
    LLM_TEMPERATURE: float = 0.0

    # Logging
    LOG_LEVEL: str = "INFO"

    # Feature flags
    ENABLE_VALIDATION: bool = True

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()