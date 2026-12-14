"""Modelos ORM del esquema 'estudio': catálogo, sesiones, fotos, pagos y notificaciones."""

from datetime import datetime
from decimal import Decimal
from enum import Enum
from typing import TYPE_CHECKING

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Enum as SAEnum,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import AuditoriaMixin, Base, utc_now

if TYPE_CHECKING:
    from app.models.seguridad import Usuario


def _enum_values(enum_cls: type[Enum]) -> list[str]:
    return [member.value for member in enum_cls]


class EstadoSesion(str, Enum):
    """Estados del ciclo de vida de una sesión fotográfica."""

    PENDIENTE_CONFIRMACION = "pendiente_confirmacion"
    AGENDADA = "agendada"
    EN_SELECCION = "en_seleccion"
    EN_EDICION = "en_edicion"
    COMPLETADA = "completada"
    CANCELADA = "cancelada"


class TipoFoto(str, Enum):
    """Tipo de archivo fotográfico asociado a una sesión."""

    PRUEBA = "prueba"
    EDITADA = "editada"


class EstadoPago(str, Enum):
    """Estados de verificación de un pago registrado."""

    VERIFICADO = "verificado"
    PENDIENTE = "pendiente"


class TasaCambio(AuditoriaMixin, Base):
    """Histórico de tasas de cambio Bolívares por Dólar estadounidense."""

    __tablename__ = "tasas_cambio"
    __table_args__ = (
        CheckConstraint("valor_bs_por_usd > 0", name="ck_tasas_cambio_valor_positivo"),
        {"schema": "estudio"},
    )

    valor_bs_por_usd: Mapped[Decimal] = mapped_column(Numeric(14, 4), nullable=False)
    activa: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        server_default=text("true"),
        nullable=False,
        index=True,
    )
    fecha: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        server_default=func.now(),
        nullable=False,
        index=True,
    )


class Categoria(AuditoriaMixin, Base):
    """Categorías de servicios fotográficos ofrecidos por el estudio."""

    __tablename__ = "categorias"
    __table_args__ = {"schema": "estudio"}

    nombre_es: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    nombre_en: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    descripcion_es: Mapped[str | None] = mapped_column(Text, nullable=True)
    descripcion_en: Mapped[str | None] = mapped_column(Text, nullable=True)
    imagen_portada_url: Mapped[str | None] = mapped_column(String(500), nullable=True)

    paquetes: Mapped[list["Paquete"]] = relationship(back_populates="categoria")


class Paquete(AuditoriaMixin, Base):
    """Paquetes fotográficos configurables por categoría."""

    __tablename__ = "paquetes"
    __table_args__ = (
        CheckConstraint("precio_usd >= 0", name="ck_paquetes_precio_no_negativo"),
        CheckConstraint("duracion_minutos > 0", name="ck_paquetes_duracion_positiva"),
        CheckConstraint("max_personas > 0", name="ck_paquetes_max_personas_positivo"),
        CheckConstraint("fotos_incluidas >= 0", name="ck_paquetes_fotos_incluidas_no_negativo"),
        CheckConstraint(
            "precio_foto_extra_usd >= 0",
            name="ck_paquetes_precio_foto_extra_no_negativo",
        ),
        CheckConstraint(
            "porcentaje_domicilio >= 0",
            name="ck_paquetes_porcentaje_domicilio_no_negativo",
        ),
        {"schema": "estudio"},
    )

    categoria_id: Mapped[int] = mapped_column(
        ForeignKey("estudio.categorias.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    titulo_es: Mapped[str] = mapped_column(String(150), nullable=False)
    titulo_en: Mapped[str] = mapped_column(String(150), nullable=False)
    descripcion_es: Mapped[str | None] = mapped_column(Text, nullable=True)
    descripcion_en: Mapped[str | None] = mapped_column(Text, nullable=True)
    precio_usd: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    duracion_minutos: Mapped[int] = mapped_column(Integer, nullable=False)
    max_personas: Mapped[int] = mapped_column(
        Integer,
        default=1,
        server_default=text("1"),
        nullable=False,
    )
    fotos_incluidas: Mapped[int] = mapped_column(
        Integer,
        default=0,
        server_default=text("0"),
        nullable=False,
    )
    precio_foto_extra_usd: Mapped[Decimal] = mapped_column(
        Numeric(10, 2),
        default=Decimal("0.00"),
        server_default=text("0.00"),
        nullable=False,
    )
    porcentaje_domicilio: Mapped[Decimal] = mapped_column(
        Numeric(5, 2),
        default=Decimal("0.00"),
        server_default=text("0.00"),
        nullable=False,
    )
    es_promocion: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default=text("false"),
        nullable=False,
    )
    fecha_fin_promocion: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    categoria: Mapped["Categoria"] = relationship(back_populates="paquetes")
    sesiones: Mapped[list["SesionFotografica"]] = relationship(back_populates="paquete")


class Extra(AuditoriaMixin, Base):
    """Servicios o productos adicionales contratables para una sesión."""

    __tablename__ = "extras"
    __table_args__ = (
        CheckConstraint("precio_usd >= 0", name="ck_extras_precio_no_negativo"),
        {"schema": "estudio"},
    )

    nombre_es: Mapped[str] = mapped_column(String(150), nullable=False)
    nombre_en: Mapped[str] = mapped_column(String(150), nullable=False)
    descripcion_es: Mapped[str | None] = mapped_column(Text, nullable=True)
    precio_usd: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)


class SesionFotografica(AuditoriaMixin, Base):
    """Reserva y seguimiento integral de una sesión fotográfica."""

    __tablename__ = "sesiones_fotograficas"
    __table_args__ = (
        CheckConstraint("total_usd >= 0", name="ck_sesiones_total_usd_no_negativo"),
        CheckConstraint("total_bs >= 0", name="ck_sesiones_total_bs_no_negativo"),
        CheckConstraint(
            "saldo_pendiente_usd >= 0",
            name="ck_sesiones_saldo_pendiente_no_negativo",
        ),
        {"schema": "estudio"},
    )

    cliente_id: Mapped[int] = mapped_column(
        ForeignKey("seguridad.usuarios.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    paquete_id: Mapped[int] = mapped_column(
        ForeignKey("estudio.paquetes.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    codigo_sesion: Mapped[str] = mapped_column(
        String(30),
        unique=True,
        nullable=False,
        index=True,
    )
    estado: Mapped[EstadoSesion] = mapped_column(
        SAEnum(
            EstadoSesion,
            name="estado_sesion_enum",
            native_enum=False,
            values_callable=_enum_values,
            length=30,
        ),
        default=EstadoSesion.PENDIENTE_CONFIRMACION,
        server_default=text("'pendiente_confirmacion'"),
        nullable=False,
        index=True,
    )
    es_domicilio: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default=text("false"),
        nullable=False,
    )
    fecha_sesion: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        index=True,
    )
    fecha_entrega_estimada: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    total_usd: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=Decimal("0.00"),
        server_default=text("0.00"),
        nullable=False,
    )
    total_bs: Mapped[Decimal] = mapped_column(
        Numeric(16, 2),
        default=Decimal("0.00"),
        server_default=text("0.00"),
        nullable=False,
    )
    saldo_pendiente_usd: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=Decimal("0.00"),
        server_default=text("0.00"),
        nullable=False,
    )
    notas_cliente: Mapped[str | None] = mapped_column(Text, nullable=True)
    creada_por_admin: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default=text("false"),
        nullable=False,
    )

    cliente: Mapped["Usuario"] = relationship(back_populates="sesiones")
    paquete: Mapped["Paquete"] = relationship(back_populates="sesiones")
    fotos: Mapped[list["FotoSesion"]] = relationship(
        back_populates="sesion",
        cascade="all, delete-orphan",
    )
    pagos: Mapped[list["Pago"]] = relationship(
        back_populates="sesion",
        cascade="all, delete-orphan",
    )


class FotoSesion(AuditoriaMixin, Base):
    """Fotografías de prueba o editadas pertenecientes a una sesión."""

    __tablename__ = "fotos_sesion"
    __table_args__ = {"schema": "estudio"}

    sesion_id: Mapped[int] = mapped_column(
        ForeignKey("estudio.sesiones_fotograficas.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    tipo: Mapped[TipoFoto] = mapped_column(
        SAEnum(
            TipoFoto,
            name="tipo_foto_enum",
            native_enum=False,
            values_callable=_enum_values,
            length=15,
        ),
        nullable=False,
        index=True,
    )
    nombre_archivo: Mapped[str] = mapped_column(String(255), nullable=False)
    url_miniatura: Mapped[str | None] = mapped_column(String(500), nullable=True)
    url_marca_agua: Mapped[str | None] = mapped_column(String(500), nullable=True)
    url_original: Mapped[str | None] = mapped_column(String(500), nullable=True)
    seleccionada_cliente: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default=text("false"),
        nullable=False,
    )
    es_extra: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default=text("false"),
        nullable=False,
    )
    publicada_portafolio: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default=text("false"),
        nullable=False,
        index=True,
    )

    sesion: Mapped["SesionFotografica"] = relationship(back_populates="fotos")


class Pago(AuditoriaMixin, Base):
    """Pagos y abonos registrados sobre una sesión fotográfica."""

    __tablename__ = "pagos"
    __table_args__ = (
        CheckConstraint("monto_usd > 0", name="ck_pagos_monto_usd_positivo"),
        CheckConstraint("monto_bs >= 0", name="ck_pagos_monto_bs_no_negativo"),
        CheckConstraint("tasa_aplicada > 0", name="ck_pagos_tasa_positiva"),
        {"schema": "estudio"},
    )

    sesion_id: Mapped[int] = mapped_column(
        ForeignKey("estudio.sesiones_fotograficas.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    monto_usd: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    monto_bs: Mapped[Decimal] = mapped_column(
        Numeric(16, 2),
        default=Decimal("0.00"),
        server_default=text("0.00"),
        nullable=False,
    )
    tasa_aplicada: Mapped[Decimal] = mapped_column(
        Numeric(14, 4),
        default=Decimal("1.0000"),
        server_default=text("1.0000"),
        nullable=False,
    )
    metodo_pago: Mapped[str] = mapped_column(String(80), nullable=False)
    referencia: Mapped[str | None] = mapped_column(String(120), nullable=True, index=True)
    estado: Mapped[EstadoPago] = mapped_column(
        SAEnum(
            EstadoPago,
            name="estado_pago_enum",
            native_enum=False,
            values_callable=_enum_values,
            length=20,
        ),
        default=EstadoPago.PENDIENTE,
        server_default=text("'pendiente'"),
        nullable=False,
        index=True,
    )

    sesion: Mapped["SesionFotografica"] = relationship(back_populates="pagos")


class Notificacion(AuditoriaMixin, Base):
    """Notificaciones bilingües dirigidas a los usuarios de la plataforma."""

    __tablename__ = "notificaciones"
    __table_args__ = {"schema": "estudio"}

    usuario_id: Mapped[int] = mapped_column(
        ForeignKey("seguridad.usuarios.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    titulo_es: Mapped[str] = mapped_column(String(200), nullable=False)
    titulo_en: Mapped[str] = mapped_column(String(200), nullable=False)
    mensaje_es: Mapped[str] = mapped_column(Text, nullable=False)
    mensaje_en: Mapped[str] = mapped_column(Text, nullable=False)
    leida: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default=text("false"),
        nullable=False,
        index=True,
    )
    enlace: Mapped[str | None] = mapped_column(String(500), nullable=True)

    usuario: Mapped["Usuario"] = relationship(back_populates="notificaciones")
