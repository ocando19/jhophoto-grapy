"""Utilidades de seguridad: Argon2id, JWT y verificación Cloudflare Turnstile."""

import logging
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from fastapi import HTTPException, status
from jose import JWTError, jwt

from app.core.config import settings

logger = logging.getLogger(__name__)

CLOUDFLARE_TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"

# PasswordHasher utiliza Argon2id por defecto con parámetros recomendados por OWASP
_password_hasher = PasswordHasher()


def hash_password(password: str) -> str:
    """Genera un hash seguro con Argon2id para una contraseña en texto plano."""
    if not password:
        raise ValueError("La contraseña no puede estar vacía.")
    return _password_hasher.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verifica una contraseña en texto plano contra su hash Argon2."""
    if not plain_password or not hashed_password:
        return False
    try:
        return _password_hasher.verify(hashed_password, plain_password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def password_needs_rehash(hashed_password: str) -> bool:
    """Indica si el hash almacenado requiere rehash tras cambios de parámetros."""
    try:
        return _password_hasher.check_needs_rehash(hashed_password)
    except InvalidHashError:
        return True


def create_access_token(
    subject: str | int,
    expires_delta: timedelta | None = None,
    extra_claims: dict[str, Any] | None = None,
) -> str:
    """Crea un token JWT firmado con expiración en UTC."""
    now = datetime.now(timezone.utc)
    expire = now + (
        expires_delta
        if expires_delta is not None
        else timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )

    payload: dict[str, Any] = {
        "sub": str(subject),
        "iat": now,
        "exp": expire,
        "type": "access",
    }
    if extra_claims:
        for key, value in extra_claims.items():
            if key not in {"sub", "iat", "exp", "type"}:
                payload[key] = value

    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def decode_access_token(token: str) -> dict[str, Any]:
    """Decodifica y valida un token JWT; lanza HTTP 401 si es inválido o expiró."""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Token de autenticación inválido o expirado.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if not token:
        raise credentials_exception

    try:
        payload = jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[settings.ALGORITHM],
        )
    except JWTError as exc:
        raise credentials_exception from exc

    if not payload.get("sub") or payload.get("type") != "access":
        raise credentials_exception

    return payload


async def verify_turnstile_token(token: str, remote_ip: str | None = None) -> bool:
    """Valida un token de Cloudflare Turnstile contra el endpoint oficial siteverify."""
    if not token or not token.strip():
        return False

    secret = settings.CLOUDFLARE_TURNSTILE_SECRET.strip()
    if not secret:
        logger.error("CLOUDFLARE_TURNSTILE_SECRET no está configurado.")
        return False

    payload: dict[str, str] = {
        "secret": secret,
        "response": token.strip(),
    }
    if remote_ip:
        payload["remoteip"] = remote_ip

    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            response = await client.post(CLOUDFLARE_TURNSTILE_VERIFY_URL, data=payload)
            response.raise_for_status()
            data = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("Error validando Cloudflare Turnstile: %s", exc)
        return False

    return bool(data.get("success", False))
