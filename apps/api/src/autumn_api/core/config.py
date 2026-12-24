"""Application configuration."""

from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings for the Autumn API."""

    model_config = SettingsConfigDict(
        env_prefix="AUTUMN_",
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Autumn API"
    app_version: str = "0.1.0"
    environment: Literal["development", "test", "production"] = "development"
    database_url: str = "sqlite+aiosqlite:///./data/autumn.db"
    models_dir: str = "models"
    max_pdf_bytes: int = 5 * 1024 * 1024
    extractive_threshold_tokens: int = 500
    extractive_target_tokens: int = 500
    max_input_tokens: int = 25_000
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]


@lru_cache
def get_settings() -> Settings:
    """Return cached settings instance."""
    return Settings()
