"""Punto de entrada principal de la aplicación FastAPI."""

from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

import app.models  # noqa: F401 - Registra todos los modelos en Base.metadata
from app.core.config import settings
from app.core.database import Base, engine, get_db

REQUIRED_SCHEMAS = ("seguridad", "estudio")


def init_database() -> None:
    """Crea los esquemas requeridos en PostgreSQL y genera las tablas faltantes."""
    with engine.begin() as connection:
        for schema_name in REQUIRED_SCHEMAS:
            connection.execute(text(f"CREATE SCHEMA IF NOT EXISTS {schema_name}"))

    Base.metadata.create_all(bind=engine)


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
