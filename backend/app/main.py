"""Punto de entrada principal de la aplicación FastAPI."""

from contextlib import asynccontextmanager
from decimal import Decimal

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

import app.models  # noqa: F401 - Registra todos los modelos en Base.metadata
from app.core.config import settings
from app.core.database import Base, SessionLocal, engine, get_db
from app.models.estudio import TasaCambio
from app.models.seguridad import Rol, RolNombre
from app.routers.auth import router as auth_router
from app.routers.catalogo import router as catalogo_router
from app.routers.chatbot import router as chatbot_router
from app.routers.pagos_reportes import router as pagos_reportes_router
from app.routers.sesiones import router as sesiones_router

REQUIRED_SCHEMAS = ("seguridad", "estudio")


def seed_initial_data() -> None:
    """Inserta roles base (admin/cliente) y una tasa de cambio inicial si no existen."""
    default_roles = (
        (RolNombre.ADMIN, "Administrador del estudio fotográfico"),
        (RolNombre.CLIENTE, "Cliente del estudio fotográfico"),
    )
    with SessionLocal() as db:
        for role_name, description in default_roles:
            existing_role = db.scalar(select(Rol).where(Rol.nombre == role_name))
            if existing_role is None:
                db.add(Rol(nombre=role_name, descripcion=description))

        has_exchange_rate = db.scalar(select(TasaCambio.id).limit(1))
        if has_exchange_rate is None:
            db.add(TasaCambio(valor_bs_por_usd=Decimal("1.0000"), activa=True))

        db.commit()


def init_database() -> None:
    """Crea los esquemas requeridos en PostgreSQL, genera tablas y siembra datos iniciales."""
    with engine.begin() as connection:
        for schema_name in REQUIRED_SCHEMAS:
            connection.execute(text(f"CREATE SCHEMA IF NOT EXISTS {schema_name}"))

    Base.metadata.create_all(bind=engine)
    seed_initial_data()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Inicializa recursos al arrancar la aplicación y libera conexiones al cerrar."""
    init_database()
    yield
    engine.dispose()


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(catalogo_router)
app.include_router(sesiones_router)
app.include_router(pagos_reportes_router)
app.include_router(chatbot_router)


@app.get("/health", tags=["Salud"])
def health_check(db: Session = Depends(get_db)) -> dict[str, str]:
    """Verifica que el servicio y la conexión a PostgreSQL estén operativos."""
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Base de datos no disponible.",
        ) from exc

    return {
        "status": "ok",
        "app": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "database": "connected",
    }
