"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Camera,
  Check,
  Clock,
  Home as HomeIcon,
  Image as ImageIcon,
  MessageCircle,
  Plus,
  Sparkles,
  Tag,
  Users,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useCart } from "@/context/CartContext";
import { useLanguage } from "@/context/LanguageContext";
import type { Categoria, Extra, Paquete, TasaCambio } from "@/types/studio";

function CategorySkeleton() {
  return (
    <div className="soft-glass animate-pulse rounded-3xl p-4">
      <div className="h-52 w-full rounded-2xl bg-white/10" />
      <div className="mt-4 h-5 w-2/3 rounded-lg bg-white/10" />
      <div className="mt-2 h-4 w-full rounded-lg bg-white/5" />
    </div>
  );
}

function PackageSkeleton() {
  return (
    <div className="soft-glass animate-pulse rounded-3xl p-6">
      <div className="flex justify-between">
        <div className="h-6 w-1/2 rounded-lg bg-white/10" />
        <div className="h-6 w-20 rounded-full bg-white/10" />
      </div>
      <div className="mt-4 h-10 w-1/3 rounded-lg bg-white/10" />
      <div className="mt-4 space-y-2">
        <div className="h-3.5 w-full rounded bg-white/5" />
        <div className="h-3.5 w-5/6 rounded bg-white/5" />
      </div>
      <div className="mt-6 h-11 w-full rounded-2xl bg-white/10" />
    </div>
  );
}

export default function HomePage() {
  const { language, t } = useLanguage();
  const {
    paquete: selectedPackage,
    extras: selectedExtras,
    selectPaquete,
    toggleExtra,
  } = useCart();

  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [paquetes, setPaquetes] = useState<Paquete[]>([]);
  const [extras, setExtras] = useState<Extra[]>([]);
  const [tasa, setTasa] = useState<TasaCambio | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isOffline, setIsOffline] = useState(false);

  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [onlyPromos, setOnlyPromos] = useState(false);

  useEffect(() => {
    let active = true;

    const loadCatalog = async () => {
      try {
        const [catsRes, pkgsRes, extrasRes, rateRes] = await Promise.allSettled([
          apiFetch<Categoria[]>("/catalogo/categorias"),
          apiFetch<Paquete[]>("/catalogo/paquetes"),
          apiFetch<Extra[]>("/catalogo/extras"),
          apiFetch<TasaCambio>("/catalogo/tasa-cambio"),
        ]);

        if (!active) return;

        let anySuccess = false;
        if (catsRes.status === "fulfilled") {
          setCategorias(catsRes.value);
          anySuccess = true;
        }
        if (pkgsRes.status === "fulfilled") {
          setPaquetes(pkgsRes.value);
          anySuccess = true;
        }
        if (extrasRes.status === "fulfilled") {
          setExtras(extrasRes.value);
          anySuccess = true;
        }
        if (rateRes.status === "fulfilled") {
          setTasa(rateRes.value);
          anySuccess = true;
        }
        setIsOffline(!anySuccess);
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void loadCatalog();
    return () => {
      active = false;
    };
  }, []);

  const filteredPackages = useMemo(() => {
    return paquetes.filter((pkg) => {
      if (selectedCategoryId !== null && pkg.categoria_id !== selectedCategoryId) {
        return false;
      }
      if (onlyPromos) {
        if (!pkg.es_promocion) return false;
        if (pkg.fecha_fin_promocion && new Date(pkg.fecha_fin_promocion) < new Date()) {
          return false;
        }
      }
      return true;
    });
  }, [paquetes, selectedCategoryId, onlyPromos]);

  const rateNumber = tasa ? Number(tasa.valor_bs_por_usd) : null;

  const openChatbot = () => {
    window.dispatchEvent(new Event("jhophoto:open-chatbot"));
  };

  return (
    <div className="relative overflow-hidden pb-24">
      {/* Resplandores ambientales editoriales */}
      <div
        className="pointer-events-none absolute -left-32 top-16 h-96 w-96 rounded-full bg-[var(--brand-accent)]/15 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -right-32 top-44 h-96 w-96 rounded-full bg-[var(--brand-secondary)]/12 blur-3xl"
        aria-hidden="true"
      />

      {/* ================================================================= */}
      {/* HERO EDITORIAL                                                    */}
      {/* ================================================================= */}
      <section className="mx-auto grid max-w-7xl items-center gap-12 px-4 pb-16 pt-10 sm:px-6 lg:grid-cols-12 lg:pt-16">
        <div className="space-y-7 lg:col-span-7">
          <div className="inline-flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-[var(--brand-border)] bg-[var(--brand-accent)]/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-[var(--brand-accent)]">
              <Sparkles className="h-3.5 w-3.5" />
              {t.hero.eyebrow}
            </span>
            {rateNumber && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--brand-border)] px-3.5 py-1.5 text-xs text-[var(--brand-text-muted)]">
                <span>{t.hero.rateLabel}:</span>
                <strong className="text-[var(--brand-secondary)]">
                  {rateNumber.toFixed(2)} Bs/USD
                </strong>
              </span>
            )}
          </div>

          <h1 className="font-editorial text-4xl font-semibold leading-[1.08] tracking-tight sm:text-6xl lg:text-[4.25rem]">
            {t.hero.title}
          </h1>

          <p className="max-w-xl text-base leading-relaxed text-[var(--brand-text-muted)] sm:text-lg">
            {t.hero.subtitle}
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <Link
              href="/#paquetes"
              className="inline-flex items-center gap-2.5 rounded-2xl bg-[var(--brand-accent)] px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-[var(--brand-accent)]/25 transition hover:bg-[var(--brand-accent-hover)]"
            >
              <span>{t.hero.ctaPrimary}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/#portafolio"
              className="soft-glass inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-semibold transition hover:border-[var(--brand-secondary)]/60"
            >
              <Camera className="h-4 w-4 text-[var(--brand-secondary)]" />
              <span>{t.hero.ctaSecondary}</span>
            </Link>
          </div>

          <div className="grid grid-cols-3 gap-4 border-t border-[var(--brand-border)] pt-6 sm:max-w-lg">
            <div>
              <p className="font-editorial text-2xl font-semibold text-[var(--brand-secondary)]">
                100%
              </p>
              <p className="mt-0.5 text-xs text-[var(--brand-text-muted)]">
                {t.hero.statExperience}
              </p>
            </div>
            <div>
              <p className="font-editorial text-2xl font-semibold text-[var(--brand-accent)]">
                WebP + HD
              </p>
              <p className="mt-0.5 text-xs text-[var(--brand-text-muted)]">
                {t.hero.statQuality}
              </p>
            </div>
            <div>
              <p className="font-editorial text-2xl font-semibold">24/7</p>
              <p className="mt-0.5 text-xs text-[var(--brand-text-muted)]">
                {t.hero.statGallery}
              </p>
            </div>
          </div>
        </div>

        {/* Visual destacado con bordes orgánicos */}
        <div className="relative lg:col-span-5">
          <div className="soft-glass relative mx-auto max-w-md overflow-hidden rounded-tl-[5.5rem] rounded-tr-[2rem] rounded-br-[5.5rem] rounded-bl-[2rem] p-3">
            <div className="relative aspect-[4/5] w-full overflow-hidden rounded-tl-[4.75rem] rounded-tr-[1.5rem] rounded-br-[4.75rem] rounded-bl-[1.5rem] bg-gradient-to-br from-[#2B211C] via-[#1C1B1A] to-[#3B2318]">
              {/* Composición fotográfica editorial SVG / luz cálida */}
              <svg
                viewBox="0 0 400 500"
                className="h-full w-full object-cover"
                role="img"
                aria-label="Composición editorial jhophoto_grapy"
              >
                <defs>
                  <radialGradient id="heroWarmGlow" cx="65%" cy="32%" r="60%">
                    <stop offset="0%" stopColor="#E5A93C" stopOpacity="0.45" />
                    <stop offset="45%" stopColor="#D95D39" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#121110" stopOpacity="0.95" />
                  </radialGradient>
                </defs>
                <rect width="400" height="500" fill="url(#heroWarmGlow)" />
                <circle
                  cx="200"
                  cy="225"
                  r="112"
                  fill="none"
                  stroke="#E5A93C"
                  strokeOpacity="0.35"
                  strokeWidth="1.2"
                />
                <circle
                  cx="200"
                  cy="225"
                  r="76"
                  fill="none"
                  stroke="#F5F2ED"
                  strokeOpacity="0.25"
                  strokeWidth="1"
                  strokeDasharray="4 6"
                />
                <path
                  d="M128 225 H272 M200 153 V297"
                  stroke="#F5F2ED"
                  strokeOpacity="0.14"
                  strokeWidth="1"
                />
                <text
                  x="200"
                  y="415"
                  textAnchor="middle"
                  fill="#F5F2ED"
                  fillOpacity="0.88"
                  fontSize="24"
                  fontFamily="Georgia, serif"
                  letterSpacing="2"
                >
                  jhophoto_grapy
                </text>
                <text
                  x="200"
                  y="442"
                  textAnchor="middle"
                  fill="#E5A93C"
                  fillOpacity="0.9"
                  fontSize="10"
                  letterSpacing="4"
                >
                  EDITORIAL STUDIO
                </text>
              </svg>

              <div className="soft-glass absolute bottom-4 left-4 right-4 flex items-center justify-between rounded-2xl px-4 py-3">
                <div>
                  <p className="text-[11px] uppercase tracking-widest text-[var(--brand-secondary)]">
                    Signature Look
                  </p>
                  <p className="font-editorial text-sm font-medium text-white">
                    Golden Hour & Editorial
                  </p>
                </div>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--brand-accent)] text-white">
                  <Camera className="h-4 w-4" />
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {isOffline && (
        <div className="mx-auto mb-10 max-w-7xl px-4 sm:px-6">
          <div className="soft-glass rounded-2xl border-[var(--brand-secondary)]/40 px-5 py-3.5 text-xs text-[var(--brand-secondary)]">
            {t.home.offlineNotice}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* CATEGORÍAS / PORTAFOLIO                                           */}
      {/* ================================================================= */}
      <section id="portafolio" className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <span className="text-xs font-semibold uppercase tracking-widest text-[var(--brand-accent)]">
              {t.home.categoriesBadge}
            </span>
            <h2 className="font-editorial mt-1 text-3xl font-semibold sm:text-4xl">
              {t.home.categoriesTitle}
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-[var(--brand-text-muted)]">
              {t.home.categoriesSubtitle}
            </p>
          </div>
        </div>

        {isLoading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            <CategorySkeleton />
            <CategorySkeleton />
            <CategorySkeleton />
          </div>
        ) : categorias.length === 0 ? (
          <div className="soft-glass rounded-3xl p-10 text-center text-sm text-[var(--brand-text-muted)]">
            {t.home.emptyCategories}
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {categorias.map((cat) => {
              const title = language === "en" ? cat.nombre_en : cat.nombre_es;
              const desc = language === "en" ? cat.descripcion_en : cat.descripcion_es;
              const isSelected = selectedCategoryId === cat.id;

              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setSelectedCategoryId((prev) => (prev === cat.id ? null : cat.id));
                    document.getElementById("paquetes")?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className={`soft-glass group overflow-hidden rounded-3xl p-4 text-left transition hover:-translate-y-1 ${
                    isSelected
                      ? "border-[var(--brand-accent)] ring-1 ring-[var(--brand-accent)]"
                      : "hover:border-[var(--brand-secondary)]/50"
                  }`}
                >
                  <div className="relative h-52 w-full overflow-hidden rounded-2xl bg-gradient-to-br from-[var(--brand-accent)]/20 to-[var(--brand-secondary)]/15">
                    {cat.imagen_portada_url ? (
                      <Image
                        src={cat.imagen_portada_url}
                        alt={title}
                        fill
                        className="object-cover transition duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <ImageIcon className="h-10 w-10 text-[var(--brand-secondary)] opacity-65" />
                      </div>
                    )}
                  </div>
                  <h3 className="font-editorial mt-4 text-xl font-semibold">{title}</h3>
                  {desc && (
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[var(--brand-text-muted)]">
                      {desc}
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* ================================================================= */}
      {/* PAQUETES Y PROMOCIONES                                            */}
      {/* ================================================================= */}
      <section id="paquetes" className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div id="promociones" className="mb-8 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div>
            <span className="text-xs font-semibold uppercase tracking-widest text-[var(--brand-secondary)]">
              {t.home.packagesBadge}
            </span>
            <h2 className="font-editorial mt-1 text-3xl font-semibold sm:text-4xl">
              {t.home.packagesTitle}
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-[var(--brand-text-muted)]">
              {t.home.packagesSubtitle}
            </p>
          </div>

          {/* Filtros */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedCategoryId(null);
                setOnlyPromos(false);
              }}
              className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
                selectedCategoryId === null && !onlyPromos
                  ? "bg-[var(--brand-accent)] text-white"
                  : "border border-[var(--brand-border)] text-[var(--brand-text-muted)] hover:text-[var(--brand-text)]"
              }`}
            >
              {t.home.allPackages}
            </button>
            <button
              type="button"
              onClick={() => setOnlyPromos((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition ${
                onlyPromos
                  ? "bg-[var(--brand-secondary)] text-black"
                  : "border border-[var(--brand-border)] text-[var(--brand-text-muted)] hover:text-[var(--brand-text)]"
              }`}
            >
              <Tag className="h-3.5 w-3.5" />
              <span>{t.home.promotionsOnly}</span>
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            <PackageSkeleton />
            <PackageSkeleton />
            <PackageSkeleton />
          </div>
        ) : filteredPackages.length === 0 ? (
          <div className="soft-glass rounded-3xl p-10 text-center text-sm text-[var(--brand-text-muted)]">
            {t.home.emptyPackages}
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filteredPackages.map((pkg) => {
              const title = language === "en" ? pkg.titulo_en : pkg.titulo_es;
              const desc = language === "en" ? pkg.descripcion_en : pkg.descripcion_es;
              const precioUsd = Number(pkg.precio_usd);
              const precioBs =
                pkg.precio_bs !== null
                  ? Number(pkg.precio_bs)
                  : rateNumber
                    ? precioUsd * rateNumber
                    : null;
              const isInCart = selectedPackage?.id === pkg.id;

              return (
                <article
                  key={pkg.id}
                  className={`soft-glass flex flex-col justify-between rounded-3xl p-6 transition ${
                    isInCart
                      ? "border-[var(--brand-accent)] ring-1 ring-[var(--brand-accent)]"
                      : "hover:border-[var(--brand-secondary)]/50"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-editorial text-2xl font-semibold">{title}</h3>
                      {pkg.es_promocion && (
                        <span className="shrink-0 rounded-full bg-[var(--brand-secondary)]/20 px-3 py-1 text-[11px] font-semibold text-[var(--brand-secondary)]">
                          {t.home.promoTag}
                        </span>
                      )}
                    </div>

                    <div className="mt-4 flex items-baseline gap-2.5">
                      <span className="text-3xl font-bold text-[var(--brand-accent)]">
                        ${precioUsd.toFixed(2)}
                      </span>
                      <span className="text-xs font-medium uppercase text-[var(--brand-text-muted)]">
                        USD
                      </span>
                      {precioBs !== null && (
                        <span className="ml-auto text-xs font-medium text-[var(--brand-secondary)]">
                          {precioBs.toFixed(2)} Bs.
                        </span>
                      )}
                    </div>

                    {desc && (
                      <p className="mt-3 text-xs leading-relaxed text-[var(--brand-text-muted)]">
                        {desc}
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
                          {t.home.homeDeliverySurcharge}: +{Number(pkg.porcentaje_domicilio)}%
                        </span>
                      </li>
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => selectPaquete(pkg)}
                    className={`mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-xs font-semibold transition ${
                      isInCart
                        ? "bg-[var(--brand-secondary)] text-black"
                        : "bg-[var(--brand-accent)] text-white hover:bg-[var(--brand-accent-hover)]"
                    }`}
                  >
                    {isInCart ? (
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

        {/* Extras disponibles */}
        {!isLoading && extras.length > 0 && (
          <div className="mt-12">
            <h3 className="font-editorial mb-4 text-2xl font-semibold">{t.home.extrasTitle}</h3>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {extras.map((extra) => {
                const isAdded = selectedExtras.some((item) => item.id === extra.id);
                return (
                  <div
                    key={extra.id}
                    className="soft-glass flex items-center justify-between gap-3 rounded-2xl p-4"
                  >
                    <div>
                      <p className="text-sm font-medium">
                        {language === "en" ? extra.nombre_en : extra.nombre_es}
                      </p>
                      <p className="text-xs font-semibold text-[var(--brand-secondary)]">
                        +${Number(extra.precio_usd).toFixed(2)} USD
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleExtra(extra)}
                      className={`inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                        isAdded
                          ? "bg-[var(--brand-secondary)] text-black"
                          : "border border-[var(--brand-border)] hover:border-[var(--brand-accent)]"
                      }`}
                    >
                      {isAdded ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                      <span>{isAdded ? t.home.removeExtra : t.home.addExtra}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* ================================================================= */}
      {/* CONTACTO / AYUDA                                                  */}
      {/* ================================================================= */}
      <section id="contacto" className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
        <div className="soft-glass flex flex-col items-start justify-between gap-6 rounded-3xl p-8 sm:flex-row sm:items-center sm:p-10">
          <div className="max-w-xl">
            <span className="text-xs font-semibold uppercase tracking-widest text-[var(--brand-accent)]">
              {t.home.contactBadge}
            </span>
            <h2 className="font-editorial mt-1 text-2xl font-semibold sm:text-3xl">
              {t.home.contactTitle}
            </h2>
            <p className="mt-2 text-sm text-[var(--brand-text-muted)]">
              {t.home.contactSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={openChatbot}
            className="inline-flex shrink-0 items-center gap-2 rounded-2xl bg-[var(--brand-accent)] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[var(--brand-accent-hover)]"
          >
            <MessageCircle className="h-4 w-4" />
            <span>{t.home.contactCta}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
