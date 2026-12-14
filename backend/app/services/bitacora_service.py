"""Servicio para auditoría en seguridad.bitacoras y notificaciones bilingües."""

from collections.abc import Sequence

from fastapi import Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.estudio import Notificacion
from app.models.seguridad import Bitacora, Rol, RolNombre, Usuario


class BitacoraService:
    """Centraliza el registro de auditoría y envío de notificaciones bilingües (ES/EN)."""

    def __init__(self, db: Session) -> None:
        self.db = db

    @staticmethod
    def extraer_ip(request: Request | None) -> str | None:
        """Obtiene la IP del cliente considerando cabeceras de proxy reverso."""
        if request is None:
            return None
        forwarded_for = request.headers.get("x-forwarded-for")
        if forwarded_for:
            return forwarded_for.split(",")[0].strip()
        real_ip = request.headers.get("x-real-ip")
        if real_ip:
            return real_ip.strip()
        if request.client:
            return request.client.host
        return None

    def registrar_accion(
        self,
        *,
        accion: str,
        modulo: str,
        usuario_id: int | None = None,
        detalle: str | None = None,
        ip: str | None = None,
        commit: bool = True,
    ) -> Bitacora:
        """Inserta un registro de auditoría en seguridad.bitacoras."""
        registro = Bitacora(
            usuario_id=usuario_id,
            accion=accion.strip().upper(),
            modulo=modulo.strip().lower(),
            detalle=detalle,
            ip=ip,
        )
        self.db.add(registro)
        if commit:
            self.db.commit()
            self.db.refresh(registro)
        else:
            self.db.flush()
        return registro

    def crear_notificacion(
        self,
        *,
        usuario_id: int,
        titulo_es: str,
        titulo_en: str,
        mensaje_es: str,
        mensaje_en: str,
        enlace: str | None = None,
        commit: bool = True,
    ) -> Notificacion:
        """Crea una notificación bilingüe (ES/EN) para un usuario específico."""
        notificacion = Notificacion(
            usuario_id=usuario_id,
            titulo_es=titulo_es.strip(),
            titulo_en=titulo_en.strip(),
            mensaje_es=mensaje_es.strip(),
            mensaje_en=mensaje_en.strip(),
            enlace=enlace,
        )
        self.db.add(notificacion)
        if commit:
            self.db.commit()
            self.db.refresh(notificacion)
        else:
            self.db.flush()
        return notificacion

    def crear_notificaciones_masivas(
        self,
        *,
        usuarios_ids: Sequence[int],
        titulo_es: str,
        titulo_en: str,
        mensaje_es: str,
        mensaje_en: str,
        enlace: str | None = None,
        commit: bool = True,
    ) -> list[Notificacion]:
        """Crea notificaciones bilingües para múltiples usuarios en un único lote."""
        unique_ids = list(dict.fromkeys(usuarios_ids))
        notificaciones = [
            Notificacion(
                usuario_id=uid,
                titulo_es=titulo_es.strip(),
                titulo_en=titulo_en.strip(),
                mensaje_es=mensaje_es.strip(),
                mensaje_en=mensaje_en.strip(),
                enlace=enlace,
            )
            for uid in unique_ids
        ]
        if not notificaciones:
            return []

        self.db.add_all(notificaciones)
        if commit:
            self.db.commit()
            for item in notificaciones:
                self.db.refresh(item)
        else:
            self.db.flush()
        return notificaciones

    def notificar_administradores(
        self,
        *,
        titulo_es: str,
        titulo_en: str,
        mensaje_es: str,
        mensaje_en: str,
        enlace: str | None = None,
        commit: bool = True,
    ) -> list[Notificacion]:
        """Envía una notificación bilingüe a todos los administradores activos."""
        stmt = (
            select(Usuario.id)
            .join(Rol, Usuario.rol_id == Rol.id)
            .where(
                Rol.nombre == RolNombre.ADMIN,
                Rol.activo.is_(True),
                Usuario.activo.is_(True),
            )
        )
        admin_ids = list(self.db.scalars(stmt).all())
        return self.crear_notificaciones_masivas(
            usuarios_ids=admin_ids,
            titulo_es=titulo_es,
            titulo_en=titulo_en,
            mensaje_es=mensaje_es,
            mensaje_en=mensaje_en,
            enlace=enlace,
            commit=commit,
        )
