"""Router de catálogo público y gestión administrativa de categorías, paquetes, extras y tasa."""

from decimal import Decimal
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.database import get_db, utc_now
from app.models.estudio import Categoria, Extra, FotoSesion, Paquete, SesionFotografica, TasaCambio
from app.models.seguridad import Usuario
from app.routers.auth import require_admin
from app.schemas.estudio import (
    CategoriaOut,
    ExtraCreate,
    ExtraOut,
    ExtraUpdate,
    FotoPortafolioOut,
    FotoPortafolioUpdate,
    FotoSesionOut,
    PaqueteCreate,
    PaqueteOut,
    PaqueteUpdate,
    TasaCambioCreate,
    TasaCambioOut,
)
from app.services.bitacora_service import BitacoraService
from app.services.storage_service import StorageService, StorageServiceError

router = APIRouter(prefix="/catalogo", tags=["Catálogo"])


def _get_active_rate_value(db: Session) -> Decimal | None:
    """Obtiene el valor de la tasa de cambio activa vigente, si existe."""
    tasa = db.scalar(
        select(TasaCambio)
        .where(TasaCambio.activa.is_(True), TasaCambio.activo.is_(True))
        .order_by(TasaCambio.fecha.desc(), TasaCambio.id.desc())
        .limit(1)
    )
    return tasa.valor_bs_por_usd if tasa else None


def _resolve_portfolio_url(storage: StorageService, stored_value: str | None) -> str | None:
    """Resuelve una URL directa o genera URL firmada temporal para rutas privadas."""
    if not stored_value:
        return None
    if stored_value.startswith(("http://", "https://")):
        return stored_value
    try:
        return storage.create_signed_url(path=stored_value, expires_in=3600)
    except StorageServiceError:
        return None


# ---------------------------------------------------------------------------
# Endpoints Públicos (GET)
# ---------------------------------------------------------------------------


@router.get("/categorias", response_model=list[CategoriaOut], summary="Listar categorías activas")
def listar_categorias_activas(db: Session = Depends(get_db)) -> list[CategoriaOut]:
    """Devuelve todas las categorías activas del catálogo."""
    stmt = (
        select(Categoria)
        .where(Categoria.activo.is_(True))
        .order_by(Categoria.id.asc())
    )
    categorias = db.scalars(stmt).all()
    return [CategoriaOut.model_validate(item) for item in categorias]


@router.get("/paquetes", response_model=list[PaqueteOut], summary="Listar paquetes activos")
def listar_paquetes_activos(
    categoria_id: int | None = Query(default=None, gt=0),
    solo_promociones: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> list[PaqueteOut]:
    """Lista paquetes activos filtrables por categoría o promociones vigentes."""
    stmt = (
        select(Paquete)
        .join(Categoria, Paquete.categoria_id == Categoria.id)
        .where(Paquete.activo.is_(True), Categoria.activo.is_(True))
    )
    if categoria_id is not None:
        stmt = stmt.where(Paquete.categoria_id == categoria_id)
    if solo_promociones:
        now = utc_now()
        stmt = stmt.where(
            Paquete.es_promocion.is_(True),
            or_(
                Paquete.fecha_fin_promocion.is_(None),
                Paquete.fecha_fin_promocion >= now,
            ),
        )

    paquetes = db.scalars(stmt.order_by(Paquete.id.asc())).all()
    tasa_valor = _get_active_rate_value(db)

    resultado: list[PaqueteOut] = []
    for paquete in paquetes:
        out = PaqueteOut.model_validate(paquete)
        if tasa_valor is not None:
            out.precio_bs = (paquete.precio_usd * tasa_valor).quantize(Decimal("0.01"))
        resultado.append(out)
    return resultado


@router.get("/extras", response_model=list[ExtraOut], summary="Listar extras activos")
def listar_extras_activos(db: Session = Depends(get_db)) -> list[ExtraOut]:
    """Lista los servicios o productos adicionales activos."""
    extras = db.scalars(
        select(Extra).where(Extra.activo.is_(True)).order_by(Extra.id.asc())
    ).all()
    return [ExtraOut.model_validate(item) for item in extras]


@router.get("/portafolio", response_model=list[FotoPortafolioOut], summary="Listar portafolio público")
def listar_portafolio_publico(
    categoria_id: int | None = Query(default=None, gt=0),
    db: Session = Depends(get_db),
) -> list[FotoPortafolioOut]:
    """Devuelve fotografías marcadas como publicadas en el portafolio del estudio."""
    stmt = (
        select(FotoSesion)
        .join(SesionFotografica, FotoSesion.sesion_id == SesionFotografica.id)
        .join(Paquete, SesionFotografica.paquete_id == Paquete.id)
        .where(
            FotoSesion.activo.is_(True),
            FotoSesion.publicada_portafolio.is_(True),
            SesionFotografica.activo.is_(True),
        )
    )
    if categoria_id is not None:
        stmt = stmt.where(Paquete.categoria_id == categoria_id)

    fotos = db.scalars(stmt.order_by(FotoSesion.creado_en.desc())).all()
    storage = StorageService()

    resultado: list[FotoPortafolioOut] = []
    for foto in fotos:
        raw_main = foto.url_original or foto.url_marca_agua or foto.url_miniatura
        resultado.append(
            FotoPortafolioOut(
                id=foto.id,
                sesion_id=foto.sesion_id,
                nombre_archivo=foto.nombre_archivo,
                tipo=foto.tipo,
                url_imagen=_resolve_portfolio_url(storage, raw_main),
                url_miniatura=_resolve_portfolio_url(storage, foto.url_miniatura),
                creado_en=foto.creado_en,
            )
        )
    return resultado


@router.get("/tasa-cambio", response_model=TasaCambioOut, summary="Obtener tasa de cambio vigente")
def obtener_tasa_vigente(db: Session = Depends(get_db)) -> TasaCambioOut:
    """Devuelve la tasa de cambio USD -> Bs actualmente activa."""
    tasa = db.scalar(
        select(TasaCambio)
        .where(TasaCambio.activa.is_(True), TasaCambio.activo.is_(True))
        .order_by(TasaCambio.fecha.desc(), TasaCambio.id.desc())
        .limit(1)
    )
    if tasa is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No hay una tasa de cambio activa configurada.",
        )
    return TasaCambioOut.model_validate(tasa)


# ---------------------------------------------------------------------------
# Endpoints Admin: Categorías
# ---------------------------------------------------------------------------


@router.post(
    "/categorias",
    response_model=CategoriaOut,
    status_code=status.HTTP_201_CREATED,
    summary="Crear categoría (admin)",
)
async def crear_categoria(
    request: Request,
    nombre_es: str = Form(..., min_length=2, max_length=120),
    nombre_en: str = Form(..., min_length=2, max_length=120),
    descripcion_es: str | None = Form(default=None),
    descripcion_en: str | None = Form(default=None),
    portada: UploadFile | None = File(default=None),
    admin_user: Usuario = Depends(require_admin),
    db: Session = Depends(get_db),
) -> CategoriaOut:
    """Crea una categoría y opcionalmente optimiza/sube su portada WebP al bucket público."""
    clean_es = nombre_es.strip()
    clean_en = nombre_en.strip()

    duplicada = db.scalar(
        select(Categoria).where(
            or_(Categoria.nombre_es == clean_es, Categoria.nombre_en == clean_en)
        )
    )
    if duplicada is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ya existe una categoría con ese nombre en español o inglés.",
        )

    imagen_url: str | None = None
    if portada is not None and portada.filename:
        file_bytes = await portada.read()
        try:
            imagen_url = StorageService().upload_public_image(
                file_bytes=file_bytes,
                destination_path=f"categorias/{uuid4().hex}.webp",
            )
        except StorageServiceError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=str(exc),
            ) from exc

    categoria = Categoria(
        nombre_es=clean_es,
        nombre_en=clean_en,
        descripcion_es=descripcion_es.strip() if descripcion_es else None,
        descripcion_en=descripcion_en.strip() if descripcion_en else None,
        imagen_portada_url=imagen_url,
    )
    db.add(categoria)
    db.flush()

    bitacora = BitacoraService(db)
    bitacora.registrar_accion(
        accion="CREAR_CATEGORIA",
        modulo="catalogo",
        usuario_id=admin_user.id,
        detalle=f"Categoría #{categoria.id}: {categoria.nombre_es}",
        ip=bitacora.extraer_ip(request),
        commit=False,
    )
    db.commit()
    db.refresh(categoria)
    return CategoriaOut.model_validate(categoria)


@router.patch(
    "/categorias/{categoria_id}",
    response_model=CategoriaOut,
    summary="Actualizar categoría (admin)",
)
async def actualizar_categoria(
    categoria_id: int,
    request: Request,
    nombre_es: str | None = Form(default=None, min_length=2, max_length=120),
    nombre_en: str | None = Form(default=None, min_length=2, max_length=120),
    descripcion_es: str | None = Form(default=None),
    descripcion_en: str | None = Form(default=None),
    portada: UploadFile | None = File(default=None),
    admin_user: Usuario = Depends(require_admin),
    db: Session = Depends(get_db),
) -> CategoriaOut:
    """Actualiza datos y/o imagen de portada de una categoría."""
    categoria = db.get(Categoria, categoria_id)
    if categoria is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Categoría no encontrada.")

    if nombre_es is not None:
        categoria.nombre_es = nombre_es.strip()
    if nombre_en is not None:
        categoria.nombre_en = nombre_en.strip()
    if descripcion_es is not None:
        categoria.descripcion_es = descripcion_es.strip() or None
    if descripcion_en is not None:
        categoria.descripcion_en = descripcion_en.strip() or None

    if portada is not None and portada.filename:
        file_bytes = await portada.read()
        try:
            categoria.imagen_portada_url = StorageService().upload_public_image(
                file_bytes=file_bytes,
                destination_path=f"categorias/{uuid4().hex}.webp",
            )
        except StorageServiceError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=str(exc),
            ) from exc

    bitacora = BitacoraService(db)
    bitacora.registrar_accion(
        accion="ACTUALIZAR_CATEGORIA",
        modulo="catalogo",
        usuario_id=admin_user.id,
        detalle=f"Categoría #{categoria.id} actualizada",
        ip=bitacora.extraer_ip(request),
        commit=False,
    )
    db.commit()
    db.refresh(categoria)
    return CategoriaOut.model_validate(categoria)


@router.delete(
    "/categorias/{categoria_id}",
    response_model=CategoriaOut,
    summary="Eliminar lógicamente una categoría (admin)",
)
def eliminar_categoria(
    categoria_id: int,
    request: Request,
    admin_user: Usuario = Depends(require_admin),
    db: Session = Depends(get_db),
) -> CategoriaOut:
    """Realiza borrado lógico de una categoría."""
    categoria = db.get(Categoria, categoria_id)
    if categoria is None or not categoria.activo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Categoría no encontrada.")

    categoria.marcar_eliminado()
    bitacora = BitacoraService(db)
    bitacora.registrar_accion(
        accion="ELIMINAR_CATEGORIA",
        modulo="catalogo",
        usuario_id=admin_user.id,
        detalle=f"Borrado lógico categoría #{categoria.id}",
        ip=bitacora.extraer_ip(request),
        commit=False,
    )
    db.commit()
    db.refresh(categoria)
    return CategoriaOut.model_validate(categoria)


@router.patch(
    "/categorias/{categoria_id}/restaurar",
    response_model=CategoriaOut,
    summary="Restaurar categoría eliminada (admin)",
)
def restaurar_categoria(
    categoria_id: int,
    request: Request,
    admin_user: Usuario = Depends(require_admin),
    db: Session = Depends(get_db),
) -> CategoriaOut:
    """Restaura una categoría previamente eliminada lógicamente."""
    categoria = db.get(Categoria, categoria_id)
    if categoria is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Categoría no encontrada.")

    categoria.activo = True
    categoria.eliminado_en = None
    categoria.actualizado_en = utc_now()

    bitacora = BitacoraService(db)
    bitacora.registrar_accion(
        accion="RESTAURAR_CATEGORIA",
        modulo="catalogo",
        usuario_id=admin_user.id,
        detalle=f"Restaurada categoría #{categoria.id}",
        ip=bitacora.extraer_ip(request),
        commit=False,
    )
    db.commit()
    db.refresh(categoria)
    return CategoriaOut.model_validate(categoria)


# ---------------------------------------------------------------------------
# Endpoints Admin: Paquetes
# ---------------------------------------------------------------------------


@router.post(
    "/paquetes",
    response_model=PaqueteOut,
    status_code=status.HTTP_201_CREATED,
    summary="Crear paquete fotográfico (admin)",
)
def crear_paquete(
    payload: PaqueteCreate,
    request: Request,
    admin_user: Usuario = Depends(require_admin),
    db: Session = Depends(get_db),
) -> PaqueteOut:
    """Crea un paquete fotográfico asociado a una categoría activa."""
    categoria = db.get(Categoria, payload.categoria_id)
    if categoria is None or not categoria.activo:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Categoría asociada no encontrada o inactiva.",
        )

    paquete = Paquete(**payload.model_dump())
    db.add(paquete)
    db.flush()

    bitacora = BitacoraService(db)
    bitacora.registrar_accion(
        accion="CREAR_PAQUETE",
        modulo="catalogo",
        usuario_id=admin_user.id,
        detalle=f"Paquete #{paquete.id}: {paquete.titulo_es} (${paquete.precio_usd})",
        ip=bitacora.extraer_ip(request),
        commit=False,
    )
    db.commit()
    db.refresh(paquete)
    return PaqueteOut.model_validate(paquete)


@router.patch(
    "/paquetes/{paquete_id}",
    response_model=PaqueteOut,
    summary="Actualizar paquete fotográfico (admin)",
)
def actualizar_paquete(
    paquete_id: int,
    payload: PaqueteUpdate,
    request: Request,
    admin_user: Usuario = Depends(require_admin),
    db: Session = Depends(get_db),
) -> PaqueteOut:
    """Actualiza parcialmente un paquete fotográfico."""
    paquete = db.get(Paquete, paquete_id)
    if paquete is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Paquete no encontrado.")

    updates = payload.model_dump(exclude_unset=True)
    if "categoria_id" in updates:
        cat = db.get(Categoria, updates["categoria_id"])
        if cat is None or not cat.activo:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="La nueva categoría indicada no existe o está inactiva.",
            )

    for field, value in updates.items():
        setattr(paquete, field, value)

    bitacora = BitacoraService(db)
    bitacora.registrar_accion(
        accion="ACTUALIZAR_PAQUETE",
        modulo="catalogo",
        usuario_id=admin_user.id,
        detalle=f"Paquete #{paquete.id} actualizado",
        ip=bitacora.extraer_ip(request),
        commit=False,
    )
    db.commit()
    db.refresh(paquete)
    return PaqueteOut.model_validate(paquete)


@router.delete(
    "/paquetes/{paquete_id}",
    response_model=PaqueteOut,
    summary="Eliminar lógicamente un paquete (admin)",
)
def eliminar_paquete(
    paquete_id: int,
    request: Request,
    admin_user: Usuario = Depends(require_admin),
    db: Session = Depends(get_db),
) -> PaqueteOut:
    """Aplica borrado lógico sobre un paquete."""
    paquete = db.get(Paquete, paquete_id)
    if paquete is None or not paquete.activo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Paquete no encontrado.")

    paquete.marcar_eliminado()
    bitacora = BitacoraService(db)
    bitacora.registrar_accion(
        accion="ELIMINAR_PAQUETE",
        modulo="catalogo",
        usuario_id=admin_user.id,
        detalle=f"Borrado lógico paquete #{paquete.id}",
        ip=bitacora.extraer_ip(request),
        commit=False,
    )
    db.commit()
    db.refresh(paquete)
    return PaqueteOut.model_validate(paquete)


@router.patch(
    "/paquetes/{paquete_id}/restaurar",
    response_model=PaqueteOut,
    summary="Restaurar paquete eliminado (admin)",
)
def restaurar_paquete(
    paquete_id: int,
    request: Request,
    admin_user: Usuario = Depends(require_admin),
    db: Session = Depends(get_db),
) -> PaqueteOut:
    """Restaura un paquete previamente eliminado."""
    paquete = db.get(Paquete, paquete_id)
    if paquete is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Paquete no encontrado.")

    paquete.activo = True
    paquete.eliminado_en = None
    paquete.actualizado_en = utc_now()

    bitacora = BitacoraService(db)
    bitacora.registrar_accion(
        accion="RESTAURAR_PAQUETE",
        modulo="catalogo",
        usuario_id=admin_user.id,
        detalle=f"Restaurado paquete #{paquete.id}",
        ip=bitacora.extraer_ip(request),
        commit=False,
    )
    db.commit()
    db.refresh(paquete)
    return PaqueteOut.model_validate(paquete)


# ---------------------------------------------------------------------------
# Endpoints Admin: Extras
# ---------------------------------------------------------------------------


@router.post(
    "/extras",
    response_model=ExtraOut,
    status_code=status.HTTP_201_CREATED,
    summary="Crear extra (admin)",
)
def crear_extra(
    payload: ExtraCreate,
    request: Request,
    admin_user: Usuario = Depends(require_admin),
    db: Session = Depends(get_db),
) -> ExtraOut:
    """Crea un servicio o producto adicional."""
    extra = Extra(**payload.model_dump())
    db.add(extra)
    db.flush()

    bitacora = BitacoraService(db)
    bitacora.registrar_accion(
        accion="CREAR_EXTRA",
        modulo="catalogo",
        usuario_id=admin_user.id,
        detalle=f"Extra #{extra.id}: {extra.nombre_es} (${extra.precio_usd})",
        ip=bitacora.extraer_ip(request),
        commit=False,
    )
    db.commit()
    db.refresh(extra)
    return ExtraOut.model_validate(extra)


@router.patch(
    "/extras/{extra_id}",
    response_model=ExtraOut,
    summary="Actualizar extra (admin)",
)
def actualizar_extra(
    extra_id: int,
    payload: ExtraUpdate,
    request: Request,
    admin_user: Usuario = Depends(require_admin),
    db: Session = Depends(get_db),
) -> ExtraOut:
    """Actualiza parcialmente un extra."""
    extra = db.get(Extra, extra_id)
    if extra is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Extra no encontrado.")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(extra, field, value)

    bitacora = BitacoraService(db)
    bitacora.registrar_accion(
        accion="ACTUALIZAR_EXTRA",
        modulo="catalogo",
        usuario_id=admin_user.id,
        detalle=f"Extra #{extra.id} actualizado",
        ip=bitacora.extraer_ip(request),
        commit=False,
    )
    db.commit()
    db.refresh(extra)
    return ExtraOut.model_validate(extra)


@router.delete(
    "/extras/{extra_id}",
    response_model=ExtraOut,
    summary="Eliminar lógicamente un extra (admin)",
)
def eliminar_extra(
    extra_id: int,
    request: Request,
    admin_user: Usuario = Depends(require_admin),
    db: Session = Depends(get_db),
) -> ExtraOut:
    """Aplica borrado lógico sobre un extra."""
    extra = db.get(Extra, extra_id)
    if extra is None or not extra.activo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Extra no encontrado.")

    extra.marcar_eliminado()
    bitacora = BitacoraService(db)
    bitacora.registrar_accion(
        accion="ELIMINAR_EXTRA",
        modulo="catalogo",
        usuario_id=admin_user.id,
        detalle=f"Borrado lógico extra #{extra.id}",
        ip=bitacora.extraer_ip(request),
        commit=False,
    )
    db.commit()
    db.refresh(extra)
    return ExtraOut.model_validate(extra)


@router.patch(
    "/extras/{extra_id}/restaurar",
    response_model=ExtraOut,
    summary="Restaurar extra eliminado (admin)",
)
def restaurar_extra(
    extra_id: int,
    request: Request,
    admin_user: Usuario = Depends(require_admin),
    db: Session = Depends(get_db),
) -> ExtraOut:
    """Restaura un extra previamente eliminado."""
    extra = db.get(Extra, extra_id)
    if extra is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Extra no encontrado.")

    extra.activo = True
    extra.eliminado_en = None
    extra.actualizado_en = utc_now()

    bitacora = BitacoraService(db)
    bitacora.registrar_accion(
        accion="RESTAURAR_EXTRA",
        modulo="catalogo",
        usuario_id=admin_user.id,
        detalle=f"Restaurado extra #{extra.id}",
        ip=bitacora.extraer_ip(request),
        commit=False,
    )
    db.commit()
    db.refresh(extra)
    return ExtraOut.model_validate(extra)


# ---------------------------------------------------------------------------
# Endpoints Admin: Tasa de Cambio y Portafolio
# ---------------------------------------------------------------------------


@router.post(
    "/tasa-cambio",
    response_model=TasaCambioOut,
    status_code=status.HTTP_201_CREATED,
    summary="Actualizar tasa de cambio del día (admin)",
)
def actualizar_tasa_cambio(
    payload: TasaCambioCreate,
    request: Request,
    admin_user: Usuario = Depends(require_admin),
    db: Session = Depends(get_db),
) -> TasaCambioOut:
    """Desactiva tasas anteriores y publica una nueva tasa USD -> Bs activa."""
    tasas_previas = db.scalars(
        select(TasaCambio).where(TasaCambio.activa.is_(True))
    ).all()
    for tasa in tasas_previas:
        tasa.activa = False

    nueva_tasa = TasaCambio(
        valor_bs_por_usd=payload.valor_bs_por_usd,
        activa=True,
    )
    db.add(nueva_tasa)
    db.flush()

    bitacora = BitacoraService(db)
    bitacora.registrar_accion(
        accion="ACTUALIZAR_TASA_CAMBIO",
        modulo="catalogo",
        usuario_id=admin_user.id,
        detalle=f"Nueva tasa vigente: {nueva_tasa.valor_bs_por_usd} Bs/USD",
        ip=bitacora.extraer_ip(request),
        commit=False,
    )
    db.commit()
    db.refresh(nueva_tasa)
    return TasaCambioOut.model_validate(nueva_tasa)


@router.patch(
    "/portafolio/{foto_id}",
    response_model=FotoSesionOut,
    summary="Publicar o retirar foto del portafolio público (admin)",
)
def actualizar_visibilidad_portafolio(
    foto_id: int,
    payload: FotoPortafolioUpdate,
    request: Request,
    admin_user: Usuario = Depends(require_admin),
    db: Session = Depends(get_db),
) -> FotoSesionOut:
    """Marca o desmarca una fotografía de sesión como visible en el portafolio público."""
    foto = db.get(FotoSesion, foto_id)
    if foto is None or not foto.activo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Fotografía no encontrada.")

    foto.publicada_portafolio = payload.publicada_portafolio
    bitacora = BitacoraService(db)
    bitacora.registrar_accion(
        accion="ACTUALIZAR_PORTAFOLIO",
        modulo="catalogo",
        usuario_id=admin_user.id,
        detalle=f"Foto #{foto.id} publicada_portafolio={foto.publicada_portafolio}",
        ip=bitacora.extraer_ip(request),
        commit=False,
    )
    db.commit()
    db.refresh(foto)
    return FotoSesionOut.model_validate(foto)
