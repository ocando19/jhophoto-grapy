"""Router de autenticación, registro, perfil y dependencias de autorización."""

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    password_needs_rehash,
    verify_password,
    verify_turnstile_token,
)
from app.models.seguridad import Rol, RolNombre, Usuario
from app.schemas.auth import (
    LoginRequest,
    ProfileUpdateRequest,
    RegisterClienteRequest,
    SetupAdminRequest,
    TokenResponse,
    UsuarioOut,
)
from app.services.bitacora_service import BitacoraService

router = APIRouter(prefix="/auth", tags=["Autenticación"])

bearer_scheme = HTTPBearer(auto_error=False)


def _get_or_create_role(db: Session, role_name: RolNombre, descripcion: str) -> Rol:
    """Obtiene un rol activo por nombre o lo crea si aún no existe."""
    rol = db.scalar(select(Rol).where(Rol.nombre == role_name))
    if rol is None:
        rol = Rol(nombre=role_name, descripcion=descripcion)
        db.add(rol)
        db.flush()
    elif not rol.activo:
        rol.activo = True
        rol.eliminado_en = None
        db.flush()
    return rol


def _load_user_with_role(db: Session, user_id: int) -> Usuario | None:
    """Carga un usuario activo junto con su relación de rol."""
    stmt = (
        select(Usuario)
        .options(joinedload(Usuario.rol))
        .where(Usuario.id == user_id, Usuario.activo.is_(True))
    )
    return db.scalar(stmt)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Usuario:
    """Dependencia que valida el JWT Bearer y retorna el usuario activo autenticado."""
    auth_error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="No autenticado o token inválido.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise auth_error

    payload = decode_access_token(credentials.credentials)
    try:
        user_id = int(payload["sub"])
    except (KeyError, TypeError, ValueError) as exc:
        raise auth_error from exc

    usuario = _load_user_with_role(db, user_id)
    if usuario is None or usuario.rol is None or not usuario.rol.activo:
        raise auth_error

    return usuario


def get_optional_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Usuario | None:
    """Retorna el usuario autenticado si existe un Bearer válido, o None para visitantes."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        return None
    try:
        payload = decode_access_token(credentials.credentials)
        user_id = int(payload["sub"])
    except (HTTPException, KeyError, TypeError, ValueError):
        return None

    usuario = _load_user_with_role(db, user_id)
    if usuario is None or usuario.rol is None or not usuario.rol.activo:
        return None
    return usuario


def require_admin(current_user: Usuario = Depends(get_current_user)) -> Usuario:
    """Dependencia que restringe el acceso únicamente a usuarios con rol admin."""
    if current_user.rol is None or current_user.rol.nombre != RolNombre.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acceso denegado: se requieren permisos de administrador.",
        )
    return current_user


@router.post(
    "/registro",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Registro público de clientes",
)
async def register_cliente(
    payload: RegisterClienteRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> TokenResponse:
    """Registra una nueva cuenta de cliente validando Cloudflare Turnstile."""
    bitacora = BitacoraService(db)
    client_ip = bitacora.extraer_ip(request)

    turnstile_ok = await verify_turnstile_token(
        payload.turnstile_token,
        remote_ip=client_ip,
    )
    if not turnstile_ok:
        bitacora.registrar_accion(
            accion="REGISTRO_BLOQUEADO_TURNSTILE",
            modulo="auth",
            detalle=f"Fallo verificación Turnstile para {payload.correo}",
            ip=client_ip,
        )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Validación de seguridad (Turnstile) inválida o expirada.",
        )

    existing_user = db.scalar(select(Usuario).where(Usuario.correo == payload.correo))
    if existing_user is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ya existe una cuenta registrada con este correo electrónico.",
        )

    rol_cliente = _get_or_create_role(
        db,
        RolNombre.CLIENTE,
        "Cliente del estudio fotográfico",
    )

    nuevo_usuario = Usuario(
        correo=payload.correo,
        password_hash=hash_password(payload.password),
        nombre=payload.nombre,
        telefono=payload.telefono,
        idioma=payload.idioma,
        tema=payload.tema,
        rol_id=rol_cliente.id,
    )
    db.add(nuevo_usuario)
    db.flush()

    bitacora.registrar_accion(
        accion="REGISTRO_CLIENTE",
        modulo="auth",
        usuario_id=nuevo_usuario.id,
        detalle=f"Cliente registrado: {nuevo_usuario.correo}",
        ip=client_ip,
        commit=False,
    )
    bitacora.crear_notificacion(
        usuario_id=nuevo_usuario.id,
        titulo_es="¡Bienvenido a JhoPhoto-Grapy!",
        titulo_en="Welcome to JhoPhoto-Grapy!",
        mensaje_es="Tu cuenta ha sido creada exitosamente. Ya puedes explorar paquetes y agendar tu sesión.",
        mensaje_en="Your account has been created successfully. You can now explore packages and book your session.",
        enlace="/paquetes",
        commit=False,
    )
    db.commit()

    usuario_cargado = _load_user_with_role(db, nuevo_usuario.id)
    assert usuario_cargado is not None

    access_token = create_access_token(
        subject=usuario_cargado.id,
        extra_claims={"rol": usuario_cargado.rol.nombre.value},
    )
    return TokenResponse(
        access_token=access_token,
        usuario=UsuarioOut.model_validate(usuario_cargado),
    )


@router.post(
    "/login",
    response_model=TokenResponse,
    summary="Inicio de sesión con correo y contraseña",
)
def login(
    payload: LoginRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> TokenResponse:
    """Autentica un usuario con correo/contraseña y devuelve un token JWT."""
    bitacora = BitacoraService(db)
    client_ip = bitacora.extraer_ip(request)

    usuario = db.scalar(
        select(Usuario)
        .options(joinedload(Usuario.rol))
        .where(Usuario.correo == payload.correo)
    )

    invalid_credentials_exc = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Correo o contraseña incorrectos.",
        headers={"WWW-Authenticate": "Bearer"},
    )

    if (
        usuario is None
        or not usuario.activo
        or usuario.rol is None
        or not usuario.rol.activo
        or not usuario.password_hash
    ):
        bitacora.registrar_accion(
            accion="LOGIN_FALLIDO",
            modulo="auth",
            usuario_id=usuario.id if usuario else None,
            detalle=f"Intento de acceso fallido para {payload.correo}",
            ip=client_ip,
        )
        raise invalid_credentials_exc

    if not verify_password(payload.password, usuario.password_hash):
        bitacora.registrar_accion(
            accion="LOGIN_FALLIDO",
            modulo="auth",
            usuario_id=usuario.id,
            detalle=f"Contraseña incorrecta para {payload.correo}",
            ip=client_ip,
        )
        raise invalid_credentials_exc

    if password_needs_rehash(usuario.password_hash):
        usuario.password_hash = hash_password(payload.password)

    bitacora.registrar_accion(
        accion="LOGIN_EXITOSO",
        modulo="auth",
        usuario_id=usuario.id,
        detalle=f"Inicio de sesión exitoso ({usuario.rol.nombre.value})",
        ip=client_ip,
        commit=False,
    )
    db.commit()
    db.refresh(usuario)

    access_token = create_access_token(
        subject=usuario.id,
        extra_claims={"rol": usuario.rol.nombre.value},
    )
    return TokenResponse(
        access_token=access_token,
        usuario=UsuarioOut.model_validate(usuario),
    )


@router.post(
    "/admin-inicial",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Creación única del administrador inicial",
)
def setup_initial_admin(
    payload: SetupAdminRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> TokenResponse:
    """Crea el primer usuario administrador únicamente si no existe ninguno activo."""
    bitacora = BitacoraService(db)
    client_ip = bitacora.extraer_ip(request)

    existing_admin = db.scalar(
        select(Usuario.id)
        .join(Rol, Usuario.rol_id == Rol.id)
        .where(
            Rol.nombre == RolNombre.ADMIN,
            Rol.activo.is_(True),
            Usuario.activo.is_(True),
        )
        .limit(1)
    )
    if existing_admin is not None:
        bitacora.registrar_accion(
            accion="INTENTO_ADMIN_INICIAL_DUPLICADO",
            modulo="auth",
            detalle=f"Intento rechazado para {payload.correo}: ya existe un admin.",
            ip=client_ip,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Ya existe un usuario administrador configurado en el sistema.",
        )

    existing_email = db.scalar(select(Usuario).where(Usuario.correo == payload.correo))
    if existing_email is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="El correo electrónico ya está registrado.",
        )

    rol_admin = _get_or_create_role(
        db,
        RolNombre.ADMIN,
        "Administrador del estudio fotográfico",
    )

    admin_user = Usuario(
        correo=payload.correo,
        password_hash=hash_password(payload.password),
        nombre=payload.nombre,
        telefono=payload.telefono,
        idioma=payload.idioma,
        tema=payload.tema,
        rol_id=rol_admin.id,
    )
    db.add(admin_user)
    db.flush()

    bitacora.registrar_accion(
        accion="CREAR_ADMIN_INICIAL",
        modulo="auth",
        usuario_id=admin_user.id,
        detalle=f"Administrador inicial creado: {admin_user.correo}",
        ip=client_ip,
        commit=False,
    )
    db.commit()

    admin_cargado = _load_user_with_role(db, admin_user.id)
    assert admin_cargado is not None

    access_token = create_access_token(
        subject=admin_cargado.id,
        extra_claims={"rol": admin_cargado.rol.nombre.value},
    )
    return TokenResponse(
        access_token=access_token,
        usuario=UsuarioOut.model_validate(admin_cargado),
    )


@router.get(
    "/me",
    response_model=UsuarioOut,
    summary="Obtener perfil del usuario autenticado",
)
def get_my_profile(current_user: Usuario = Depends(get_current_user)) -> UsuarioOut:
    """Devuelve los datos del perfil del usuario autenticado."""
    return UsuarioOut.model_validate(current_user)


@router.patch(
    "/me",
    response_model=UsuarioOut,
    summary="Actualizar perfil del usuario autenticado",
)
def update_my_profile(
    payload: ProfileUpdateRequest,
    request: Request,
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UsuarioOut:
    """Actualiza idioma, tema oscuro/claro y datos personales del usuario autenticado."""
    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        return UsuarioOut.model_validate(current_user)

    new_password = updates.pop("password", None)
    if new_password:
        current_user.password_hash = hash_password(new_password)

    for field, value in updates.items():
        setattr(current_user, field, value)

    updated_fields = sorted(list(updates.keys()) + (["password"] if new_password else []))
    bitacora = BitacoraService(db)
    bitacora.registrar_accion(
        accion="ACTUALIZAR_PERFIL",
        modulo="auth",
        usuario_id=current_user.id,
        detalle=f"Campos actualizados: {', '.join(updated_fields)}",
        ip=bitacora.extraer_ip(request),
        commit=False,
    )
    db.commit()

    usuario_actualizado = _load_user_with_role(db, current_user.id)
    assert usuario_actualizado is not None
    return UsuarioOut.model_validate(usuario_actualizado)
