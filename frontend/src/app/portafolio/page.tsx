"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Image as ImageIcon, Maximize2, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useLanguage } from "@/context/LanguageContext";
import type { Categoria, FotoPortafolio } from "@/types/studio";

export default function PortafolioPage() {
  const { language } = useLanguage();
  const isEn = language === "en";

  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [fotos, setFotos] = useState<FotoPortafolio[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<Categoria[]>("/catalogo/categorias")
      .then((res) => {
        if (active) setCategorias(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const query = selectedCategoryId ? `?categoria_id=${selectedCategoryId}` : "";
    Promise.resolve()
      .then(() => {
        if (active) setIsLoading(true);
        return apiFetch<FotoPortafolio[]>(`/catalogo/portafolio${query}`);
      })
      .then((res) => {
        if (active) setFotos(res);
      })
      .catch(() => {
        if (active) setFotos([]);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedCategoryId]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxIndex(null);
      if (e.key === "ArrowRight") {
        setLightboxIndex((prev) =>
          prev === null || fotos.length === 0 ? null : (prev + 1) % fotos.length,
        );
      }
      if (e.key === "ArrowLeft") {
        setLightboxIndex((prev) =>
          prev === null || fotos.length === 0
            ? null
            : (prev - 1 + fotos.length) % fotos.length,
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxIndex, fotos.length]);

  const activeFoto = lightboxIndex !== null ? fotos[lightboxIndex] ?? null : null;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8">
        <span className="text-xs font-semibold uppercase tracking-widest text-[var(--brand-accent)]">
          {isEn ? "Curated Gallery" : "Galería Curada"}
        </span>
        <h1 className="font-editorial mt-1 text-3xl font-semibold sm:text-5xl">
          {isEn ? "Studio Portfolio" : "Portafolio del Estudio"}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[var(--brand-text-muted)]">
          {isEn
            ? "Explore selected editorial captures filtered by category."
            : "Explora nuestras fotografías publicadas filtrando por categoría creativa."}
        </p>
      </div>

      {/* Filtros por categoría */}
      <div className="mb-8 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSelectedCategoryId(null)}
          className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
            selectedCategoryId === null
              ? "bg-[var(--brand-accent)] text-white"
              : "border border-[var(--brand-border)] text-[var(--brand-text-muted)] hover:text-[var(--brand-text)]"
          }`}
        >
          {isEn ? "All" : "Todas"}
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

      {/* Galería Masonry */}
      {isLoading ? (
        <div className="columns-1 gap-5 space-y-5 sm:columns-2 lg:columns-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="soft-glass h-64 animate-pulse break-inside-avoid rounded-3xl bg-white/10"
            />
          ))}
        </div>
      ) : fotos.length === 0 ? (
        <div className="soft-glass flex flex-col items-center rounded-3xl p-12 text-center">
          <ImageIcon className="mb-3 h-10 w-10 text-[var(--brand-text-muted)] opacity-60" />
          <p className="text-sm text-[var(--brand-text-muted)]">
            {isEn
              ? "No portfolio photos published for this category yet."
              : "Aún no hay fotografías publicadas en el portafolio para esta categoría."}
          </p>
        </div>
      ) : (
        <div className="columns-1 gap-5 space-y-5 sm:columns-2 lg:columns-3">
          {fotos.map((foto, index) => {
            const imgSrc = foto.url_imagen || foto.url_miniatura;
            return (
              <button
                key={foto.id}
                type="button"
                onClick={() => setLightboxIndex(index)}
                className="soft-glass group relative block w-full break-inside-avoid overflow-hidden rounded-3xl p-2 text-left transition hover:border-[var(--brand-secondary)]/60"
              >
                <div className="relative overflow-hidden rounded-2xl bg-black/20">
                  {imgSrc ? (
                    <Image
                      src={imgSrc}
                      alt={foto.nombre_archivo}
                      width={800}
                      height={1000}
                      className="h-auto w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-64 items-center justify-center">
                      <ImageIcon className="h-8 w-8 text-[var(--brand-text-muted)]" />
                    </div>
                  )}
                  <div className="absolute inset-0 flex items-end justify-between bg-gradient-to-t from-black/70 via-transparent to-transparent p-4 opacity-0 transition group-hover:opacity-100">
                    <span className="truncate text-xs font-medium text-white">
                      {foto.nombre_archivo}
                    </span>
                    <Maximize2 className="h-4 w-4 text-[var(--brand-secondary)]" />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Lightbox Pantalla Completa */}
      {activeFoto && lightboxIndex !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-md">
          <button
            type="button"
            onClick={() => setLightboxIndex(null)}
            className="absolute right-5 top-5 rounded-full bg-white/10 p-2.5 text-white transition hover:bg-white/20"
            aria-label="Cerrar visor"
          >
            <X className="h-5 w-5" />
          </button>

          {fotos.length > 1 && (
            <>
              <button
                type="button"
                onClick={() =>
                  setLightboxIndex((lightboxIndex - 1 + fotos.length) % fotos.length)
                }
                className="absolute left-4 rounded-full bg-white/10 p-3 text-white transition hover:bg-white/20"
                aria-label="Anterior"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setLightboxIndex((lightboxIndex + 1) % fotos.length)}
                className="absolute right-4 rounded-full bg-white/10 p-3 text-white transition hover:bg-white/20"
                aria-label="Siguiente"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}

          <div className="relative max-h-[85vh] max-w-5xl overflow-hidden rounded-2xl">
            {(activeFoto.url_imagen || activeFoto.url_miniatura) && (
              <Image
                src={(activeFoto.url_imagen || activeFoto.url_miniatura) as string}
                alt={activeFoto.nombre_archivo}
                width={1400}
                height={1400}
                className="max-h-[85vh] w-auto object-contain"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
