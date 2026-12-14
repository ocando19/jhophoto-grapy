"""Configuración del motor SQLAlchemy 2.0, sesiones y clase base declarativa."""

from collections.abc import Generator
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, Integer, create_engine, func, text
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker

from app.core.config import settings


def utc_now() -> datetime:
    """Retorna la fecha y hora actual en UTC con información de zona horaria."""
    return datetime.now(timezone.utc)


engine = create_engine(
    settings.DATABASE_URL,
    pool_pre_ping=True,
    pool_recycle=300,
    pool_size=5,
    max_overflow=10,
    future=True,
)

SessionLocal = sessionmaker(
    bind=engine,
    class_=Session,
    autocommit=False,
    autoflush=False,
    expire_on_commit=False,
)


class Base(DeclarativeBase):
    """Clase base declarativa para todos los modelos SQLAlchemy."""


class AuditoriaMixin:
    """Mixin reutilizable con clave primaria, borrado lógico y marcas temporales UTC."""

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        autoincrement=True,
        index=True,
    )
    activo: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        server_default=text("true"),
        nullable=False,
        index=True,
    )
    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        server_default=func.now(),
        nullable=False,
    )
    actualizado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        onupdate=utc_now,
        server_default=func.now(),
        nullable=False,
    )
    eliminado_en: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        default=None,
        nullable=True,
    )

    def marcar_eliminado(self) -> None:
        """Aplica borrado lógico estableciendo activo=False y fecha de eliminación UTC."""
        ahora = utc_now()
        self.activo = False
        self.eliminado_en = ahora
        self.actualizado_en = ahora


def get_db() -> Generator[Session, None, None]:
    """Dependencia de FastAPI que provee una sesión de base de datos por petición."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
