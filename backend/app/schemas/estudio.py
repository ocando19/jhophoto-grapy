"""Esquemas Pydantic para el módulo de estudio fotográfico, pagos, reportes y chatbot."""

from datetime import datetime
from decimal import Decimal
from enum import Enum
from typing import Any

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from app.models.estudio import EstadoPago, EstadoSesion, TipoFoto
from app.models.seguridad import IdiomaEnum


class TasaCambioCreate(BaseModel):
    """Payload para registrar una nueva tasa de cambio vigente."""

    valor_bs_por_usd: Decimal = Field(..., gt=Decimal("0"), max_digits=14, decimal_places=4)


class TasaCambioOut(BaseModel):
    """Representación de tasa de cambio USD -> Bs."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    valor_bs_por_usd: Decimal
    activa: bool
    fecha: datetime
    activo: bool
    creado_en: datetime


class CategoriaOut(BaseModel):
    """Representación pública de una categoría."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    nombre_es: str
    nombre_en: str
    descripcion_es: str | None = None
    descripcion_en: str | None = None
    imagen_portada_url: str | None = None
    activo: bool
    creado_en: datetime
    actualizado_en: datetime


class PaqueteCreate(BaseModel):
    """Payload para crear un paquete fotográfico."""

    categoria_id: int = Field(..., gt=0)
    titulo_es: str = Field(..., min_length=2, max_length=150)
    titulo_en: str = Field(..., min_length=2, max_length=150)
    descripcion_es: str | None = None
    descripcion_en: str | None = None
    precio_usd: Decimal = Field(..., ge=Decimal("0"), max_digits=10, decimal_places=2)
    duracion_minutos: int = Field(..., gt=0)
    max_personas: int = Field(default=1, gt=0)
    fotos_incluidas: int = Field(default=0, ge=0)
    precio_foto_extra_usd: Decimal = Field(
        default=Decimal("0.00"),
        ge=Decimal("0"),
        max_digits=10,
        decimal_places=2,
    )
    porcentaje_domicilio: Decimal = Field(
        default=Decimal("0.00"),
        ge=Decimal("0"),
        max_digits=5,
        decimal_places=2,
    )
    es_promocion: bool = False
    fecha_fin_promocion: datetime | None = None

    @field_validator("titulo_es", "titulo_en")
    @classmethod
    def clean_titles(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("El título debe tener al menos 2 caracteres.")
        return cleaned


class PaqueteUpdate(BaseModel):
    """Payload para actualizar parcialmente un paquete fotográfico."""

    categoria_id: int | None = Field(default=None, gt=0)
    titulo_es: str | None = Field(default=None, min_length=2, max_length=150)
    titulo_en: str | None = Field(default=None, min_length=2, max_length=150)
    descripcion_es: str | None = None
    descripcion_en: str | None = None
    precio_usd: Decimal | None = Field(default=None, ge=Decimal("0"), max_digits=10, decimal_places=2)
    duracion_minutos: int | None = Field(default=None, gt=0)
    max_personas: int | None = Field(default=None, gt=0)
    fotos_incluidas: int | None = Field(default=None, ge=0)
    precio_foto_extra_usd: Decimal | None = Field(
        default=None,
        ge=Decimal("0"),
        max_digits=10,
        decimal_places=2,
    )
    porcentaje_domicilio: Decimal | None = Field(
        default=None,
        ge=Decimal("0"),
        max_digits=5,
        decimal_places=2,
    )
    es_promocion: bool | None = None
    fecha_fin_promocion: datetime | None = None


class PaqueteOut(BaseModel):
    """Representación de un paquete fotográfico."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    categoria_id: int
    titulo_es: str
    titulo_en: str
    descripcion_es: str | None = None
    descripcion_en: str | None = None
    precio_usd: Decimal
    precio_bs: Decimal | None = None
    duracion_minutos: int
    max_personas: int
    fotos_incluidas: int
    precio_foto_extra_usd: Decimal
    porcentaje_domicilio: Decimal
    es_promocion: bool
    fecha_fin_promocion: datetime | None = None
    activo: bool
    creado_en: datetime
    actualizado_en: datetime


class ExtraCreate(BaseModel):
    """Payload para crear un servicio o producto adicional."""

    nombre_es: str = Field(..., min_length=2, max_length=150)
    nombre_en: str = Field(..., min_length=2, max_length=150)
    descripcion_es: str | None = None
    precio_usd: Decimal = Field(..., ge=Decimal("0"), max_digits=10, decimal_places=2)


class ExtraUpdate(BaseModel):
    """Payload para actualizar parcialmente un extra."""

    nombre_es: str | None = Field(default=None, min_length=2, max_length=150)
    nombre_en: str | None = Field(default=None, min_length=2, max_length=150)
    descripcion_es: str | None = None
    precio_usd: Decimal | None = Field(default=None, ge=Decimal("0"), max_digits=10, decimal_places=2)


class ExtraOut(BaseModel):
    """Representación de un extra del catálogo."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    nombre_es: str
    nombre_en: str
    descripcion_es: str | None = None
    precio_usd: Decimal
    activo: bool
    creado_en: datetime
    actualizado_en: datetime


class FotoSesionOut(BaseModel):
    """Representación de una fotografía asociada a una sesión."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    sesion_id: int
    tipo: TipoFoto
    nombre_archivo: str
    url_miniatura: str | None = None
    url_marca_agua: str | None = None
    url_original: str | None = None
    seleccionada_cliente: bool
    es_extra: bool
    publicada_portafolio: bool
    activo: bool
    creado_en: datetime


class FotoPortafolioOut(BaseModel):
    """Elemento público de portafolio fotográfico."""

    id: int
    sesion_id: int
    nombre_archivo: str
    tipo: TipoFoto
    url_imagen: str | None = None
    url_miniatura: str | None = None
    creado_en: datetime


class FotoPortafolioUpdate(BaseModel):
    """Payload para publicar o retirar una foto del portafolio público."""

    publicada_portafolio: bool


class SesionCreate(BaseModel):
    """Payload para solicitar o agendar una sesión fotográfica."""

    paquete_id: int = Field(..., gt=0)
    es_domicilio: bool = False
    fecha_sesion: datetime
    fecha_entrega_estimada: datetime | None = None
    extras_ids: list[int] = Field(default_factory=list)
    notas_cliente: str | None = Field(default=None, max_length=2000)

    # Campos exclusivos del modo Asistente Admin (para clientes por WhatsApp)
    cliente_id: int | None = Field(default=None, gt=0)
    cliente_nombre: str | None = Field(default=None, min_length=2, max_length=150)
    cliente_correo: EmailStr | None = None
    cliente_telefono: str | None = Field(default=None, max_length=30)

    @field_validator("cliente_correo")
    @classmethod
    def normalize_email(cls, value: EmailStr | None) -> str | None:
        if value is None:
            return None
        return str(value).strip().lower()


class SeleccionFotosRequest(BaseModel):
    """Lista de IDs de fotos de prueba seleccionadas por el cliente."""

    fotos_ids: list[int] = Field(..., min_length=1)

    @field_validator("fotos_ids")
    @classmethod
    def deduplicate_ids(cls, value: list[int]) -> list[int]:
        unique = list(dict.fromkeys(value))
        if not unique:
            raise ValueError("Debes seleccionar al menos una fotografía.")
        return unique


class SesionOut(BaseModel):
    """Representación resumida de una sesión fotográfica."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    cliente_id: int
    paquete_id: int
    codigo_sesion: str
    estado: EstadoSesion
    es_domicilio: bool
    fecha_sesion: datetime
    fecha_entrega_estimada: datetime | None = None
    total_usd: Decimal
    total_bs: Decimal
    saldo_pendiente_usd: Decimal
    notas_cliente: str | None = None
    creada_por_admin: bool
    activo: bool
    creado_en: datetime
    actualizado_en: datetime


class SesionDetalleOut(SesionOut):
    """Detalle completo de una sesión fotográfica incluyendo sus fotos."""

    fotos_incluidas: int | None = None
    fotos: list[FotoSesionOut] = Field(default_factory=list)


class DescargaFotoOut(BaseModel):
    """Archivo final habilitado para descarga segura."""

    id: int
    nombre_archivo: str
    url_descarga: str


class DescargasSesionOut(BaseModel):
    """Paquete de URLs firmadas de descarga para una sesión solvente."""

    sesion_id: int
    codigo_sesion: str
    saldo_pendiente_usd: Decimal
    archivos: list[DescargaFotoOut]


class MetodoPagoEnum(str, Enum):
    """Métodos de pago soportados por el estudio."""

    PAGO_MOVIL = "Pago Móvil"
    TRANSFERENCIA = "Transferencia"
    ZELLE = "Zelle"
    EFECTIVO = "Efectivo"
    BINANCE = "Binance"


class PagoCreate(BaseModel):
    """Payload para registrar un abono o pago completo de una sesión."""

    sesion_id: int = Field(..., gt=0)
    monto_usd: Decimal | None = Field(default=None, gt=Decimal("0"), max_digits=12, decimal_places=2)
    monto_bs: Decimal | None = Field(default=None, gt=Decimal("0"), max_digits=16, decimal_places=2)
    metodo_pago: MetodoPagoEnum
    referencia: str | None = Field(default=None, max_length=120)
    estado: EstadoPago = EstadoPago.VERIFICADO

    @model_validator(mode="after")
    def validate_amounts(self) -> "PagoCreate":
        if self.monto_usd is None and self.monto_bs is None:
            raise ValueError("Debes indicar monto_usd o monto_bs.")
        return self


class PagoOut(BaseModel):
    """Representación de un pago registrado."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    sesion_id: int
    monto_usd: Decimal
    monto_bs: Decimal
    tasa_aplicada: Decimal
    metodo_pago: str
    referencia: str | None = None
    estado: EstadoPago
    creado_en: datetime


class NotificacionOut(BaseModel):
    """Representación de una notificación bilingüe."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    usuario_id: int
    titulo_es: str
    titulo_en: str
    mensaje_es: str
    mensaje_en: str
    leida: bool
    enlace: str | None = None
    creado_en: datetime


class BitacoraOut(BaseModel):
    """Registro de auditoría del sistema."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    usuario_id: int | None = None
    accion: str
    modulo: str
    detalle: str | None = None
    ip: str | None = None
    fecha: datetime


class PaquetePopularOut(BaseModel):
    """Métrica de paquete más solicitado."""

    paquete_id: int
    titulo_es: str
    titulo_en: str
    total_sesiones: int


class ResumenDashboardOut(BaseModel):
    """Resumen estadístico para el panel administrativo."""

    mes_actual: str
    ingresos_mes_usd: Decimal
    ingresos_mes_bs: Decimal
    sesiones_por_estado: dict[str, int]
    paquetes_mas_solicitados: list[PaquetePopularOut]
    total_fotos_extras_vendidas: int
    ultimas_notificaciones: list[NotificacionOut]
    ultimos_registros_bitacora: list[BitacoraOut]


class ChatbotRequest(BaseModel):
    """Mensaje de entrada para el asistente virtual."""

    mensaje: str = Field(..., min_length=1, max_length=1000)
    idioma: IdiomaEnum | None = None

    @field_validator("mensaje")
    @classmethod
    def clean_message(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("El mensaje no puede estar vacío.")
        return cleaned


class ChatbotResponse(BaseModel):
    """Respuesta estructurada del asistente virtual según el rol del usuario."""

    respuesta: str
    rol_detectado: str
    idioma: str
    datos_contexto: dict[str, Any] = Field(default_factory=dict)
