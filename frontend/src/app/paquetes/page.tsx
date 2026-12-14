"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Check,
  Clock,
  Home as HomeIcon,
  Image as ImageIcon,
  Plus,
  ShoppingBag,
  Users,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useCart } from "@/context/CartContext";
import { useLanguage } from "@/context/LanguageContext";
import type { Categoria, Extra, Paquete, TasaCambio } from "@/types/studio";

export default function PaquetesPage() {
  const { language, t } = useLanguage();
  const isEn = language === "en";

  const {
    paquete: selectedPackage,
    esDomicilio,
    extras: selectedExtras,
    totalUsd,
    selectPaquete,
    toggleDomicilio,
    toggleExtra,
  } = useCart();

  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [paquetes, setPaquetes] = useState<Paquete[]>([]);
  const [extras, setExtras] = useState<Extra[]>([]);
  const [rate, setRate] = useState<number | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      apiFetch<Categoria[]>("/catalogo/categorias"),
      apiFetch<Paquete[]>("/catalogo/paquetes"),
      apiFetch<Extra[]>("/catalogo/extras"),
      apiFetch<TasaCambio>("/catalogo/tasa-cambio"),
    ])
      .then(([cats, pkgs, exts, rateRes]) => {
        if (!active) return;
        if (cats.status === "fulfilled") setCategorias(cats.value);
        if (pkgs.status === "fulfilled") setPaquetes(pkgs.value);
        if (exts.status === "fulfilled") setExtras(exts.value);
        if (rateRes.status === "fulfilled") setRate(Number(rateRes.value.valor_bs_por_usd));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredPackages = useMemo(
    () =>
      paquetes.filter(
        (pkg) => selectedCategoryId === null || pkg.categoria_id === selectedCategoryId,
      ),
    [paquetes, selectedCategoryId],
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-[var(--brand-accent)]">
            {t.home.packagesBadge}
          </span>
          <h1 className="font-editorial mt-1 text-3xl font-semibold sm:text-5xl">
            {isEn ? "Packages & Add-ons" : "Paquetes y Extras"}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--brand-text-muted)]">
            {t.home.packagesSubtitle}
          </p>
        </div>

        {/* Selector en vivo de A domicilio */}
        <button
          type="button"
          onClick={toggleDomicilio}
          className={`soft-glass inline-flex items-center gap-3 rounded-2xl px-4 py-3 text-left transition ${
            esDomicilio ? "border-[var(--brand-accent)] ring-1 ring-[var(--brand-accent)]" : ""
          }`}
        >
          <HomeIcon className="h-5 w-5 text-[var(--brand-accent)]" />
          <div>
            <p className="text-xs font-semibold">{t.cart.homeServiceLabel}</p>
            <p className="text-[11px] text-[var(--brand-text-muted)]">
              {esDomicilio
                ? isEn
                  ? "Surcharge preview active"
                  : "Recargo aplicado en tarjetas"
                : isEn
                  ? "Toggle to preview surcharge"
                  : "Activa para simular recargo"}
            </p>
          </div>
          <span
            className={`ml-2 inline-flex h-6 w-11 items-center rounded-full p-0.5 transition ${
              esDomicilio ? "bg-[var(--brand-accent)]" : "bg-neutral-600/50"
            }`}
          >
            <span
              className={`h-5 w-5 rounded-full bg-white transition-transform ${
                esDomicilio ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </span>
        </button>
      </div>

      {/* Filtro por categorías */}
      <div className="mt-8 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSelectedCategoryId(null)}
          className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
            selectedCategoryId === null
              ? "bg-[var(--brand-accent)] text-white"
              : "border border-[var(--brand-border)] text-[var(--brand-text-muted)] hover:text-[var(--brand-text)]"
          }`}
        >
          {t.home.allPackages}
        </button>
        {categorias.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setSelectedCategoryId(cat.id)}
            className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
              selectedCategoryId === cat.id
                ? "bg-[var(--brand-accent)] text-white"
                : "border border-[var(--brand-border)] text-[var(--brand-text-muted)] hover:text-[var(--brand-text)]"
            }`}
          >
            {isEn ? cat.nombre_en : cat.nombre_es}
          </button>
        ))}
      </div>

      {/* Grid de Paquetes */}
      {isLoading ? (
        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="soft-glass h-80 animate-pulse rounded-3xl p-6" />
          ))}
        </div>
      ) : filteredPackages.length === 0 ? (
        <div className="soft-glass mt-8 rounded-3xl p-10 text-center text-sm text-[var(--brand-text-muted)]">
          {t.home.emptyPackages}
        </div>
      ) : (
        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredPackages.map((pkg) => {
            const baseUsd = Number(pkg.precio_usd);
            const pct = Number(pkg.porcentaje_domicilio);
            const surcharge = esDomicilio ? (baseUsd * pct) / 100 : 0;
            const finalUsd = baseUsd + surcharge;
            const finalBs = rate ? finalUsd * rate : null;
            const isSelected = selectedPackage?.id === pkg.id;

            return (
              <article
                key={pkg.id}
                className={`soft-glass flex flex-col justify-between rounded-3xl p-6 transition ${
                  isSelected
                    ? "border-[var(--brand-accent)] ring-1 ring-[var(--brand-accent)]"
                    : "hover:border-[var(--brand-secondary)]/50"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-editorial text-2xl font-semibold">
                      {isEn ? pkg.titulo_en : pkg.titulo_es}
                    </h2>
                    {pkg.es_promocion && (
                      <span className="rounded-full bg-[var(--brand-secondary)]/20 px-3 py-1 text-[11px] font-semibold text-[var(--brand-secondary)]">
                        {t.home.promoTag}
                      </span>
                    )}
                  </div>

                  <div className="mt-4 flex items-baseline gap-2">
                    <span className="text-3xl font-bold text-[var(--brand-accent)]">
                      ${finalUsd.toFixed(2)}
                    </span>
                    <span className="text-xs text-[var(--brand-text-muted)]">USD</span>
                    {finalBs !== null && (
                      <span className="ml-auto text-xs font-semibold text-[var(--brand-secondary)]">
                        {finalBs.toFixed(2)} Bs.
                      </span>
                    )}
                  </div>

                  {esDomicilio && surcharge > 0 && (
                    <p className="mt-1 text-[11px] text-[var(--brand-secondary)]">
                      {isEn ? "Includes" : "Incluye"} +{pct}% {t.cart.homeSurcharge.toLowerCase()} ($
                      {surcharge.toFixed(2)} USD)
                    </p>
                  )}

                  {(isEn ? pkg.descripcion_en : pkg.descripcion_es) && (
                    <p className="mt-3 text-xs leading-relaxed text-[var(--brand-text-muted)]">
                      {isEn ? pkg.descripcion_en : pkg.descripcion_es}
                    </p>
                  )}

                  <ul className="mt-5 space-y-2 border-t border-[var(--brand-border)] pt-4 text-xs text-[var(--brand-text-muted)]">
                    <li className="flex items-center gap-2">
                      <Clock className="h-3.5 w-3.5 text-[var(--brand-secondary)]" />
                      <span>
                        {pkg.duracion_minutos} {t.home.minutes}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Users className="h-3.5 w-3.5 text-[var(--brand-secondary)]" />
                      <span>
                        Máx. {pkg.max_personas} {t.home.people}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <ImageIcon className="h-3.5 w-3.5 text-[var(--brand-secondary)]" />
                      <span>
                        {pkg.fotos_incluidas} {t.home.includedPhotos} · {t.home.extraPhoto}: $
                        {Number(pkg.precio_foto_extra_usd).toFixed(2)}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <HomeIcon className="h-3.5 w-3.5 text-[var(--brand-secondary)]" />
                      <span>
                        {t.home.homeDeliverySurcharge}: +{pct}%
                      </span>
                    </li>
                  </ul>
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

      {/* Extras */}
      {extras.length > 0 && (
        <section className="mt-14">
          <h2 className="font-editorial text-2xl font-semibold">{t.home.extrasTitle}</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {extras.map((extra) => {
              const added = selectedExtras.some((e) => e.id === extra.id);
              const extraBs = rate ? Number(extra.precio_usd) * rate : null;
              return (
                <div
                  key={extra.id}
                  className="soft-glass flex flex-col justify-between gap-3 rounded-2xl p-4"
                >
                  <div>
                    <p className="text-sm font-semibold">
                      {isEn ? extra.nombre_en : extra.nombre_es}
                    </p>
                    {extra.descripcion_es && (
                      <p className="mt-1 text-xs text-[var(--brand-text-muted)]">
                        {extra.descripcion_es}
                      </p>
                    )}
                    <p className="mt-2 text-xs font-semibold text-[var(--brand-secondary)]">
                      +${Number(extra.precio_usd).toFixed(2)} USD
                      {extraBs !== null && (
                        <span className="ml-1.5 text-[var(--brand-text-muted)]">
                          ({extraBs.toFixed(2)} Bs.)
                        </span>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleExtra(extra)}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                      added
                        ? "bg-[var(--brand-secondary)] text-black"
                        : "border border-[var(--brand-border)] hover:border-[var(--brand-accent)]"
                    }`}
                  >
                    {added ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                    <span>{added ? t.home.removeExtra : t.home.addExtra}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Barra resumen flotante si hay paquete elegido */}
      {selectedPackage && (
        <div className="soft-glass-elevated mt-10 flex flex-wrap items-center justify-between gap-4 rounded-3xl p-5">
          <div>
            <p className="text-xs text-[var(--brand-text-muted)]">{t.cart.totalUsd}</p>
            <p className="font-editorial text-2xl font-semibold text-[var(--brand-secondary)]">
              ${totalUsd.toFixed(2)} USD
              {rate !== null && (
                <span className="ml-2 text-xs font-sans text-[var(--brand-text-muted)]">
                  ({(totalUsd * rate).toFixed(2)} Bs.)
                </span>
              )}
            </p>
          </div>
          <Link
            href="/carrito"
            className="inline-flex items-center gap-2 rounded-2xl bg-[var(--brand-accent)] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[var(--brand-accent-hover)]"
          >
            <ShoppingBag className="h-4 w-4" />
            <span>{isEn ? "Go to Cart & Request" : "Ir al Carrito y Solicitar"}</span>
          </Link>
        </div>
      )}
    </div>
  );
}
