"""Router de pagos, reportes estadísticos del dashboard y notificaciones de usuario."""

from decimal import Decimal, ROUND_HALF_UP

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db, utc_now
from app.models.estudio import (
    EstadoPago,
    EstadoSesion,
    FotoSesion,
    Notificacion,
    Pago,
    Paquete,
    SesionFotografica,
    TasaCambio,
)
from app.models.seguridad import Bitacora, Usuario
from app.routers.auth import get_current_user, require_admin
from app.schemas.estudio import (
    BitacoraOut,
    NotificacionOut,
    PagoCreate,
    PagoOut,
    PaquetePopularOut,
    ResumenDashboardOut,
)
from app.services.bitacora_service import BitacoraService

router = APIRouter(tags=["Pagos, Reportes y Notificaciones"])


def _quantize_money(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


@router.post(
    "/pagos",
    response_model=PagoOut,
    status_code=status.HTTP_201_CREATED,
    summary="Registrar abono o pago completo de una sesión (admin)",
)
def registrar_pago(
    payload: PagoCreate,
    request: Request,
    admin_user: Usuario = Depends(require_admin),
    db: Session = Depends(get_db),
) -> PagoOut:
    """Registra un pago, convierte USD/Bs con la tasa vigente y descuenta saldo_pendiente_usd."""
    sesion = db.scalar(
        select(SesionFotografica).where(
            SesionFotografica.id == payload.sesion_id,
            SesionFotografica.activo.is_(True),
        )
    )
    if sesion is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Sesión fotográfica no encontrada.",
        )

    tasa = db.scalar(
        select(TasaCambio)
        .where(TasaCambio.activa.is_(True), TasaCambio.activo.is_(True))
        .order_by(TasaCambio.fecha.desc(), TasaCambio.id.desc())
        .limit(1)
    )
    if tasa is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No hay tasa de cambio activa para procesar la conversión del pago.",
        )

    tasa_valor = tasa.valor_bs_por_usd
    if payload.monto_usd is not None and payload.monto_bs is not None:
        monto_usd = _quantize_money(payload.monto_usd)
        monto_bs = _quantize_money(payload.monto_bs)
    elif payload.monto_usd is not None:
        monto_usd = _quantize_money(payload.monto_usd)
        monto_bs = _quantize_money(monto_usd * tasa_valor)
    else:
        assert payload.monto_bs is not None
        monto_bs = _quantize_money(payload.monto_bs)
        monto_usd = _quantize_money(monto_bs / tasa_valor)

    if monto_usd <= Decimal("0.00"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El monto equivalente en USD debe ser mayor a 0.",
        )

    if payload.estado == EstadoPago.VERIFICADO:
        if sesion.saldo_pendiente_usd <= Decimal("0.00"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="La sesión no posee saldo pendiente por cobrar.",
            )
        sesion.saldo_pendiente_usd = max(
            Decimal("0.00"),
            _quantize_money(sesion.saldo_pendiente_usd - monto_usd),
        )

    pago = Pago(
        sesion_id=sesion.id,
        monto_usd=monto_usd,
        monto_bs=monto_bs,
        tasa_aplicada=tasa_valor,
        metodo_pago=payload.metodo_pago.value,
        referencia=payload.referencia.strip() if payload.referencia else None,
        estado=payload.estado,
    )
    db.add(pago)
    db.flush()

    bitacora = BitacoraService(db)
    bitacora.registrar_accion(
        accion="REGISTRAR_PAGO",
        modulo="pagos",
        usuario_id=admin_user.id,
        detalle=(
            f"Pago #{pago.id} ({pago.metodo_pago}, {pago.estado.value}) en {sesion.codigo_sesion}: "
            f"${monto_usd} USD / {monto_bs} Bs. Saldo restante: ${sesion.saldo_pendiente_usd} USD"
        ),
        ip=bitacora.extraer_ip(request),
        commit=False,
    )

    if payload.estado == EstadoPago.VERIFICADO:
        bitacora.crear_notificacion(
            usuario_id=sesion.cliente_id,
            titulo_es="Pago registrado y verificado",
            titulo_en="Payment registered and verified",
            mensaje_es=(
                f"Se verificó tu pago de ${monto_usd} USD ({pago.metodo_pago}) para la sesión "
                f"{sesion.codigo_sesion}. Saldo pendiente: ${sesion.saldo_pendiente_usd} USD."
            ),
            mensaje_en=(
                f"Your payment of ${monto_usd} USD ({pago.metodo_pago}) for session "
                f"{sesion.codigo_sesion} was verified. Remaining balance: ${sesion.saldo_pendiente_usd} USD."
            ),
            enlace=f"/sesiones/{sesion.id}",
            commit=False,
        )

    db.commit()
    db.refresh(pago)
    return PagoOut.model_validate(pago)


@router.get(
    "/reportes/resumen",
    response_model=ResumenDashboardOut,
    summary="Resumen estadístico mensual del estudio (admin)",
)
def obtener_resumen_dashboard(
    admin_user: Usuario = Depends(require_admin),
    db: Session = Depends(get_db),
) -> ResumenDashboardOut:
    """Devuelve ingresos del mes, sesiones por estado, top paquetes, fotos extras y actividad reciente."""
    ahora = utc_now()
    inicio_mes = ahora.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

    ingresos_row = db.execute(
        select(
            func.coalesce(func.sum(Pago.monto_usd), Decimal("0.00")),
            func.coalesce(func.sum(Pago.monto_bs), Decimal("0.00")),
        ).where(
            Pago.activo.is_(True),
            Pago.estado == EstadoPago.VERIFICADO,
            Pago.creado_en >= inicio_mes,
        )
    ).one()
    ingresos_mes_usd = _quantize_money(Decimal(ingresos_row[0]))
    ingresos_mes_bs = _quantize_money(Decimal(ingresos_row[1]))

    sesiones_por_estado = {estado.value: 0 for estado in EstadoSesion}
    estado_rows = db.execute(
        select(SesionFotografica.estado, func.count(SesionFotografica.id))
        .where(SesionFotografica.activo.is_(True))
        .group_by(SesionFotografica.estado)
    ).all()
    for estado_val, total in estado_rows:
        key = estado_val.value if isinstance(estado_val, EstadoSesion) else str(estado_val)
        sesiones_por_estado[key] = int(total)

    populares_rows = db.execute(
        select(
            Paquete.id,
            Paquete.titulo_es,
            Paquete.titulo_en,
            func.count(SesionFotografica.id).label("total_sesiones"),
        )
        .join(SesionFotografica, SesionFotografica.paquete_id == Paquete.id)
        .where(SesionFotografica.activo.is_(True), Paquete.activo.is_(True))
        .group_by(Paquete.id, Paquete.titulo_es, Paquete.titulo_en)
        .order_by(func.count(SesionFotografica.id).desc())
        .limit(5)
    ).all()
    paquetes_populares = [
        PaquetePopularOut(
            paquete_id=row.id,
            titulo_es=row.titulo_es,
            titulo_en=row.titulo_en,
            total_sesiones=int(row.total_sesiones),
        )
        for row in populares_rows
    ]

    total_extras_vendidas = int(
        db.scalar(
            select(func.count(FotoSesion.id)).where(
                FotoSesion.activo.is_(True),
                FotoSesion.seleccionada_cliente.is_(True),
                FotoSesion.es_extra.is_(True),
            )
        )
        or 0
    )

    ultimas_notificaciones = db.scalars(
        select(Notificacion)
        .where(
            Notificacion.usuario_id == admin_user.id,
            Notificacion.activo.is_(True),
        )
        .order_by(Notificacion.creado_en.desc())
        .limit(10)
    ).all()

    ultimos_bitacora = db.scalars(
        select(Bitacora)
        .where(Bitacora.activo.is_(True))
        .order_by(Bitacora.fecha.desc(), Bitacora.id.desc())
        .limit(15)
    ).all()

    return ResumenDashboardOut(
        mes_actual=ahora.strftime("%Y-%m"),
        ingresos_mes_usd=ingresos_mes_usd,
        ingresos_mes_bs=ingresos_mes_bs,
        sesiones_por_estado=sesiones_por_estado,
        paquetes_mas_solicitados=paquetes_populares,
        total_fotos_extras_vendidas=total_extras_vendidas,
        ultimas_notificaciones=[
            NotificacionOut.model_validate(item) for item in ultimas_notificaciones
        ],
        ultimos_registros_bitacora=[
            BitacoraOut.model_validate(item) for item in ultimos_bitacora
        ],
    )


@router.get(
    "/notificaciones",
    response_model=list[NotificacionOut],
    summary="Listar notificaciones del usuario autenticado",
)
def listar_mis_notificaciones(
    solo_no_leidas: bool = Query(default=False),
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[NotificacionOut]:
    """Lista notificaciones activas dirigidas al usuario autenticado."""
    stmt = select(Notificacion).where(
        Notificacion.usuario_id == current_user.id,
        Notificacion.activo.is_(True),
    )
    if solo_no_leidas:
        stmt = stmt.where(Notificacion.leida.is_(False))

    notificaciones = db.scalars(
        stmt.order_by(Notificacion.creado_en.desc()).limit(50)
    ).all()
    return [NotificacionOut.model_validate(item) for item in notificaciones]


@router.patch(
    "/notificaciones/{notificacion_id}/leer",
    response_model=NotificacionOut,
    summary="Marcar una notificación como leída",
)
def marcar_notificacion_leida(
    notificacion_id: int,
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NotificacionOut:
    """Marca como leída una notificación perteneciente al usuario autenticado."""
    notificacion = db.scalar(
        select(Notificacion).where(
            Notificacion.id == notificacion_id,
            Notificacion.usuario_id == current_user.id,
            Notificacion.activo.is_(True),
        )
    )
    if notificacion is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notificación no encontrada.",
        )

    notificacion.leida = True
    db.commit()
    db.refresh(notificacion)
    return NotificacionOut.model_validate(notificacion)
