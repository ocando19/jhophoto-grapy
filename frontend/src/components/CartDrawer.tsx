"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calendar,
  CheckCircle2,
  Home,
  MessageCircle,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react";
import { ApiError, apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { useLanguage } from "@/context/LanguageContext";
import type { SesionFotografica } from "@/types/studio";

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  exchangeRate?: number | null;
}

const STUDIO_WHATSAPP =
  process.env.NEXT_PUBLIC_STUDIO_WHATSAPP?.replace(/\D/g, "") || "584120000000";

export function CartDrawer({ isOpen, onClose, exchangeRate }: CartDrawerProps) {
  const router = useRouter();
  const { language, t } = useLanguage();
  const { isAuthenticated, token, user } = useAuth();
  const {
    paquete,
    esDomicilio,
    extras,
    subtotalPaqueteUsd,
    recargoDomicilioUsd,
    extrasTotalUsd,
    totalUsd,
    toggleDomicilio,
    removeExtra,
    clearCart,
  } = useCart();

  const [fechaSesion, setFechaSesion] = useState("");
  const [notas, setNotas] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdSession, setCreatedSession] = useState<SesionFotografica | null>(null);
  const [whatsappSummary, setWhatsappSummary] = useState<string>("");

  if (!isOpen) return null;

  const isEn = language === "en";
  const totalBs = exchangeRate ? (totalUsd * exchangeRate).toFixed(2) : null;

  const handleRequestSession = async () => {
    if (!paquete) return;
    setErrorMsg(null);

    if (!isAuthenticated || !token) {
      onClose();
      router.push("/login?redirect=/carrito");
      return;
    }

    if (!fechaSesion) {
      setErrorMsg(
        isEn
          ? "Please select a preferred date and time for your session."
          : "Selecciona una fecha y hora tentativa para tu sesión.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const isoDate = new Date(fechaSesion).toISOString();
      const created = await apiFetch<SesionFotografica>("/sesiones", {
        method: "POST",
        token,
        body: JSON.stringify({
          paquete_id: paquete.id,
          es_domicilio: esDomicilio,
          fecha_sesion: isoDate,
          extras_ids: extras.map((e) => e.id),
          notas_cliente: notas.trim() || null,
        }),
      });

      const pkgTitle = isEn ? paquete.titulo_en : paquete.titulo_es;
      const extrasText =
        extras.length > 0
          ? extras.map((e) => (isEn ? e.nombre_en : e.nombre_es)).join(", ")
          : isEn
            ? "None"
            : "Ninguno";

      const msg = isEn
        ? `Hello jhophoto_grapy! I just requested session ${created.codigo_sesion} (${user?.nombre ?? ""}). Package: ${pkgTitle}. Home service: ${esDomicilio ? "Yes" : "No"}. Extras: ${extrasText}. Preferred date: ${fechaSesion.replace("T", " ")}. Total: $${created.total_usd} USD (${created.total_bs} Bs). Let's coordinate the final schedule!`
        : `¡Hola jhophoto_grapy! Acabo de solicitar la sesión ${created.codigo_sesion} (${user?.nombre ?? ""}). Paquete: ${pkgTitle}. A domicilio: ${esDomicilio ? "Sí" : "No"}. Extras: ${extrasText}. Fecha tentativa: ${fechaSesion.replace("T", " ")}. Total: $${created.total_usd} USD (${created.total_bs} Bs). ¡Quedo atento para coordinar día y hora!`;

      setWhatsappSummary(msg);
      setCreatedSession(created);
      clearCart();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg(
          isEn ? "Could not submit your session request." : "No se pudo enviar la solicitud.",
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappUrl = `https://wa.me/${STUDIO_WHATSAPP}?text=${encodeURIComponent(whatsappSummary)}`;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className="soft-glass-elevated relative z-10 flex h-full w-full max-w-md flex-col justify-between rounded-l-3xl p-6"
        aria-label={t.cart.title}
      >
        <div className="flex items-center justify-between border-b border-[var(--brand-border)] pb-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-[var(--brand-accent)]" />
            <h2 className="font-editorial text-xl font-semibold">{t.cart.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-[var(--brand-text-muted)] transition hover:bg-white/10 hover:text-[var(--brand-text)]"
            aria-label="Cerrar carrito"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="my-5 flex-1 space-y-5 overflow-y-auto pr-1">
          {createdSession ? (
            <div className="space-y-4 rounded-2xl border border-[var(--brand-secondary)]/40 bg-[var(--brand-secondary)]/10 p-5">
              <div className="flex items-center gap-2.5 text-[var(--brand-secondary)]">
                <CheckCircle2 className="h-6 w-6 shrink-0" />
                <h3 className="font-editorial text-lg font-semibold">
                  {isEn ? "Session Requested!" : "¡Solicitud Enviada!"}
                </h3>
              </div>
              <p className="text-xs leading-relaxed text-[var(--brand-text-muted)]">
                {isEn
                  ? `Session code ${createdSession.codigo_sesion} was registered. Total: $${createdSession.total_usd} USD (${createdSession.total_bs} Bs).`
                  : `Tu solicitud ${createdSession.codigo_sesion} fue registrada correctamente. Total: $${createdSession.total_usd} USD (${createdSession.total_bs} Bs).`}
              </p>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-xs font-semibold text-white transition hover:bg-emerald-500"
              >
                <MessageCircle className="h-4 w-4" />
                <span>
                  {isEn ? "Send summary via WhatsApp" : "Enviar resumen por WhatsApp"}
                </span>
              </a>
              <Link
                href={`/mi-cuenta/sesion/${createdSession.id}`}
                onClick={() => {
                  setCreatedSession(null);
                  onClose();
                }}
                className="inline-flex w-full items-center justify-center rounded-2xl border border-[var(--brand-border)] px-4 py-2.5 text-xs font-semibold transition hover:border-[var(--brand-accent)]"
              >
                {isEn ? "View my session" : "Ver mi sesión"}
              </Link>
            </div>
          ) : !paquete ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--brand-border)] px-6 py-12 text-center">
              <ShoppingBag className="mb-3 h-10 w-10 text-[var(--brand-text-muted)] opacity-60" />
              <p className="text-sm text-[var(--brand-text-muted)]">{t.cart.empty}</p>
              <Link
                href="/paquetes"
                onClick={onClose}
                className="mt-4 inline-flex items-center rounded-full bg-[var(--brand-accent)] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[var(--brand-accent-hover)]"
              >
                {t.cart.browsePackages}
              </Link>
            </div>
          ) : (
            <>
              <div className="rounded-2xl border border-[var(--brand-border)] bg-black/15 p-4">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--brand-secondary)]">
                  {t.cart.selectedPackage}
                </span>
                <div className="mt-1 flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-editorial text-lg font-medium">
                      {isEn ? paquete.titulo_en : paquete.titulo_es}
                    </h3>
                    <p className="mt-0.5 text-xs text-[var(--brand-text-muted)]">
                      {paquete.duracion_minutos} {t.home.minutes} · {paquete.fotos_incluidas}{" "}
                      {t.home.includedPhotos}
                    </p>
                  </div>
                  <span className="text-sm font-semibold">${subtotalPaqueteUsd.toFixed(2)}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={toggleDomicilio}
                className="flex w-full items-center justify-between rounded-2xl border border-[var(--brand-border)] p-4 text-left transition hover:border-[var(--brand-accent)]/60"
              >
                <div className="flex items-start gap-3">
                  <Home className="mt-0.5 h-4 w-4 text-[var(--brand-accent)]" />
                  <div>
                    <p className="text-sm font-medium">{t.cart.homeServiceLabel}</p>
                    <p className="text-xs text-[var(--brand-text-muted)]">
                      +{Number(paquete.porcentaje_domicilio)}% · {t.cart.homeServiceDesc}
                    </p>
                  </div>
                </div>
                <span
                  className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition ${
                    esDomicilio ? "bg-[var(--brand-accent)]" : "bg-neutral-600/50"
                  }`}
                >
                  <span
                    className={`h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      esDomicilio ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </span>
              </button>

              {extras.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--brand-text-muted)]">
                    {t.cart.extrasLabel}
                  </h4>
                  {extras.map((extra) => (
                    <div
                      key={extra.id}
                      className="flex items-center justify-between rounded-xl border border-[var(--brand-border)] px-3.5 py-2.5 text-sm"
                    >
                      <span>{isEn ? extra.nombre_en : extra.nombre_es}</span>
                      <div className="flex items-center gap-2.5">
                        <span className="font-medium">${Number(extra.precio_usd).toFixed(2)}</span>
                        <button
                          type="button"
                          onClick={() => removeExtra(extra.id)}
                          className="text-[var(--brand-text-muted)] transition hover:text-red-400"
                          aria-label={t.home.removeExtra}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {isAuthenticated && (
                <div className="space-y-3 rounded-2xl border border-[var(--brand-border)] p-4">
                  <div>
                    <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-[var(--brand-text-muted)]">
                      <Calendar className="h-3.5 w-3.5 text-[var(--brand-secondary)]" />
                      <span>{isEn ? "Preferred date & time" : "Fecha y hora tentativa"}</span>
                    </label>
                    <input
                      type="datetime-local"
                      value={fechaSesion}
                      onChange={(e) => setFechaSesion(e.target.value)}
                      className="w-full rounded-xl border border-[var(--brand-border)] bg-transparent px-3 py-2 text-xs outline-none focus:border-[var(--brand-accent)]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--brand-text-muted)]">
                      {isEn ? "Session notes (optional)" : "Notas o temática (opcional)"}
                    </label>
                    <textarea
                      rows={2}
                      value={notas}
                      onChange={(e) => setNotas(e.target.value)}
                      placeholder={
                        isEn
                          ? "Location details, outfit ideas..."
                          : "Dirección si es a domicilio, estilo deseado..."
                      }
                      className="w-full rounded-xl border border-[var(--brand-border)] bg-transparent px-3 py-2 text-xs outline-none focus:border-[var(--brand-accent)]"
                    />
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                  {errorMsg}
                </div>
              )}
            </>
          )}
        </div>

        {paquete && !createdSession && (
          <div className="space-y-4 border-t border-[var(--brand-border)] pt-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[var(--brand-text-muted)]">
                <span>{t.cart.basePrice}</span>
                <span>${subtotalPaqueteUsd.toFixed(2)}</span>
              </div>
              {esDomicilio && (
                <div className="flex justify-between text-[var(--brand-text-muted)]">
                  <span>{t.cart.homeSurcharge}</span>
                  <span>+${recargoDomicilioUsd.toFixed(2)}</span>
                </div>
              )}
              {extrasTotalUsd > 0 && (
                <div className="flex justify-between text-[var(--brand-text-muted)]">
                  <span>{t.cart.extrasTotal}</span>
                  <span>+${extrasTotalUsd.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-[var(--brand-border)] pt-2 text-base font-semibold">
                <span>{t.cart.totalUsd}</span>
                <span className="text-[var(--brand-secondary)]">${totalUsd.toFixed(2)} USD</span>
              </div>
              {totalBs && (
                <div className="flex justify-between text-xs text-[var(--brand-text-muted)]">
                  <span>{t.cart.totalBs}</span>
                  <span>{totalBs} Bs.</span>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleRequestSession()}
                className="inline-flex w-full items-center justify-center rounded-2xl bg-[var(--brand-accent)] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
              >
                {submitting
                  ? t.auth.loading
                  : isEn
                    ? "Request Session"
                    : "Solicitar Sesión"}
              </button>
              <Link
                href="/carrito"
                onClick={onClose}
                className="w-full rounded-xl py-1.5 text-center text-xs font-medium text-[var(--brand-secondary)] hover:underline"
              >
                {isEn ? "Open full cart view" : "Ver carrito completo"}
              </Link>
              <button
                type="button"
                onClick={clearCart}
                className="w-full rounded-xl py-1.5 text-xs text-[var(--brand-text-muted)] transition hover:text-[var(--brand-text)]"
              >
                {t.cart.clear}
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
