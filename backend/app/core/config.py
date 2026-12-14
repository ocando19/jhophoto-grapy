"""Configuración centralizada de la aplicación mediante Pydantic Settings."""

from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Ruta absoluta hacia backend/.env independiente del directorio de ejecución
BASE_DIR = Path(__file__).resolve().parent.parent.parent
ENV_FILE_PATH = BASE_DIR / ".env"


class Settings(BaseSettings):
    """Variables de entorno y configuración de la aplicación."""

    APP_NAME: str = "JhoPhoto-Grapy API"
    APP_VERSION: str = "1.0.0"

    # Base de datos PostgreSQL
    DATABASE_URL: str

    # Seguridad y JWT
    SECRET_KEY: str
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440

    # Supabase Storage / API
    SUPABASE_URL: str = ""
    SUPABASE_SERVICE_KEY: str = ""

    # Cloudflare Turnstile
    CLOUDFLARE_TURNSTILE_SECRET: str = ""

    # CORS
    FRONTEND_URL: str = "http://localhost:3000"

    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE_PATH),
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    @field_validator("DATABASE_URL")
    @classmethod
    def validate_database_url(cls, value: str) -> str:
        """Valida que DATABASE_URL esté configurada y use esquema PostgreSQL."""
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("DATABASE_URL no puede estar vacío.")
        if not cleaned.startswith(("postgresql://", "postgresql+psycopg2://")):
            raise ValueError("DATABASE_URL debe corresponder a una conexión PostgreSQL.")
        return cleaned

    @field_validator("SECRET_KEY")
    @classmethod
    def validate_secret_key(cls, value: str) -> str:
        """Valida que SECRET_KEY tenga una longitud mínima segura."""
        cleaned = value.strip()
        if len(cleaned) < 32:
            raise ValueError("SECRET_KEY debe tener al menos 32 caracteres.")
        return cleaned

    @property
    def cors_origins(self) -> list[str]:
        """Devuelve la lista normalizada de orígenes permitidos para CORS."""
        return [
            origin.strip().rstrip("/")
            for origin in self.FRONTEND_URL.split(",")
            if origin.strip()
        ]


@lru_cache
def get_settings() -> Settings:
    """Retorna la instancia cacheada de configuración."""
    return Settings()


settings = get_settings()
