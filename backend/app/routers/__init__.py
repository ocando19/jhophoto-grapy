"""Enrutadores HTTP de la API FastAPI."""

from app.routers.auth import (
    get_current_user,
    get_optional_current_user,
    require_admin,
    router as auth_router,
)
from app.routers.catalogo import router as catalogo_router
from app.routers.chatbot import router as chatbot_router
from app.routers.pagos_reportes import router as pagos_reportes_router
from app.routers.sesiones import router as sesiones_router

__all__ = [
    "auth_router",
    "catalogo_router",
    "sesiones_router",
    "pagos_reportes_router",
    "chatbot_router",
    "get_current_user",
    "get_optional_current_user",
    "require_admin",
]
