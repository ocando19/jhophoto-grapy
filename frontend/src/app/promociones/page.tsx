"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Clock, Sparkles, Tag, Timer } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useCart } from "@/context/CartContext";
import { useLanguage } from "@/context/LanguageContext";
import type { Paquete, TasaCambio } from "@/types/studio";

function formatCountdown(targetIso: string | null, nowMs: number | null, isEn: boolean): string {
  if (!targetIso) {
    return isEn ? "Limited time offer" : "Oferta por tiempo limitado";
  }
  if (nowMs === null) {
    return isEn ? "Active offer" : "Oferta vigente";
  }
  const diff = new Date(targetIso).getTime() - nowMs;
  if (diff <= 0) {
    return isEn ? "Expired" : "Finalizada";
  }
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const mins = Math.floor((diff / (1000 * 60)) % 60);
  const secs = Math.floor((diff / 1000) % 60);
  return isEn
    ? `${days}d ${hours}h ${mins}m ${secs}s left`
    : `Quedan ${days}d ${hours}h ${mins}m ${secs}s`;
}

export default function PromocionesPage() {
  const { language, t } = useLanguage();
  const isEn = language === "en";
  const { paquete: selectedPackage, selectPaquete } = useCart();

  const [promos, setPromos] = useState<Paquete[]>([]);
  const [rate, setRate] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    const initial = window.setTimeout(() => {
      setNowMs(Date.now());
    }, 0);
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      apiFetch<Paquete[]>("/catalogo/paquetes?solo_promociones=true"),
      apiFetch<TasaCambio>("/catalogo/tasa-cambio"),
    ])
      .then(([pkgs, rateRes]) => {
        if (!active) return;
        if (pkgs.status === "fulfilled") setPromos(pkgs.value);
        if (rateRes.status === "fulfilled") setRate(Number(rateRes.value.valor_bs_por_usd));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-10">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[var(--brand-secondary)]">
          <Sparkles className="h-3.5 w-3.5" />
          {isEn ? "Seasonal Specials" : "Edición Limitada"}
        </span>
        <h1 className="font-editorial mt-1 text-3xl font-semibold sm:text-5xl">
          {isEn ? "Active Promotions" : "Promociones Vigentes"}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[var(--brand-text-muted)]">
          {isEn
            ? "Book these promotional packages before their countdown ends."
            : "Aprovecha nuestras tarifas especiales antes de que finalice su fecha límite."}
        </p>
      </div>

      {isLoading ? (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="soft-glass h-72 animate-pulse rounded-3xl p-6" />
          ))}
        </div>
      ) : promos.length === 0 ? (
        <div className="soft-glass rounded-3xl p-12 text-center">
          <Tag className="mx-auto mb-3 h-10 w-10 text-[var(--brand-secondary)] opacity-70" />
          <p className="text-sm text-[var(--brand-text-muted)]">
            {isEn
              ? "There are no active promotional packages right now."
              : "No hay promociones activas en este momento. Explora nuestros paquetes regulares."}
          </p>
          <Link
            href="/paquetes"
            className="mt-5 inline-flex rounded-2xl bg-[var(--brand-accent)] px-6 py-3 text-xs font-semibold text-white"
          >
            {t.cart.browsePackages}
          </Link>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {promos.map((pkg) => {
            const precioUsd = Number(pkg.precio_usd);
            const precioBs =
              pkg.precio_bs !== null ? Number(pkg.precio_bs) : rate ? precioUsd * rate : null;
            const isSelected = selectedPackage?.id === pkg.id;

            return (
              <article
                key={pkg.id}
                className={`soft-glass flex flex-col justify-between rounded-3xl p-6 ${
                  isSelected
                    ? "border-[var(--brand-accent)] ring-1 ring-[var(--brand-accent)]"
                    : "border-[var(--brand-secondary)]/40"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-secondary)]/20 px-3 py-1 text-[11px] font-semibold text-[var(--brand-secondary)]">
                      <Timer className="h-3.5 w-3.5" />
                      {formatCountdown(pkg.fecha_fin_promocion, nowMs, isEn)}
                    </span>
                  </div>

                  <h2 className="font-editorial mt-4 text-2xl font-semibold">
                    {isEn ? pkg.titulo_en : pkg.titulo_es}
                  </h2>

                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="text-3xl font-bold text-[var(--brand-accent)]">
                      ${precioUsd.toFixed(2)}
                    </span>
                    <span className="text-xs text-[var(--brand-text-muted)]">USD</span>
                    {precioBs !== null && (
                      <span className="ml-auto text-xs font-semibold text-[var(--brand-secondary)]">
                        {precioBs.toFixed(2)} Bs.
                      </span>
                    )}
                  </div>

                  {(isEn ? pkg.descripcion_en : pkg.descripcion_es) && (
                    <p className="mt-3 text-xs leading-relaxed text-[var(--brand-text-muted)]">
                      {isEn ? pkg.descripcion_en : pkg.descripcion_es}
                    </p>
                  )}

                  <div className="mt-4 flex items-center gap-3 text-xs text-[var(--brand-text-muted)]">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-[var(--brand-secondary)]" />
                      {pkg.duracion_minutos} {t.home.minutes}
                    </span>
                    <span>·</span>
                    <span>
                      {pkg.fotos_incluidas} {t.home.includedPhotos}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => selectPaquete(pkg)}
                  className={`mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-xs font-semibold transition ${
                    isSelected
                      ? "bg-[var(--brand-secondary)] text-black"
                      : "bg-[var(--brand-accent)] text-white hover:bg-[var(--brand-accent-hover)]"
                  }`}
                >
                  {isSelected ? (
                    <>
                      <Check className="h-4 w-4" />
                      <span>{t.home.selectedPackage}</span>
                    </>
                  ) : (
                    <span>{t.home.selectPackage}</span>
                  )}
                </button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
