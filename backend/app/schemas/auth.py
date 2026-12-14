"""Esquemas Pydantic para autenticación, registro y perfil de usuario."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.models.seguridad import IdiomaEnum, RolNombre, TemaEnum


class RolOut(BaseModel):
    """Representación pública de un rol del sistema."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    nombre: RolNombre
    descripcion: str | None = None


class UsuarioOut(BaseModel):
    """Representación pública de un usuario (sin exponer password_hash)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    correo: EmailStr
    nombre: str
    telefono: str | None = None
    avatar_url: str | None = None
    idioma: IdiomaEnum
    tema: TemaEnum
    activo: bool
    creado_en: datetime
    rol: RolOut


class _BaseRegistroSchema(BaseModel):
    """Campos comunes para registro de cuentas con contraseña."""

    correo: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    nombre: str = Field(..., min_length=2, max_length=150)
    telefono: str | None = Field(default=None, max_length=30)
    idioma: IdiomaEnum = IdiomaEnum.ES
    tema: TemaEnum = TemaEnum.DARK

    @field_validator("correo")
    @classmethod
    def normalize_correo(cls, value: EmailStr) -> str:
        """Normaliza el correo a minúsculas y sin espacios."""
        return str(value).strip().lower()

    @field_validator("nombre")
    @classmethod
    def validate_nombre(cls, value: str) -> str:
        """Limpia espacios y valida que el nombre no quede vacío."""
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("El nombre debe tener al menos 2 caracteres.")
        return cleaned

    @field_validator("telefono")
    @classmethod
    def normalize_telefono(cls, value: str | None) -> str | None:
        """Normaliza el teléfono opcional."""
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class RegisterClienteRequest(_BaseRegistroSchema):
    """Payload para registro público de clientes validado con Cloudflare Turnstile."""

    turnstile_token: str = Field(..., min_length=1)


class SetupAdminRequest(_BaseRegistroSchema):
    """Payload para crear la cuenta inicial de administrador."""


class LoginRequest(BaseModel):
    """Credenciales para inicio de sesión con correo y contraseña."""

    correo: EmailStr
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("correo")
    @classmethod
    def normalize_correo(cls, value: EmailStr) -> str:
        """Normaliza el correo a minúsculas."""
        return str(value).strip().lower()


class ProfileUpdateRequest(BaseModel):
    """Campos editables del perfil del usuario autenticado."""

    nombre: str | None = Field(default=None, min_length=2, max_length=150)
    telefono: str | None = Field(default=None, max_length=30)
    avatar_url: str | None = Field(default=None, max_length=500)
    idioma: IdiomaEnum | None = None
    tema: TemaEnum | None = None
    password: str | None = Field(default=None, min_length=8, max_length=128)

    @field_validator("nombre")
    @classmethod
    def validate_nombre(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("El nombre debe tener al menos 2 caracteres.")
        return cleaned

    @field_validator("telefono", "avatar_url")
    @classmethod
    def strip_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class TokenResponse(BaseModel):
    """Respuesta estándar con token JWT Bearer y datos del usuario."""

    access_token: str
    token_type: str = "bearer"
    usuario: UsuarioOut
