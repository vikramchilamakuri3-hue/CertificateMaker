"""Application settings, loaded from the environment."""
from functools import lru_cache
from typing import List

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    supabase_url: str = Field(default="", alias="SUPABASE_URL")
    supabase_anon_key: str = Field(default="", alias="SUPABASE_ANON_KEY")

    environment: str = Field(default="development", alias="ENVIRONMENT")
    log_level: str = Field(default="INFO", alias="LOG_LEVEL")
    cors_origins: str = Field(default="http://localhost:5173", alias="CORS_ORIGINS")
    public_site_url: str = Field(default="http://localhost:5173", alias="PUBLIC_SITE_URL")

    rate_limit_auth: int = Field(default=20, alias="RATE_LIMIT_AUTH")
    rate_limit_verify: int = Field(default=60, alias="RATE_LIMIT_VERIFY")
    rate_limit_default: int = Field(default=240, alias="RATE_LIMIT_DEFAULT")

    @field_validator("supabase_url")
    @classmethod
    def strip_trailing_slash(cls, value: str) -> str:
        return value.rstrip("/")

    @property
    def origins(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def is_configured(self) -> bool:
        return bool(self.supabase_url and self.supabase_anon_key and "YOUR-" not in self.supabase_url)

    @property
    def is_production(self) -> bool:
        return self.environment.lower() in {"production", "prod"}


@lru_cache
def get_settings() -> Settings:
    return Settings()
