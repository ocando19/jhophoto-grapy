"""Router de sesiones fotográficas: solicitudes, pruebas, selección, finales y descargas."""

import asyncio
from decimal import Decimal, ROUND_HALF_UP
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db, utc_now
from app.models.estudio import (
    EstadoSesion,
    Extra,
    FotoSesion,
    Paquete,
    SesionFotografica,
    TasaCambio,
    TipoFoto,
)
from app.models.seguridad import Rol, RolNombre, Usuario
from app.routers.auth import get_current_user, require_admin
from app.schemas.estudio import (
    DescargaFotoOut,
    DescargasSesionOut,
    FotoSesionOut,
    SeleccionFotosRequest,
    SesionCreate,
    SesionDetalleOut,
    SesionOut,
)
from app.services.bitacora_service import BitacoraService
from app.services.storage_service import StorageService, StorageServiceError

router = APIRouter(prefix="/sesiones", tags=["Sesiones Fotográficas"])


def _quantize_money(value: Decimal) -> Decimal:
    """Redondea montos monetarios a 2 decimales con ROUND_HALF_UP."""
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _get_active_rate(db: Session) -> TasaCambio:
    """Obtiene la tasa de cambio activa vigente o lanza HTTP 400."""
    tasa = db.scalar(
        select(TasaCambio)
        .where(TasaCambio.activa.is_(True), TasaCambio.activo.is_(True))
        .order_by(TasaCambio.fecha.desc(), TasaCambio.id.desc())
        .limit(1)
    )
    if tasa is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No existe una tasa de cambio activa configurada.",
        )
    return tasa


def _generate_session_code(db: Session) -> str:
    """Genera un código único legible para la sesión fotográfica."""
    fecha_str = utc_now().strftime("%Y%m%d")
    for _ in range(10):
        code = f"JHO-{fecha_str}-{uuid4().hex[:6].upper()}"
        exists = db.scalar(
            select(SesionFotografica.id).where(SesionFotografica.codigo_sesion == code)
        )
        if exists is None:
            return code
    return f"JHO-{fecha_str}-{uuid4().hex[:10].upper()}"


def _get_session_or_404(
    db: Session,
    sesion_id: int,
    *,
    load_details: bool = False,
) -> SesionFotografica:
    """Obtiene una sesión fotográfica activa por ID o lanza HTTP 404."""
    stmt = select(SesionFotografica).where(
        SesionFotografica.id == sesion_id,
        SesionFotografica.activo.is_(True),
    )
    if load_details:
        stmt = stmt.options(
            joinedload(SesionFotografica.paquete),
            joinedload(SesionFotografica.fotos),
        )
    sesion = db.scalar(stmt)
    if sesion is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Sesión fotográfica no encontrada.",
        )
    return sesion


def _assert_session_access(sesion: SesionFotografica, user: Usuario) -> None:
    """Verifica que el usuario sea el cliente dueño de la sesión o administrador."""
    is_admin = user.rol is not None and user.rol.nombre == RolNombre.ADMIN
    if not is_admin and sesion.cliente_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tienes permisos para acceder a esta sesión.",
        )


def _resolve_cliente_for_admin(db: Session, payload: SesionCreate) -> Usuario:
    """Resuelve o crea el cliente en modo Asistente Admin (clientes de WhatsApp)."""
    if payload.cliente_id is not None:
        cliente = db.get(Usuario, payload.cliente_id)
        if cliente is None or not cliente.activo:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="El cliente especificado no existe o está inactivo.",
            )
        return cliente

    if payload.cliente_correo is not None:
        cliente = db.scalar(
            select(Usuario).where(Usuario.correo == payload.cliente_correo)
        )
        if cliente is not None:
            if not cliente.activo:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="La cuenta del cliente asociado se encuentra desactivada.",
                )
            return cliente

        if not payload.cliente_nombre:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Debes indicar cliente_nombre para registrar al nuevo cliente.",
            )

        rol_cliente = db.scalar(select(Rol).where(Rol.nombre == RolNombre.CLIENTE))
        if rol_cliente is None:
            rol_cliente = Rol(
                nombre=RolNombre.CLIENTE,
                descripcion="Cliente del estudio fotográfico",
            )
            db.add(rol_cliente)
            db.flush()

        nuevo_cliente = Usuario(
            correo=payload.cliente_correo,
            password_hash=None,
            nombre=payload.cliente_nombre.strip(),
            telefono=payload.cliente_telefono.strip() if payload.cliente_telefono else None,
            rol_id=rol_cliente.id,
        )
        db.add(nuevo_cliente)
        db.flush()
        return nuevo_cliente

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="En modo Asistente Admin debes indicar cliente_id o cliente_correo y cliente_nombre.",
    )


def _build_session_detail_out(
    sesion: SesionFotografica,
    *,
    include_signed_urls: bool = True,
) -> SesionDetalleOut:
    """Construye la respuesta detallada de la sesión resolviendo URLs firmadas."""
    storage = StorageService() if include_signed_urls else None
    fotos_out: list[FotoSesionOut] = []

    for foto in sesion.fotos:
        if not foto.activo:
            continue
        item = FotoSesionOut.model_validate(foto)
        if storage is not None:
            for attr in ("url_miniatura", "url_marca_agua"):
                raw_val = getattr(item, attr)
                if raw_val and not raw_val.startswith(("http://", "https://")):
                    try:
                        setattr(item, attr, storage.create_signed_url(path=raw_val, expires_in=3600))
                    except StorageServiceError:
                        pass
            # Solo expone url_original firmada si no hay saldo pendiente
            if item.url_original:
                if sesion.saldo_pendiente_usd <= Decimal("0.00"):
                    if not item.url_original.startswith(("http://", "https://")):
                        try:
                            item.url_original = storage.create_signed_url(
                                path=item.url_original,
                                expires_in=3600,
                            )
                        except StorageServiceError:
                            item.url_original = None
                else:
                    item.url_original = None
        fotos_out.append(item)

    return SesionDetalleOut(
        id=sesion.id,
        cliente_id=sesion.cliente_id,
        paquete_id=sesion.paquete_id,
        codigo_sesion=sesion.codigo_sesion,
        estado=sesion.estado,
        es_domicilio=sesion.es_domicilio,
        fecha_sesion=sesion.fecha_sesion,
        fecha_entrega_estimada=sesion.fecha_entrega_estimada,
        total_usd=sesion.total_usd,
        total_bs=sesion.total_bs,
        saldo_pendiente_usd=sesion.saldo_pendiente_usd,
        notas_cliente=sesion.notas_cliente,
        creada_por_admin=sesion.creada_por_admin,
        activo=sesion.activo,
        creado_en=sesion.creado_en,
        actualizado_en=sesion.actualizado_en,
        fotos_incluidas=sesion.paquete.fotos_incluidas if sesion.paquete else None,
        fotos=fotos_out,
    )


@router.get(
    "",
    response_model=list[SesionOut],
    summary="Listar sesiones del usuario o todas (admin)",
)
def listar_sesiones(
    estado: EstadoSesion | None = Query(default=None),
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[SesionOut]:
    """Lista sesiones activas; el admin ve todas y el cliente solo las propias."""
    stmt = select(SesionFotografica).where(SesionFotografica.activo.is_(True))
    is_admin = current_user.rol is not None and current_user.rol.nombre == RolNombre.ADMIN
    if not is_admin:
        stmt = stmt.where(SesionFotografica.cliente_id == current_user.id)
    if estado is not None:
        stmt = stmt.where(SesionFotografica.estado == estado)

    sesiones = db.scalars(stmt.order_by(SesionFotografica.fecha_sesion.desc())).all()
    return [SesionOut.model_validate(item) for item in sesiones]


@router.get(
    "/{sesion_id}",
    response_model=SesionDetalleOut,
    summary="Obtener detalle de una sesión",
)
def obtener_sesion(
    sesion_id: int,
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SesionDetalleOut:
    """Devuelve el detalle completo y galería de una sesión autorizada."""
    sesion = _get_session_or_404(db, sesion_id, load_details=True)
    _assert_session_access(sesion, current_user)
    return _build_session_detail_out(sesion, include_signed_urls=True)


@router.post(
    "",
    response_model=SesionOut,
    status_code=status.HTTP_201_CREATED,
    summary="Crear solicitud de sesión (cliente o Asistente Admin)",
)
def crear_sesion(
    payload: SesionCreate,
    request: Request,
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SesionOut:
    """Crea una sesión calculando total_usd y total_bs con extras y recargo a domicilio."""
    paquete = db.get(Paquete, payload.paquete_id)
    if paquete is None or not paquete.activo:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Paquete fotográfico no encontrado o inactivo.",
        )

    extras_total = Decimal("0.00")
    unique_extras_ids = list(dict.fromkeys(payload.extras_ids))
    if unique_extras_ids:
        extras = db.scalars(
            select(Extra).where(Extra.id.in_(unique_extras_ids), Extra.activo.is_(True))
        ).all()
        if len(extras) != len(unique_extras_ids):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uno o más extras seleccionados no existen o están inactivos.",
            )
        extras_total = sum((extra.precio_usd for extra in extras), Decimal("0.00"))

    tasa = _get_active_rate(db)

    base_usd = paquete.precio_usd
    recargo_domicilio = Decimal("0.00")
    if payload.es_domicilio and paquete.porcentaje_domicilio > Decimal("0.00"):
        recargo_domicilio = _quantize_money(
            base_usd * (paquete.porcentaje_domicilio / Decimal("100"))
        )

    total_usd = _quantize_money(base_usd + recargo_domicilio + extras_total)
    total_bs = _quantize_money(total_usd * tasa.valor_bs_por_usd)

    is_admin = current_user.rol is not None and current_user.rol.nombre == RolNombre.ADMIN
    if is_admin:
        cliente = _resolve_cliente_for_admin(db, payload)
        cliente_id = cliente.id
        creada_por_admin = True
        estado_inicial = EstadoSesion.AGENDADA
    else:
        cliente_id = current_user.id
        creada_por_admin = False
        estado_inicial = EstadoSesion.PENDIENTE_CONFIRMACION

    codigo_sesion = _generate_session_code(db)
    nueva_sesion = SesionFotografica(
        cliente_id=cliente_id,
        paquete_id=paquete.id,
        codigo_sesion=codigo_sesion,
        estado=estado_inicial,
        es_domicilio=payload.es_domicilio,
        fecha_sesion=payload.fecha_sesion,
        fecha_entrega_estimada=payload.fecha_entrega_estimada,
        total_usd=total_usd,
        total_bs=total_bs,
        saldo_pendiente_usd=total_usd,
        notas_cliente=payload.notas_cliente.strip() if payload.notas_cliente else None,
        creada_por_admin=creada_por_admin,
    )
    db.add(nueva_sesion)
    db.flush()

    bitacora = BitacoraService(db)
    bitacora.registrar_accion(
        accion="CREAR_SESION",
        modulo="sesiones",
        usuario_id=current_user.id,
        detalle=(
            f"Sesión {codigo_sesion} creada "
            f"({'Asistente Admin' if creada_por_admin else 'Cliente'}), "
            f"total=${total_usd} USD"
        ),
        ip=bitacora.extraer_ip(request),
        commit=False,
    )

    if creada_por_admin:
        bitacora.crear_notificacion(
            usuario_id=cliente_id,
            titulo_es="Nueva sesión fotográfica agendada",
            titulo_en="New photo session scheduled",
            mensaje_es=f"Tu sesión {codigo_sesion} fue agendada por el estudio. Total: ${total_usd} USD.",
            mensaje_en=f"Your session {codigo_sesion} was scheduled by the studio. Total: ${total_usd} USD.",
            enlace=f"/sesiones/{nueva_sesion.id}",
            commit=False,
        )
    else:
        bitacora.notificar_administradores(
            titulo_es="Nueva solicitud de sesión",
            titulo_en="New session request",
            mensaje_es=(
                f"{current_user.nombre} solicitó la sesión {codigo_sesion} "
                f"({paquete.titulo_es}) por ${total_usd} USD."
            ),
            mensaje_en=(
                f"{current_user.nombre} requested session {codigo_sesion} "
                f"({paquete.titulo_en}) for ${total_usd} USD."
            ),
            enlace=f"/admin/sesiones/{nueva_sesion.id}",
            commit=False,
        )

    db.commit()
    db.refresh(nueva_sesion)
    return SesionOut.model_validate(nueva_sesion)


@router.post(
    "/{sesion_id}/pruebas",
    response_model=SesionDetalleOut,
    summary="Subida masiva en paralelo de pruebas con marca de agua (admin)",
)
async def subir_pruebas_sesion(
    sesion_id: int,
    request: Request,
    archivos: list[UploadFile] = File(...),
    admin_user: Usuario = Depends(require_admin),
    db: Session = Depends(get_db),
) -> SesionDetalleOut:
    """Procesa múltiples pruebas en paralelo generando miniatura WebP y vista con marca de agua."""
    if not archivos:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Debes adjuntar al menos un archivo de imagen.",
        )

    sesion = _get_session_or_404(db, sesion_id, load_details=True)

    file_payloads: list[tuple[str, bytes]] = []
    for archivo in archivos:
        content = await archivo.read()
        if not content:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"El archivo '{archivo.filename or 'sin nombre'}' está vacío.",
            )
        file_payloads.append((archivo.filename or f"{uuid4().hex}.jpg", content))

    storage = StorageService()
    try:
        # Inicializa el cliente una vez antes de lanzar tareas en paralelo
        _ = storage.client
        resultados = await asyncio.gather(
            *(
                asyncio.to_thread(
                    storage.upload_session_proof,
                    file_bytes=content,
                    sesion_codigo=sesion.codigo_sesion,
                    filename=filename,
                )
                for filename, content in file_payloads
            )
        )
    except StorageServiceError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    for (filename, _), res in zip(file_payloads, resultados, strict=True):
        foto = FotoSesion(
            sesion_id=sesion.id,
            tipo=TipoFoto.PRUEBA,
            nombre_archivo=filename,
            url_miniatura=res.miniatura_path,
            url_marca_agua=res.marca_agua_path,
        )
        db.add(foto)

    sesion.estado = EstadoSesion.EN_SELECCION

    bitacora = BitacoraService(db)
    bitacora.registrar_accion(
        accion="SUBIR_PRUEBAS_SESION",
        modulo="sesiones",
        usuario_id=admin_user.id,
        detalle=f"Subidas {len(resultados)} pruebas en sesión {sesion.codigo_sesion}",
        ip=bitacora.extraer_ip(request),
        commit=False,
    )
    bitacora.crear_notificacion(
        usuario_id=sesion.cliente_id,
        titulo_es="¡Tus pruebas están listas para selección!",
        titulo_en="Your proof photos are ready for selection!",
        mensaje_es=(
            f"Se han subido {len(resultados)} fotos de prueba para tu sesión {sesion.codigo_sesion}."
        ),
        mensaje_en=(
            f"{len(resultados)} proof photos have been uploaded for your session {sesion.codigo_sesion}."
        ),
        enlace=f"/sesiones/{sesion.id}",
        commit=False,
    )
    db.commit()

    sesion_actualizada = _get_session_or_404(db, sesion.id, load_details=True)
    return _build_session_detail_out(sesion_actualizada, include_signed_urls=True)


@router.post(
    "/{sesion_id}/seleccionar",
    response_model=SesionDetalleOut,
    summary="Seleccionar fotografías favoritas de la sesión",
)
def seleccionar_fotos_sesion(
    sesion_id: int,
    payload: SeleccionFotosRequest,
    request: Request,
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SesionDetalleOut:
    """Marca las fotos seleccionadas, calcula fotos extras y actualiza totales."""
    sesion = _get_session_or_404(db, sesion_id, load_details=True)
    _assert_session_access(sesion, current_user)

    pruebas_activas = [
        f for f in sesion.fotos if f.activo and f.tipo == TipoFoto.PRUEBA
    ]
    if not pruebas_activas:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="La sesión no tiene pruebas disponibles para seleccionar.",
        )

    pruebas_by_id = {f.id: f for f in pruebas_activas}
    missing_ids = [fid for fid in payload.fotos_ids if fid not in pruebas_by_id]
    if missing_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Las siguientes fotos no pertenecen a las pruebas de esta sesión: {missing_ids}",
        )

    prev_extras_count = sum(1 for f in pruebas_activas if f.seleccionada_cliente and f.es_extra)

    # Reinicia marcas anteriores para soportar ajustes antes de edición final
    for foto in pruebas_activas:
        foto.seleccionada_cliente = False
        foto.es_extra = False

    fotos_incluidas = sesion.paquete.fotos_incluidas if sesion.paquete else 0
    precio_extra = sesion.paquete.precio_foto_extra_usd if sesion.paquete else Decimal("0.00")

    for index, foto_id in enumerate(payload.fotos_ids):
        foto = pruebas_by_id[foto_id]
        foto.seleccionada_cliente = True
        foto.es_extra = index >= fotos_incluidas

    nuevas_extras_count = max(0, len(payload.fotos_ids) - fotos_incluidas)
    delta_extras = nuevas_extras_count - prev_extras_count
    delta_usd = _quantize_money(Decimal(delta_extras) * precio_extra)

    tasa = _get_active_rate(db)
    sesion.total_usd = max(Decimal("0.00"), _quantize_money(sesion.total_usd + delta_usd))
    sesion.saldo_pendiente_usd = max(
        Decimal("0.00"),
        _quantize_money(sesion.saldo_pendiente_usd + delta_usd),
    )
    sesion.total_bs = _quantize_money(sesion.total_usd * tasa.valor_bs_por_usd)
    sesion.estado = EstadoSesion.EN_EDICION

    bitacora = BitacoraService(db)
    bitacora.registrar_accion(
        accion="SELECCIONAR_FOTOS",
        modulo="sesiones",
        usuario_id=current_user.id,
        detalle=(
            f"Sesión {sesion.codigo_sesion}: {len(payload.fotos_ids)} seleccionadas "
            f"({nuevas_extras_count} extras). Nuevo total=${sesion.total_usd} USD"
        ),
        ip=bitacora.extraer_ip(request),
        commit=False,
    )
    bitacora.notificar_administradores(
        titulo_es="Selección de fotos recibida",
        titulo_en="Photo selection received",
        mensaje_es=(
            f"La sesión {sesion.codigo_sesion} pasó a edición con "
            f"{len(payload.fotos_ids)} fotos ({nuevas_extras_count} extras)."
        ),
        mensaje_en=(
            f"Session {sesion.codigo_sesion} moved to editing with "
            f"{len(payload.fotos_ids)} photos ({nuevas_extras_count} extra)."
        ),
        enlace=f"/admin/sesiones/{sesion.id}",
        commit=False,
    )
    db.commit()

    sesion_actualizada = _get_session_or_404(db, sesion.id, load_details=True)
    return _build_session_detail_out(sesion_actualizada, include_signed_urls=True)


@router.post(
    "/{sesion_id}/finales",
    response_model=SesionDetalleOut,
    summary="Subida de entregables finales editados sin marca de agua (admin)",
)
async def subir_finales_sesion(
    sesion_id: int,
    request: Request,
    archivos: list[UploadFile] = File(...),
    admin_user: Usuario = Depends(require_admin),
    db: Session = Depends(get_db),
) -> SesionDetalleOut:
    """Sube fotos editadas finales al bucket privado y marca la sesión como completada."""
    if not archivos:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Debes adjuntar al menos una fotografía editada.",
        )

    sesion = _get_session_or_404(db, sesion_id, load_details=True)

    file_payloads: list[tuple[str, bytes, str | None]] = []
    for archivo in archivos:
        content = await archivo.read()
        if not content:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"El archivo '{archivo.filename or 'sin nombre'}' está vacío.",
            )
        file_payloads.append(
            (archivo.filename or f"{uuid4().hex}.jpg", content, archivo.content_type)
        )

    storage = StorageService()
    try:
        _ = storage.client
        resultados = await asyncio.gather(
            *(
                asyncio.to_thread(
                    storage.upload_edited_photo,
                    file_bytes=content,
                    sesion_codigo=sesion.codigo_sesion,
                    filename=filename,
                    content_type=content_type,
                )
                for filename, content, content_type in file_payloads
            )
        )
    except StorageServiceError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    for (filename, _, _), res in zip(file_payloads, resultados, strict=True):
        foto = FotoSesion(
            sesion_id=sesion.id,
            tipo=TipoFoto.EDITADA,
            nombre_archivo=filename,
            url_original=res.path,
        )
        db.add(foto)

    sesion.estado = EstadoSesion.COMPLETADA

    bitacora = BitacoraService(db)
    bitacora.registrar_accion(
        accion="SUBIR_FINALES_SESION",
        modulo="sesiones",
        usuario_id=admin_user.id,
        detalle=f"Subidas {len(resultados)} fotos editadas finales en {sesion.codigo_sesion}",
        ip=bitacora.extraer_ip(request),
        commit=False,
    )
    bitacora.crear_notificacion(
        usuario_id=sesion.cliente_id,
        titulo_es="¡Tus fotos editadas están listas!",
        titulo_en="Your edited photos are ready!",
        mensaje_es=(
            f"La sesión {sesion.codigo_sesion} ha sido completada con {len(resultados)} "
            "fotografías finales."
        ),
        mensaje_en=(
            f"Session {sesion.codigo_sesion} is complete with {len(resultados)} final photos."
        ),
        enlace=f"/sesiones/{sesion.id}/descargas",
        commit=False,
    )
    db.commit()

    sesion_actualizada = _get_session_or_404(db, sesion.id, load_details=True)
    return _build_session_detail_out(sesion_actualizada, include_signed_urls=True)


@router.get(
    "/{sesion_id}/descargas",
    response_model=DescargasSesionOut,
    summary="Obtener URLs firmadas de descarga para fotos editadas",
)
def descargar_fotos_finales(
    sesion_id: int,
    request: Request,
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DescargasSesionOut:
    """Entrega URLs firmadas de fotos editadas solo si el saldo pendiente es <= 0."""
    sesion = _get_session_or_404(db, sesion_id, load_details=True)
    _assert_session_access(sesion, current_user)

    if sesion.saldo_pendiente_usd > Decimal("0.00"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                f"Descarga bloqueada: la sesión presenta un saldo pendiente de "
                f"${sesion.saldo_pendiente_usd} USD."
            ),
        )

    editadas = [
        f
        for f in sesion.fotos
        if f.activo and f.tipo == TipoFoto.EDITADA and f.url_original
    ]
    if not editadas:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Aún no hay fotografías editadas disponibles para descarga.",
        )

    storage = StorageService()
    archivos_descarga: list[DescargaFotoOut] = []
    for foto in editadas:
        raw_path = foto.url_original or ""
        if raw_path.startswith(("http://", "https://")):
            signed_url = raw_path
        else:
            try:
                signed_url = storage.create_signed_url(path=raw_path, expires_in=3600)
            except StorageServiceError as exc:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=str(exc),
                ) from exc

        archivos_descarga.append(
            DescargaFotoOut(
                id=foto.id,
                nombre_archivo=foto.nombre_archivo,
                url_descarga=signed_url,
            )
        )

    bitacora = BitacoraService(db)
    bitacora.registrar_accion(
        accion="DESCARGAR_FINALES",
        modulo="sesiones",
        usuario_id=current_user.id,
        detalle=f"Descarga autorizada para sesión {sesion.codigo_sesion} ({len(archivos_descarga)} archivos)",
        ip=bitacora.extraer_ip(request),
    )

    return DescargasSesionOut(
        sesion_id=sesion.id,
        codigo_sesion=sesion.codigo_sesion,
        saldo_pendiente_usd=sesion.saldo_pendiente_usd,
        archivos=archivos_descarga,
    )
