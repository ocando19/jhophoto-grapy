"""Modelos ORM del esquema 'seguridad': roles, usuarios y bitácora de auditoría."""

from datetime import datetime
from enum import Enum
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, Enum as SAEnum, ForeignKey, String, Text, func, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import AuditoriaMixin, Base, utc_now

if TYPE_CHECKING:
    from app.models.estudio import Notificacion, SesionFotografica


def _enum_values(enum_cls: type[Enum]) -> list[str]:
    return [member.value for member in enum_cls]


class RolNombre(str, Enum):
    """Roles válidos dentro del sistema."""

    ADMIN = "admin"
    CLIENTE = "cliente"


class IdiomaEnum(str, Enum):
    """Idiomas soportados por la interfaz de usuario."""

    ES = "es"
    EN = "en"


class TemaEnum(str, Enum):
    """Temas visuales disponibles para el usuario."""

    DARK = "dark"
    LIGHT = "light"


class Rol(AuditoriaMixin, Base):
    """Catálogo de roles de acceso del sistema."""

    __tablename__ = "roles"
    __table_args__ = {"schema": "seguridad"}

    nombre: Mapped[RolNombre] = mapped_column(
        SAEnum(
            RolNombre,
            name="rol_nombre_enum",
            native_enum=False,
            values_callable=_enum_values,
            length=20,
        ),
        unique=True,
        nullable=False,
        index=True,
    )
    descripcion: Mapped[str | None] = mapped_column(String(255), nullable=True)

    usuarios: Mapped[list["Usuario"]] = relationship(back_populates="rol")


class Usuario(AuditoriaMixin, Base):
    """Cuentas de usuario (administradores y clientes) con soporte OAuth Google."""

    __tablename__ = "usuarios"
    __table_args__ = {"schema": "seguridad"}

    correo: Mapped[str] = mapped_column(
        String(255),
        unique=True,
        nullable=False,
        index=True,
    )
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    google_id: Mapped[str | None] = mapped_column(
        String(255),
        unique=True,
        nullable=True,
        index=True,
    )
    nombre: Mapped[str] = mapped_column(String(150), nullable=False)
    telefono: Mapped[str | None] = mapped_column(String(30), nullable=True)
    avatar_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    idioma: Mapped[IdiomaEnum] = mapped_column(
        SAEnum(
            IdiomaEnum,
            name="idioma_enum",
            native_enum=False,
            values_callable=_enum_values,
            length=5,
        ),
        default=IdiomaEnum.ES,
        server_default=text("'es'"),
        nullable=False,
    )
    tema: Mapped[TemaEnum] = mapped_column(
        SAEnum(
            TemaEnum,
            name="tema_enum",
            native_enum=False,
            values_callable=_enum_values,
            length=10,
        ),
        default=TemaEnum.DARK,
        server_default=text("'dark'"),
        nullable=False,
    )
    rol_id: Mapped[int] = mapped_column(
        ForeignKey("seguridad.roles.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    rol: Mapped["Rol"] = relationship(back_populates="usuarios")
    bitacoras: Mapped[list["Bitacora"]] = relationship(back_populates="usuario")
    sesiones: Mapped[list["SesionFotografica"]] = relationship(back_populates="cliente")
    notificaciones: Mapped[list["Notificacion"]] = relationship(
        back_populates="usuario",
        cascade="all, delete-orphan",
    )


class Bitacora(AuditoriaMixin, Base):
    """Registro de eventos de seguridad y acciones realizadas por los usuarios."""

    __tablename__ = "bitacoras"
    __table_args__ = {"schema": "seguridad"}

    usuario_id: Mapped[int | None] = mapped_column(
        ForeignKey("seguridad.usuarios.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    accion: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    modulo: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    detalle: Mapped[str | None] = mapped_column(Text, nullable=True)
    ip: Mapped[str | None] = mapped_column(String(45), nullable=True)
    fecha: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        server_default=func.now(),
        nullable=False,
        index=True,
    )

    usuario: Mapped["Usuario | None"] = relationship(back_populates="bitacoras")
