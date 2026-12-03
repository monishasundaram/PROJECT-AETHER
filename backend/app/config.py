from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuration, read from AETHER_* environment variables or backend/.env."""

    model_config = SettingsConfigDict(env_file=".env", env_prefix="AETHER_", extra="ignore")

    database_url: str = "sqlite:///./aether.db"
       cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173", "app://aether"]
    # Creates missing tables at startup. Fine for development; use migrations for production.
    auto_create_tables: bool = True
    max_workspaces_per_user: int = Field(default=50, ge=1)
    max_body_bytes: int = Field(default=262_144, ge=1024)
    app_version: str = "0.1.0"