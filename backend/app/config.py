from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_SECRET_KEY = "dev-secret-change-me"

# backend/ — the .env file lives here. Resolve it absolutely so settings load
# no matter which directory the server was launched from.
BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """Application settings loaded from environment variables and backend/.env."""

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "Dr. Gaurav Goyal Clinic API"
    environment: str = "development"
    api_prefix: str = "/api"

    # Clinic-local timezone used for "today", reports, and date filters.
    # Timestamps are still stored as naive UTC.
    clinic_timezone: str = "Asia/Kolkata"

    # SQLite by default. Point DATABASE_URL at PostgreSQL/MySQL for production.
    database_url: str = "sqlite:///./clinic.db"

    # Comma-separated list of allowed browser origins.
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    secret_key: str = DEFAULT_SECRET_KEY
    access_token_expire_minutes: int = 480

    # The admin account is created on first startup when both values are set.
    admin_email: str = ""
    admin_password: str = ""
    admin_name: str = "Clinic Admin"

    # Optional email notifications for new appointment requests.
    clinic_email: str = ""
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from: str = ""
    smtp_use_tls: bool = True

    # Clinic details printed on WhatsApp booking receipts.
    clinic_name: str = "Dr. Gaurav Goyal Clinic"
    clinic_phone: str = "+91 89685 07514"

    # WhatsApp receipts are sent through the local Node/Baileys worker.
    whatsapp_enabled: bool = True
    whatsapp_worker_url: str = "http://127.0.0.1:8765"
    whatsapp_worker_token: str = ""
    whatsapp_timeout_seconds: float = 45.0
    whatsapp_default_country_code: str = "91"

    # Simple in-memory rate limits (per client IP).
    appointment_rate_limit: int = 10
    appointment_rate_window_seconds: int = 60
    login_rate_limit: int = 10
    login_rate_window_seconds: int = 300

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
