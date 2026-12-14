"""Servicio inteligente de chatbot contextual por rol (visitante, cliente y admin)."""

from decimal import Decimal, ROUND_HALF_UP
import unicodedata
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.core.database import utc_now
from app.models.estudio import (
    Categoria,
    EstadoPago,
    EstadoSesion,
    Extra,
    Pago,
    Paquete,
    SesionFotografica,
    TasaCambio,
)
from app.models.seguridad import IdiomaEnum, RolNombre, Usuario
from app.schemas.estudio import ChatbotResponse


class ChatbotService:
    """Asistente conversacional que consulta datos reales de PostgreSQL según el rol."""

    def __init__(self, db: Session) -> None:
        self.db = db

    @staticmethod
    def _normalize_text(text: str) -> str:
        """Convierte texto a minúsculas sin acentos para coincidencia robusta de intenciones."""
        normalized = unicodedata.normalize("NFD", text.lower().strip())
        return "".join(ch for ch in normalized if unicodedata.category(ch) != "Mn")

    @staticmethod
    def _quantize_money(value: Decimal) -> Decimal:
        return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

    @staticmethod
    def _detect_language(
        norm_text: str,
        user: Usuario | None,
        requested_lang: IdiomaEnum | None,
    ) -> str:
        if requested_lang is not None:
            return requested_lang.value
        if user is not None:
            return user.idioma.value

        english_hints = (
            "hello",
            "hi ",
            "hey",
            "price",
            "package",
            "packages",
            "delivery",
            "select",
            "how much",
            "home",
        )
        if any(hint in norm_text for hint in english_hints):
            return IdiomaEnum.EN.value
        return IdiomaEnum.ES.value

    def _get_active_rate(self) -> Decimal | None:
        tasa = self.db.scalar(
            select(TasaCambio)
            .where(TasaCambio.activa.is_(True), TasaCambio.activo.is_(True))
            .order_by(TasaCambio.fecha.desc(), TasaCambio.id.desc())
            .limit(1)
        )
        return tasa.valor_bs_por_usd if tasa else None

    def responder(
        self,
        *,
        mensaje: str,
        usuario: Usuario | None = None,
        idioma_solicitado: IdiomaEnum | None = None,
    ) -> ChatbotResponse:
        """Genera una respuesta contextual consultando datos reales de la base de datos."""
        norm = self._normalize_text(mensaje)
        lang = self._detect_language(norm, usuario, idioma_solicitado)

        if usuario is None:
            rol = "visitante"
        elif usuario.rol is not None and usuario.rol.nombre == RolNombre.ADMIN:
            rol = "admin"
        else:
            rol = "cliente"

        if rol == "admin":
            return self._handle_admin(norm=norm, lang=lang, admin_user=usuario)  # type: ignore[arg-type]

        return self._handle_public_or_client(
            norm=norm,
            lang=lang,
            rol=rol,
            cliente=usuario,
        )

    def _handle_public_or_client(
        self,
        *,
        norm: str,
        lang: str,
        rol: str,
        cliente: Usuario | None,
    ) -> ChatbotResponse:
        tasa = self._get_active_rate()
        is_en = lang == IdiomaEnum.EN.value

        # 1. Consulta personal de sesiones/saldo (solo clientes autenticados)
        if cliente is not None and any(
            k in norm
            for k in ("mi sesion", "mis sesiones", "mi saldo", "pendiente", "my session", "balance", "estado")
        ):
            sesiones = self.db.scalars(
                select(SesionFotografica)
                .where(
                    SesionFotografica.cliente_id == cliente.id,
                    SesionFotografica.activo.is_(True),
                )
                .order_by(SesionFotografica.fecha_sesion.desc())
                .limit(5)
            ).all()

            if not sesiones:
                msg = (
                    "You don't have any active photo sessions registered yet."
                    if is_en
                    else "Aún no tienes sesiones fotográficas registradas en tu cuenta."
                )
                return ChatbotResponse(
                    respuesta=msg,
                    rol_detectado=rol,
                    idioma=lang,
                    datos_contexto={"sesiones": []},
                )

            lines = []
            resumen_sesiones: list[dict[str, Any]] = []
            for s in sesiones:
                saldo_bs = (
                    self._quantize_money(s.saldo_pendiente_usd * tasa) if tasa else None
                )
                resumen_sesiones.append(
                    {
                        "codigo": s.codigo_sesion,
                        "estado": s.estado.value,
                        "saldo_pendiente_usd": str(s.saldo_pendiente_usd),
                    }
                )
                if is_en:
                    bs_txt = f" ({saldo_bs} Bs.)" if saldo_bs is not None else ""
                    lines.append(
                        f"- {s.codigo_sesion}: status `{s.estado.value}`, pending balance ${s.saldo_pendiente_usd} USD{bs_txt}"
                    )
                else:
                    bs_txt = f" ({saldo_bs} Bs.)" if saldo_bs is not None else ""
                    lines.append(
                        f"- {s.codigo_sesion}: estado `{s.estado.value}`, saldo pendiente ${s.saldo_pendiente_usd} USD{bs_txt}"
                    )

            header = (
                f"Here are your latest sessions, {cliente.nombre}:\n"
                if is_en
                else f"Estas son tus sesiones más recientes, {cliente.nombre}:\n"
            )
            return ChatbotResponse(
                respuesta=header + "\n".join(lines),
                rol_detectado=rol,
                idioma=lang,
                datos_contexto={"sesiones": resumen_sesiones},
            )

        # 2. Paquetes, precios en USD/Bs, promociones y extras
        if any(
            k in norm
            for k in (
                "paquete",
                "precio",
                "costo",
                "tarifa",
                "cuanto",
                "promo",
                "extra",
                "dolar",
                "usd",
                "bolivar",
                "bs",
                "package",
                "price",
                "cost",
                "rate",
            )
        ):
            paquetes = self.db.scalars(
                select(Paquete)
                .join(Categoria, Paquete.categoria_id == Categoria.id)
                .options(joinedload(Paquete.categoria))
                .where(Paquete.activo.is_(True), Categoria.activo.is_(True))
                .order_by(Paquete.precio_usd.asc())
            ).all()

            extras = self.db.scalars(
                select(Extra).where(Extra.activo.is_(True)).order_by(Extra.precio_usd.asc())
            ).all()

            if not paquetes:
                msg = (
                    "We currently have no active packages published."
                    if is_en
                    else "Por el momento no hay paquetes activos publicados."
                )
                return ChatbotResponse(
                    respuesta=msg,
                    rol_detectado=rol,
                    idioma=lang,
                    datos_contexto={"tasa_bs_por_usd": str(tasa) if tasa else None},
                )

            lines: list[str] = []
            paquetes_ctx: list[dict[str, Any]] = []
            for p in paquetes:
                precio_bs = self._quantize_money(p.precio_usd * tasa) if tasa else None
                paquetes_ctx.append(
                    {
                        "id": p.id,
                        "titulo": p.titulo_en if is_en else p.titulo_es,
                        "precio_usd": str(p.precio_usd),
                        "precio_bs": str(precio_bs) if precio_bs is not None else None,
                        "es_promocion": p.es_promocion,
                    }
                )
                bs_info = f" / {precio_bs} Bs." if precio_bs is not None else ""
                promo_tag = (" [PROMO]" if p.es_promocion else "")
                if is_en:
                    lines.append(
                        f"- {p.titulo_en}{promo_tag} ({p.categoria.nombre_en}): "
                        f"${p.precio_usd} USD{bs_info} | {p.duracion_minutos} min | "
                        f"{p.fotos_incluidas} included photos (extra: ${p.precio_foto_extra_usd} USD)"
                    )
                else:
                    lines.append(
                        f"- {p.titulo_es}{promo_tag} ({p.categoria.nombre_es}): "
                        f"${p.precio_usd} USD{bs_info} | {p.duracion_minutos} min | "
                        f"{p.fotos_incluidas} fotos incluidas (extra: ${p.precio_foto_extra_usd} USD)"
                    )

            extras_txt = ""
            if extras:
                extras_list = ", ".join(
                    f"{e.nombre_en if is_en else e.nombre_es} (${e.precio_usd} USD)"
                    for e in extras
                )
                extras_txt = (
                    f"\nAvailable extras: {extras_list}."
                    if is_en
                    else f"\nExtras disponibles: {extras_list}."
                )

            tasa_header = (
                f"Active exchange rate: {tasa} Bs/USD.\n"
                if (tasa and is_en)
                else (f"Tasa de cambio vigente: {tasa} Bs/USD.\n" if tasa else "")
            )
            title = (
                "Our active photography packages:\n"
                if is_en
                else "Estos son nuestros paquetes fotográficos vigentes:\n"
            )
            return ChatbotResponse(
                respuesta=tasa_header + title + "\n".join(lines) + extras_txt,
                rol_detectado=rol,
                idioma=lang,
                datos_contexto={
                    "tasa_bs_por_usd": str(tasa) if tasa else None,
                    "paquetes": paquetes_ctx,
                },
            )

        # 3. Recargo a domicilio
        if any(
            k in norm
            for k in ("domicilio", "casa", "recargo", "traslado", "ubicacion", "home", "location")
        ):
            paquetes = self.db.scalars(
                select(Paquete).where(Paquete.activo.is_(True)).order_by(Paquete.id.asc())
            ).all()
            porcentajes = sorted({p.porcentaje_domicilio for p in paquetes})
            pct_text = ", ".join(f"{pct}%" for pct in porcentajes) if porcentajes else "0%"

            if is_en:
                resp = (
                    "Yes, we offer on-location / home photo sessions. When booking with "
                    f"home service enabled, a percentage surcharge applies according to the package "
                    f"(currently {pct_text} over the base package price)."
                )
            else:
                resp = (
                    "Sí, realizamos sesiones a domicilio. Al agendar con la modalidad a domicilio, "
                    f"se aplica un recargo porcentual sobre el precio base del paquete "
                    f"(actualmente configurado en {pct_text} según el paquete elegido)."
                )
            return ChatbotResponse(
                respuesta=resp,
                rol_detectado=rol,
                idioma=lang,
                datos_contexto={"porcentajes_domicilio": [str(p) for p in porcentajes]},
            )

        # 4. Pasos para seleccionar fotos y descarga
        if any(
            k in norm
            for k in (
                "seleccion",
                "seleccionar",
                "elegir",
                "escoger",
                "marca de agua",
                "descarga",
                "descargar",
                "select",
                "watermark",
                "download",
                "paso",
                "step",
            )
        ):
            if is_en:
                resp = (
                    "Photo selection & delivery steps:\n"
                    "1. Book your session in the platform.\n"
                    "2. Once completed, we upload watermarked proof previews (status: en_seleccion).\n"
                    "3. Pick your included photos inside your session gallery (any extra photos are automatically added to your total).\n"
                    "4. We retouch your selected photos (status: en_edicion) and upload the clean finals (completada).\n"
                    "5. Once your pending balance is $0 USD, high-resolution downloads unlock automatically."
                )
            else:
                resp = (
                    "Pasos para seleccionar y descargar tus fotos:\n"
                    "1. Agenda tu sesión desde la plataforma.\n"
                    "2. Tras la sesión, subimos tus pruebas con marca de agua (estado: en_seleccion).\n"
                    "3. Elige tus fotos favoritas incluidas en tu paquete (si eliges adicionales, se calcula el costo por foto extra automáticamente).\n"
                    "4. Editamos tu selección (estado: en_edicion) y subimos los archivos finales sin marca de agua (completada).\n"
                    "5. Con tu saldo pendiente en $0 USD, podrás descargar tus fotos finales de forma segura."
                )
            return ChatbotResponse(
                respuesta=resp,
                rol_detectado=rol,
                idioma=lang,
                datos_contexto={},
            )

        # 5. Tiempos de entrega y duración
        if any(
            k in norm
            for k in ("tiempo", "entrega", "demora", "tarda", "duracion", "delivery", "duration", "when")
        ):
            paquetes = self.db.scalars(
                select(Paquete).where(Paquete.activo.is_(True)).order_by(Paquete.duracion_minutos.asc())
            ).all()
            if paquetes:
                min_dur = paquetes[0].duracion_minutos
                max_dur = paquetes[-1].duracion_minutos
                dur_range = f"{min_dur}-{max_dur} min" if min_dur != max_dur else f"{min_dur} min"
            else:
                dur_range = "N/A"

            if is_en:
                resp = (
                    f"Session durations range between {dur_range} depending on the chosen package. "
                    "After your shoot, proof photos are uploaded for online selection, and once you confirm "
                    "your selection, final edited photos are delivered according to the estimated delivery date shown on your session."
                )
            else:
                resp = (
                    f"La duración de las sesiones oscila entre {dur_range} según el paquete elegido. "
                    "Luego de la toma fotográfica subimos tus pruebas para selección en línea y, una vez confirmas tus favoritas, "
                    "entregamos las fotos editadas finales en la fecha estimada indicada en tu sesión."
                )
            return ChatbotResponse(
                respuesta=resp,
                rol_detectado=rol,
                idioma=lang,
                datos_contexto={"duracion_rango": dur_range},
            )

        # 6. Saludos o mensaje general
        nombre_saludo = f" {cliente.nombre}" if cliente else ""
        tasa_info = (
            f" Active rate: {tasa} Bs/USD."
            if (tasa and is_en)
            else (f" Tasa del día: {tasa} Bs/USD." if tasa else "")
        )
        if any(k in norm for k in ("hola", "buen", "saludo", "hello", "hi", "hey")):
            if is_en:
                resp = (
                    f"Hello{nombre_saludo}! Welcome to JhoPhoto-Grapy.{tasa_info} "
                    "Ask me about our packages and prices in USD/Bs, home session surcharges, "
                    "delivery times, or how photo selection works."
                )
            else:
                resp = (
                    f"¡Hola{nombre_saludo}! Bienvenido a JhoPhoto-Grapy.{tasa_info} "
                    "Puedo ayudarte con paquetes y precios en USD/Bs, recargo a domicilio, "
                    "tiempos de entrega o los pasos para seleccionar tus fotos."
                )
        else:
            if is_en:
                resp = (
                    f"I can help you with packages, USD/Bs pricing, home service surcharges, "
                    f"delivery times, and photo selection steps.{tasa_info}"
                )
            else:
                resp = (
                    f"Puedo informarte sobre paquetes, precios en USD y Bs., recargo a domicilio, "
                    f"tiempos de entrega y pasos para seleccionar tus fotos.{tasa_info}"
                )

        return ChatbotResponse(
            respuesta=resp,
            rol_detectado=rol,
            idioma=lang,
            datos_contexto={"tasa_bs_por_usd": str(tasa) if tasa else None},
        )

    def _handle_admin(self, *, norm: str, lang: str, admin_user: Usuario) -> ChatbotResponse:
        """Responde consultas operativas en tiempo real para la administradora."""
        is_en = lang == IdiomaEnum.EN.value
        ahora = utc_now()
        inicio_mes = ahora.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

        wants_pending_edit = any(
            k in norm
            for k in ("editar", "edicion", "pendiente", "cola", "sesion", "trabajo", "edit", "pending")
        )
        wants_revenue = any(
            k in norm
            for k in ("ingreso", "venta", "dinero", "mes", "ganancia", "recaudado", "revenue", "income")
        )
        wants_debtors = any(
            k in norm
            for k in ("saldo", "deuda", "debe", "cobrar", "cliente", "debt", "balance", "owe")
        )

        # Si pregunta específicamente o es saludo/resumen general, consultamos lo necesario
        show_all = not (wants_pending_edit or wants_revenue or wants_debtors)

        sections: list[str] = []
        context_data: dict[str, Any] = {}

        if wants_pending_edit or show_all:
            en_edicion = self.db.scalars(
                select(SesionFotografica)
                .where(
                    SesionFotografica.activo.is_(True),
                    SesionFotografica.estado == EstadoSesion.EN_EDICION,
                )
                .order_by(SesionFotografica.fecha_sesion.asc())
            ).all()
            en_seleccion = int(
                self.db.scalar(
                    select(func.count(SesionFotografica.id)).where(
                        SesionFotografica.activo.is_(True),
                        SesionFotografica.estado == EstadoSesion.EN_SELECCION,
                    )
                )
                or 0
            )
            por_confirmar = int(
                self.db.scalar(
                    select(func.count(SesionFotografica.id)).where(
                        SesionFotografica.activo.is_(True),
                        SesionFotografica.estado == EstadoSesion.PENDIENTE_CONFIRMACION,
                    )
                )
                or 0
            )
            codigos_edicion = [s.codigo_sesion for s in en_edicion]
            context_data["sesiones_en_edicion"] = codigos_edicion
            context_data["sesiones_en_seleccion"] = en_seleccion
            context_data["sesiones_pendiente_confirmacion"] = por_confirmar

            codes_str = ", ".join(codigos_edicion) if codigos_edicion else ("None" if is_en else "Ninguna")
            if is_en:
                sections.append(
                    f"Editing queue: {len(en_edicion)} sessions pending edit ({codes_str}). "
                    f"In selection: {en_seleccion}. Pending confirmation: {por_confirmar}."
                )
            else:
                sections.append(
                    f"Sesiones por editar: {len(en_edicion)} ({codes_str}). "
                    f"En selección: {en_seleccion}. Por confirmar: {por_confirmar}."
                )

        if wants_revenue or show_all:
            ingresos_row = self.db.execute(
                select(
                    func.coalesce(func.sum(Pago.monto_usd), Decimal("0.00")),
                    func.coalesce(func.sum(Pago.monto_bs), Decimal("0.00")),
                ).where(
                    Pago.activo.is_(True),
                    Pago.estado == EstadoPago.VERIFICADO,
                    Pago.creado_en >= inicio_mes,
                )
            ).one()
            ing_usd = self._quantize_money(Decimal(ingresos_row[0]))
            ing_bs = self._quantize_money(Decimal(ingresos_row[1]))
            context_data["ingresos_mes_usd"] = str(ing_usd)
            context_data["ingresos_mes_bs"] = str(ing_bs)

            if is_en:
                sections.append(
                    f"Verified revenue ({ahora.strftime('%Y-%m')}): ${ing_usd} USD / {ing_bs} Bs."
                )
            else:
                sections.append(
                    f"Ingresos verificados ({ahora.strftime('%Y-%m')}): ${ing_usd} USD / {ing_bs} Bs."
                )

        if wants_debtors or show_all:
            con_saldo = self.db.scalars(
                select(SesionFotografica)
                .options(joinedload(SesionFotografica.cliente))
                .where(
                    SesionFotografica.activo.is_(True),
                    SesionFotografica.saldo_pendiente_usd > Decimal("0.00"),
                )
                .order_by(SesionFotografica.saldo_pendiente_usd.desc())
                .limit(10)
            ).all()
            debtors_list = [
                {
                    "codigo": s.codigo_sesion,
                    "cliente": s.cliente.nombre if s.cliente else f"ID {s.cliente_id}",
                    "saldo_pendiente_usd": str(s.saldo_pendiente_usd),
                }
                for s in con_saldo
            ]
            context_data["clientes_saldo_pendiente"] = debtors_list

            if con_saldo:
                detalle = "; ".join(
                    f"{d['cliente']} ({d['codigo']}: ${d['saldo_pendiente_usd']} USD)"
                    for d in debtors_list
                )
                sections.append(
                    f"Clients with pending balance ({len(con_saldo)}): {detalle}."
                    if is_en
                    else f"Clientes con saldo pendiente ({len(con_saldo)}): {detalle}."
                )
            else:
                sections.append(
                    "No clients currently have a pending balance."
                    if is_en
                    else "Actualmente no hay clientes con saldo pendiente."
                )

        prefix = (
            f"Operational status ({admin_user.nombre}):\n"
            if is_en
            else f"Estado operativo en tiempo real ({admin_user.nombre}):\n"
        )
        return ChatbotResponse(
            respuesta=prefix + "\n".join(f"- {sec}" for sec in sections),
            rol_detectado="admin",
            idioma=lang,
            datos_contexto=context_data,
        )
