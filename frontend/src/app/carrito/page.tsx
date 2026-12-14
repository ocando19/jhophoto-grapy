"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Home,
  MessageCircle,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { ApiError, apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { useLanguage } from "@/context/LanguageContext";
import type { SesionFotografica, TasaCambio } from "@/types/studio";

const STUDIO_WHATSAPP =
  process.env.NEXT_PUBLIC_STUDIO_WHATSAPP?.replace(/\D/g, "") || "584120000000";

export default function CarritoPage() {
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

  const [exchangeRate, setExchangeRate] = useState<number | null>(null);
  const [fechaSesion, setFechaSesion] = useState("");
  const [notas, setNotas] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdSession, setCreatedSession] = useState<SesionFotografica | null>(null);
  const [whatsappSummary, setWhatsappSummary] = useState("");

  useEffect(() => {
    let active = true;
    apiFetch<TasaCambio>("/catalogo/tasa-cambio")
      .then((res) => {
        if (active) setExchangeRate(Number(res.valor_bs_por_usd));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const isEn = language === "en";
  const totalBs = exchangeRate ? (totalUsd * exchangeRate).toFixed(2) : null;

  const handleSubmit = async () => {
    if (!paquete) return;
    setErrorMsg(null);

    if (!isAuthenticated || !token) {
      router.push("/login?redirect=/carrito");
      return;
    }

    if (!fechaSesion) {
      setErrorMsg(
        isEn
          ? "Please select a preferred date and time for your session."
          : "Indica una fecha y hora tentativa para agendar tu sesión.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const created = await apiFetch<SesionFotografica>("/sesiones", {
        method: "POST",
        token,
        body: JSON.stringify({
          paquete_id: paquete.id,
          es_domicilio: esDomicilio,
          fecha_sesion: new Date(fechaSesion).toISOString(),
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
        ? `Hello jhophoto_grapy! I requested session ${created.codigo_sesion} (${user?.nombre ?? ""}). Package: ${pkgTitle}. Home service: ${esDomicilio ? "Yes" : "No"}. Extras: ${extrasText}. Preferred date: ${fechaSesion.replace("T", " ")}. Total: $${created.total_usd} USD (${created.total_bs} Bs).`
        : `¡Hola jhophoto_grapy! Solicité la sesión ${created.codigo_sesion} (${user?.nombre ?? ""}). Paquete: ${pkgTitle}. A domicilio: ${esDomicilio ? "Sí" : "No"}. Extras: ${extrasText}. Fecha tentativa: ${fechaSesion.replace("T", " ")}. Total: $${created.total_usd} USD (${created.total_bs} Bs).`;

      setWhatsappSummary(msg);
      setCreatedSession(created);
      clearCart();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg(
          isEn ? "Could not submit your request." : "Error al enviar la solicitud de sesión.",
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappUrl = `https://wa.me/${STUDIO_WHATSAPP}?text=${encodeURIComponent(whatsappSummary)}`;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <Link
        href="/paquetes"
        className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--brand-text-muted)] transition hover:text-[var(--brand-text)]"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>{isEn ? "Back to packages" : "Volver a paquetes"}</span>
      </Link>

      <h1 className="font-editorial mt-4 text-3xl font-semibold sm:text-4xl">{t.cart.title}</h1>

      {createdSession ? (
        <div className="soft-glass mt-8 rounded-3xl p-8">
          <div className="flex items-center gap-3 text-[var(--brand-secondary)]">
            <CheckCircle2 className="h-8 w-8" />
            <div>
              <h2 className="font-editorial text-2xl font-semibold">
                {isEn ? "Session Request Confirmed" : "¡Solicitud de Sesión Confirmada!"}
              </h2>
              <p className="text-xs text-[var(--brand-text-muted)]">
                {createdSession.codigo_sesion}
              </p>
            </div>
          </div>

          <p className="mt-4 text-sm text-[var(--brand-text-muted)]">
            {isEn
              ? `Your session has been created with total $${createdSession.total_usd} USD (${createdSession.total_bs} Bs). Send the summary via WhatsApp to coordinate final date & time.`
              : `Tu sesión fue creada por un total de $${createdSession.total_usd} USD (${createdSession.total_bs} Bs). Envía tu resumen por WhatsApp para confirmar día y hora exacta con jhophoto_grapy.`}
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-emerald-500"
            >
              <MessageCircle className="h-4 w-4" />
              <span>{isEn ? "Send summary via WhatsApp" : "Enviar resumen por WhatsApp"}</span>
            </a>
            <Link
              href={`/mi-cuenta/sesion/${createdSession.id}`}
              className="inline-flex items-center rounded-2xl bg-[var(--brand-accent)] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[var(--brand-accent-hover)]"
            >
              {isEn ? "Go to my session" : "Ir a mi sesión"}
            </Link>
          </div>
        </div>
      ) : !paquete ? (
        <div className="soft-glass mt-8 flex flex-col items-center rounded-3xl p-12 text-center">
          <ShoppingBag className="mb-3 h-12 w-12 text-[var(--brand-text-muted)] opacity-60" />
          <p className="text-sm text-[var(--brand-text-muted)]">{t.cart.empty}</p>
          <Link
            href="/paquetes"
            className="mt-5 inline-flex items-center rounded-2xl bg-[var(--brand-accent)] px-6 py-3 text-sm font-semibold text-white"
          >
            {t.cart.browsePackages}
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <div className="soft-glass rounded-3xl p-6">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--brand-secondary)]">
                {t.cart.selectedPackage}
              </span>
              <div className="mt-2 flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-editorial text-2xl font-semibold">
                    {isEn ? paquete.titulo_en : paquete.titulo_es}
                  </h2>
                  <p className="mt-1 text-xs text-[var(--brand-text-muted)]">
                    {paquete.duracion_minutos} {t.home.minutes} · {paquete.fotos_incluidas}{" "}
                    {t.home.includedPhotos}
                  </p>
                </div>
                <span className="text-xl font-bold text-[var(--brand-accent)]">
                  ${subtotalPaqueteUsd.toFixed(2)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={toggleDomicilio}
              className="soft-glass flex w-full items-center justify-between rounded-3xl p-5 text-left transition hover:border-[var(--brand-accent)]/60"
            >
              <div className="flex items-start gap-3">
                <Home className="mt-0.5 h-5 w-5 text-[var(--brand-accent)]" />
                <div>
                  <p className="text-sm font-semibold">{t.cart.homeServiceLabel}</p>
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
              <div className="soft-glass space-y-2.5 rounded-3xl p-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--brand-text-muted)]">
                  {t.cart.extrasLabel}
                </h3>
                {extras.map((extra) => (
                  <div
                    key={extra.id}
                    className="flex items-center justify-between rounded-2xl border border-[var(--brand-border)] px-4 py-3 text-sm"
                  >
                    <span>{isEn ? extra.nombre_en : extra.nombre_es}</span>
                    <div className="flex items-center gap-3">
                      <span className="font-semibold">${Number(extra.precio_usd).toFixed(2)}</span>
                      <button
                        type="button"
                        onClick={() => removeExtra(extra.id)}
                        className="text-[var(--brand-text-muted)] hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="soft-glass space-y-4 rounded-3xl p-6">
              <div>
                <label className="mb-1.5 flex items-center gap-2 text-xs font-medium text-[var(--brand-text-muted)]">
                  <Calendar className="h-4 w-4 text-[var(--brand-secondary)]" />
                  <span>{isEn ? "Preferred date & time" : "Fecha y hora tentativa"}</span>
                </label>
                <input
                  type="datetime-local"
                  value={fechaSesion}
                  onChange={(e) => setFechaSesion(e.target.value)}
                  className="w-full rounded-2xl border border-[var(--brand-border)] bg-transparent px-4 py-3 text-sm outline-none focus:border-[var(--brand-accent)]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--brand-text-muted)]">
                  {isEn ? "Notes for the studio (optional)" : "Notas o ubicación si es a domicilio"}
                </label>
                <textarea
                  rows={3}
                  value={notas}
                  onChange={(e) => setNotas(e.target.value)}
                  placeholder={
                    isEn
                      ? "Tell us about your session vision or address..."
                      : "Indica dirección si es a domicilio o detalles de la sesión..."
                  }
                  className="w-full rounded-2xl border border-[var(--brand-border)] bg-transparent px-4 py-3 text-sm outline-none focus:border-[var(--brand-accent)]"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="soft-glass sticky top-24 space-y-4 rounded-3xl p-6">
              <h2 className="font-editorial text-xl font-semibold">
                {isEn ? "Session Summary" : "Resumen Financiero"}
              </h2>
              <div className="space-y-2 text-sm">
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
                <div className="flex justify-between border-t border-[var(--brand-border)] pt-3 text-lg font-bold">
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

              {errorMsg && (
                <div className="rounded-2xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
                  {errorMsg}
                </div>
              )}

              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmit()}
                className="inline-flex w-full items-center justify-center rounded-2xl bg-[var(--brand-accent)] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
              >
                {submitting
                  ? t.auth.loading
                  : isAuthenticated
                    ? isEn
                      ? "Confirm Session Request"
                      : "Solicitar Sesión"
                    : isEn
                      ? "Sign in to Request Session"
                      : "Solicitar Sesión"}
              </button>
              <button
                type="button"
                onClick={clearCart}
                className="w-full text-center text-xs text-[var(--brand-text-muted)] hover:text-[var(--brand-text)]"
              >
                {t.cart.clear}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
