"use client";

import { Suspense, use, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileArchive,
  Heart,
  Lock,
  Smartphone,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { ApiError, apiFetch } from "@/lib/api";
import { createZipBlob } from "@/lib/zip";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import type {
  DescargaFoto,
  DescargasSesion,
  Paquete,
  SesionDetalle,
  TasaCambio,
} from "@/types/studio";

function SesionClienteDetalleContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const sesionId = Number(id);

  const router = useRouter();
  const { token, isAuthenticated, isLoading: authLoading } = useAuth();
  const { language } = useLanguage();
  const isEn = language === "en";

  const [sesion, setSesion] = useState<SesionDetalle | null>(null);
  const [paquete, setPaquete] = useState<Paquete | null>(null);
  const [rate, setRate] = useState<number | null>(null);
  const [descargas, setDescargas] = useState<DescargaFoto[]>([]);

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [submittingSelection, setSubmittingSelection] = useState(false);
  const [downloadingBatch, setDownloadingBatch] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{ type: "ok" | "err"; text: string } | null>(
    null,
  );

  // Lightbox con zoom y gestos táctiles
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.replace(`/login?redirect=/mi-cuenta/sesion/${id}`);
    }
  }, [authLoading, isAuthenticated, router, id]);

  useEffect(() => {
    if (!token || Number.isNaN(sesionId)) return;
    let active = true;

    const loadAll = async () => {
      try {
        const [detalle, pkgs, rateRes] = await Promise.all([
          apiFetch<SesionDetalle>(`/sesiones/${sesionId}`, { token }),
          apiFetch<Paquete[]>("/catalogo/paquetes"),
          apiFetch<TasaCambio>("/catalogo/tasa-cambio").catch(() => null),
        ]);

        if (!active) return;
        setSesion(detalle);
        setPaquete(pkgs.find((p) => p.id === detalle.paquete_id) ?? null);
        if (rateRes) setRate(Number(rateRes.valor_bs_por_usd));

        const preselected = detalle.fotos
          .filter((f) => f.tipo === "prueba" && f.seleccionada_cliente)
          .map((f) => f.id);
        setSelectedIds(preselected);

        if (
          detalle.estado === "completada" &&
          Number(detalle.saldo_pendiente_usd) <= 0
        ) {
          const dl = await apiFetch<DescargasSesion>(`/sesiones/${sesionId}/descargas`, {
            token,
          }).catch(() => null);
          if (active && dl) {
            setDescargas(dl.archivos);
          }
        }
      } catch (err) {
        if (active) {
          setStatusBanner({
            type: "err",
            text:
              err instanceof ApiError
                ? err.message
                : isEn
                  ? "Could not load session details."
                  : "No se pudo cargar la sesión.",
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadAll();
    return () => {
      active = false;
    };
  }, [token, sesionId, isEn]);

  const pruebas = useMemo(
    () => (sesion ? sesion.fotos.filter((f) => f.tipo === "prueba") : []),
    [sesion],
  );

  const fotosIncluidas = sesion?.fotos_incluidas ?? paquete?.fotos_incluidas ?? 0;
  const precioExtraUsd = paquete ? Number(paquete.precio_foto_extra_usd) : 0;
  const extraCount = Math.max(0, selectedIds.length - fotosIncluidas);
  const extraTotalUsd = Number((extraCount * precioExtraUsd).toFixed(2));
  const extraTotalBs = rate ? Number((extraTotalUsd * rate).toFixed(2)) : null;

  const togglePhotoSelection = (fotoId: number) => {
    setSelectedIds((prev) =>
      prev.includes(fotoId) ? prev.filter((item) => item !== fotoId) : [...prev, fotoId],
    );
  };

  const handleConfirmSelection = async () => {
    if (!token || !sesion || selectedIds.length === 0) return;
    setStatusBanner(null);
    setSubmittingSelection(true);
    try {
      const updated = await apiFetch<SesionDetalle>(`/sesiones/${sesion.id}/seleccionar`, {
        method: "POST",
        token,
        body: JSON.stringify({ fotos_ids: selectedIds }),
      });
      setSesion(updated);
      setStatusBanner({
        type: "ok",
        text: isEn
          ? "Selection confirmed! Your session moved to editing."
          : "¡Selección enviada! Tu sesión pasó a edición.",
      });
    } catch (err) {
      setStatusBanner({
        type: "err",
        text:
          err instanceof ApiError
            ? err.message
            : isEn
              ? "Failed to submit selection."
              : "No se pudo guardar la selección.",
      });
    } finally {
      setSubmittingSelection(false);
    }
  };

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  };

  const saveSingleToGallery = async (archivo: DescargaFoto) => {
    setStatusBanner(null);
    try {
      const res = await fetch(archivo.url_descarga);
      const blob = await res.blob();
      const file = new File([blob], archivo.nombre_archivo, {
        type: blob.type || "image/jpeg",
      });

      if (
        typeof navigator !== "undefined" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: archivo.nombre_archivo,
        });
        return;
      }

      triggerBlobDownload(blob, archivo.nombre_archivo);
    } catch {
      // Fallback directo si CORS bloquea fetch o el usuario cancela share
      window.open(archivo.url_descarga, "_blank", "noopener,noreferrer");
    }
  };

  const saveAllToPhone = async () => {
    if (descargas.length === 0) return;
    setDownloadingBatch(true);
    setStatusBanner(null);

    try {
      const files: File[] = [];
      for (const item of descargas) {
        const res = await fetch(item.url_descarga);
        const blob = await res.blob();
        files.push(
          new File([blob], item.nombre_archivo, {
            type: blob.type || "image/jpeg",
          }),
        );
      }

      if (
        typeof navigator !== "undefined" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files })
      ) {
        await navigator.share({
          files,
          title: sesion ? `jhophoto_grapy - ${sesion.codigo_sesion}` : "jhophoto_grapy",
        });
      } else {
        for (const file of files) {
          triggerBlobDownload(file, file.name);
          await new Promise((r) => window.setTimeout(r, 250));
        }
      }
    } catch {
      setStatusBanner({
        type: "err",
        text: isEn
          ? "Some browsers block batch downloads. You can save individual photos or download the .zip."
          : "Si tu navegador canceló el guardado múltiple, usa los botones individuales o el .zip.",
      });
    } finally {
      setDownloadingBatch(false);
    }
  };

  const downloadAllAsZip = async () => {
    if (descargas.length === 0 || !sesion) return;
    setDownloadingZip(true);
    setStatusBanner(null);
    try {
      const entries = await Promise.all(
        descargas.map(async (item) => {
          const res = await fetch(item.url_descarga);
          const buffer = await res.arrayBuffer();
          return {
            filename: item.nombre_archivo,
            data: new Uint8Array(buffer),
          };
        }),
      );
      const zipBlob = createZipBlob(entries);
      triggerBlobDownload(zipBlob, `${sesion.codigo_sesion}_editadas.zip`);
    } catch {
      setStatusBanner({
        type: "err",
        text: isEn
          ? "Could not assemble the .zip archive."
          : "No se pudo generar el archivo .zip.",
      });
    } finally {
      setDownloadingZip(false);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="soft-glass h-72 animate-pulse rounded-3xl" />
      </div>
    );
  }

  if (!sesion) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <div className="soft-glass rounded-3xl p-8 text-center">
          <p className="text-sm text-[var(--brand-text-muted)]">
            {statusBanner?.text || (isEn ? "Session not found." : "Sesión no encontrada.")}
          </p>
          <Link
            href="/mi-cuenta"
            className="mt-4 inline-flex rounded-2xl bg-[var(--brand-accent)] px-5 py-2.5 text-xs font-semibold text-white"
          >
            {isEn ? "Back to My Account" : "Volver a Mi Cuenta"}
          </Link>
        </div>
      </div>
    );
  }

  const pendingUsd = Number(sesion.saldo_pendiente_usd);
  const pendingBs = rate ? (pendingUsd * rate).toFixed(2) : null;
  const activeLightboxFoto = lightboxIdx !== null ? pruebas[lightboxIdx] ?? null : null;

  return (
    <div className="mx-auto max-w-7xl px-4 pb-28 pt-8 sm:px-6">
      <Link
        href="/mi-cuenta"
        className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--brand-text-muted)] hover:text-[var(--brand-text)]"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>{isEn ? "Back to My Account" : "Volver a Mi Cuenta"}</span>
      </Link>

      {/* Cabecera de sesión */}
      <div className="soft-glass mt-4 flex flex-wrap items-center justify-between gap-4 rounded-3xl p-6">
        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-[var(--brand-secondary)]">
            {sesion.codigo_sesion} · {sesion.estado}
          </span>
          <h1 className="font-editorial mt-1 text-2xl font-semibold sm:text-3xl">
            {paquete
              ? isEn
                ? paquete.titulo_en
                : paquete.titulo_es
              : isEn
                ? "Photo Session"
                : "Sesión Fotográfica"}
          </h1>
          <p className="mt-1 text-xs text-[var(--brand-text-muted)]">
            {new Date(sesion.fecha_sesion).toLocaleString(isEn ? "en-US" : "es-VE")}
          </p>
        </div>

        <div className="text-right">
          <p className="text-sm font-semibold">
            Total: ${Number(sesion.total_usd).toFixed(2)} USD ({Number(sesion.total_bs).toFixed(2)} Bs.)
          </p>
          <p
            className={`mt-1 text-xs font-semibold ${
              pendingUsd > 0 ? "text-[var(--brand-secondary)]" : "text-emerald-400"
            }`}
          >
            {pendingUsd > 0
              ? isEn
                ? `Pending balance: $${pendingUsd.toFixed(2)} USD`
                : `Saldo pendiente: $${pendingUsd.toFixed(2)} USD`
              : isEn
                ? "Balance paid ($0.00)"
                : "Solvente ($0.00)"}
          </p>
        </div>
      </div>

      {statusBanner && (
        <div
          className={`mt-4 rounded-2xl border px-4 py-3 text-xs ${
            statusBanner.type === "ok"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
              : "border-red-500/40 bg-red-500/10 text-red-300"
          }`}
        >
          {statusBanner.text}
        </div>
      )}

      {/* ================================================================= */}
      {/* ENTREGABLES FINALES Y DESCARGA INTELIGENTE                         */}
      {/* ================================================================= */}
      {sesion.estado === "completada" && (
        <section className="mt-8">
          <h2 className="font-editorial text-2xl font-semibold">
            {isEn ? "Final Edited Photos" : "Entregables Finales"}
          </h2>

          {pendingUsd > 0 ? (
            <div className="soft-glass mt-4 flex flex-col items-start justify-between gap-4 rounded-3xl border-[var(--brand-secondary)]/40 p-6 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <Lock className="mt-0.5 h-6 w-6 shrink-0 text-[var(--brand-secondary)]" />
                <div>
                  <h3 className="font-editorial text-lg font-semibold">
                    {isEn ? "Downloads Locked — Pending Balance" : "Descarga Bloqueada por Saldo Pendiente"}
                  </h3>
                  <p className="mt-1 text-xs text-[var(--brand-text-muted)]">
                    {isEn
                      ? `Complete your remaining balance of $${pendingUsd.toFixed(2)} USD${pendingBs ? ` (${pendingBs} Bs.)` : ""} to unlock clean high-resolution downloads.`
                      : `Para habilitar tus fotos finales sin marca de agua debes cancelar el saldo exacto de $${pendingUsd.toFixed(2)} USD${pendingBs ? ` (${pendingBs} Bs.)` : ""}.`}
                  </p>
                </div>
              </div>
              <Link
                href="/ayuda"
                className="shrink-0 rounded-2xl bg-[var(--brand-accent)] px-5 py-2.5 text-xs font-semibold text-white"
              >
                {isEn ? "Report Payment" : "Coordinar Pago"}
              </Link>
            </div>
          ) : (
            <div className="mt-4 space-y-5">
              <div className="soft-glass flex flex-wrap items-center justify-between gap-3 rounded-3xl p-5">
                <div className="flex items-center gap-2 text-emerald-400">
                  <CheckCircle2 className="h-5 w-5" />
                  <span className="text-sm font-semibold">
                    {isEn
                      ? `${descargas.length} clean high-res photos ready`
                      : `${descargas.length} fotografías finales listas para descargar`}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    disabled={downloadingBatch || descargas.length === 0}
                    onClick={() => void saveAllToPhone()}
                    className="inline-flex items-center gap-2 rounded-2xl bg-[var(--brand-accent)] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[var(--brand-accent-hover)] disabled:opacity-50"
                  >
                    <Smartphone className="h-4 w-4" />
                    <span>
                      {downloadingBatch
                        ? isEn
                          ? "Preparing..."
                          : "Preparando..."
                        : isEn
                          ? "Save all to Phone"
                          : "Guardar todas en el teléfono"}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={downloadingZip || descargas.length === 0}
                    onClick={() => void downloadAllAsZip()}
                    className="inline-flex items-center gap-2 rounded-2xl border border-[var(--brand-border)] px-4 py-2.5 text-xs font-semibold transition hover:border-[var(--brand-secondary)] disabled:opacity-50"
                  >
                    <FileArchive className="h-4 w-4 text-[var(--brand-secondary)]" />
                    <span>
                      {downloadingZip
                        ? isEn
                          ? "Creating .zip..."
                          : "Comprimiendo .zip..."
                        : isEn
                          ? "Download .zip (PC)"
                          : "Descargar .zip (PC)"}
                    </span>
                  </button>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {descargas.map((item) => (
                  <div key={item.id} className="soft-glass overflow-hidden rounded-3xl p-3">
                    <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-black/20">
                      <Image
                        src={item.url_descarga}
                        alt={item.nombre_archivo}
                        fill
                        className="object-cover"
                      />
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2 px-1">
                      <span className="truncate text-xs text-[var(--brand-text-muted)]">
                        {item.nombre_archivo}
                      </span>
                      <button
                        type="button"
                        onClick={() => void saveSingleToGallery(item)}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[var(--brand-secondary)] px-3 py-1.5 text-xs font-semibold text-black transition hover:opacity-90"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>{isEn ? "Save" : "Guardar en Galería"}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ================================================================= */}
      {/* GALERÍA DE SELECCIÓN DE PRUEBAS (CON PROTECCIÓN WATERMARK)        */}
      {/* ================================================================= */}
      <section className="mt-10">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-editorial text-2xl font-semibold">
              {isEn ? "Proof Selection Gallery" : "Galería de Selección de Pruebas"}
            </h2>
            <p className="mt-1 text-xs text-[var(--brand-text-muted)]">
              {isEn
                ? `Your package includes ${fotosIncluidas} photos. Extra photo: $${precioExtraUsd.toFixed(2)} USD.`
                : `Tu paquete incluye ${fotosIncluidas} fotos. Cada foto adicional tiene un costo de $${precioExtraUsd.toFixed(2)} USD.`}
            </p>
          </div>
        </div>

        {pruebas.length === 0 ? (
          <div className="soft-glass rounded-3xl p-10 text-center text-sm text-[var(--brand-text-muted)]">
            {isEn
              ? "Proof photos haven't been uploaded yet."
              : "Aún no se han subido fotografías de prueba para esta sesión."}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {pruebas.map((foto, index) => {
              const isSelected = selectedIds.includes(foto.id);
              const imgSrc = foto.url_marca_agua || foto.url_miniatura;

              return (
                <div
                  key={foto.id}
                  onContextMenu={(e) => e.preventDefault()}
                  className={`soft-glass group relative select-none overflow-hidden rounded-2xl p-2 transition ${
                    isSelected
                      ? "border-[var(--brand-accent)] ring-2 ring-[var(--brand-accent)]"
                      : ""
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setZoom(1);
                      setLightboxIdx(index);
                    }}
                    className="relative block aspect-[4/5] w-full overflow-hidden rounded-xl bg-black/25"
                  >
                    {imgSrc && (
                      <Image
                        src={imgSrc}
                        alt={foto.nombre_archivo}
                        fill
                        draggable={false}
                        onContextMenu={(e) => e.preventDefault()}
                        className="pointer-events-none select-none object-cover"
                      />
                    )}
                  </button>

                  <div className="mt-2 flex items-center justify-between gap-2 px-1">
                    <span className="truncate text-[11px] text-[var(--brand-text-muted)]">
                      {foto.nombre_archivo}
                    </span>
                    <button
                      type="button"
                      disabled={sesion.estado === "completada"}
                      onClick={() => togglePhotoSelection(foto.id)}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition ${
                        isSelected
                          ? "bg-[var(--brand-accent)] text-white"
                          : "border border-[var(--brand-border)] text-[var(--brand-text-muted)] hover:border-[var(--brand-accent)]"
                      } disabled:opacity-50`}
                    >
                      <Heart className={`h-3.5 w-3.5 ${isSelected ? "fill-current" : ""}`} />
                      <span>{isSelected ? (isEn ? "Picked" : "Elegida") : isEn ? "Pick" : "Elegir"}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ================================================================= */}
      {/* BARRA INFERIOR FIJA EN MÓVIL / CONTADOR DE SELECCIÓN               */}
      {/* ================================================================= */}
      {pruebas.length > 0 && sesion.estado !== "completada" && (
        <div className="fixed bottom-0 left-0 right-0 z-30 p-3 sm:p-4">
          <div className="soft-glass-elevated mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 sm:px-6">
            <div>
              <p className="text-sm font-semibold">
                {selectedIds.length} / {fotosIncluidas}{" "}
                <span className="text-xs font-normal text-[var(--brand-text-muted)]">
                  {isEn ? "included" : "incluidas"}
                </span>
              </p>
              {extraCount > 0 && (
                <p className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-secondary)]">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>
                    +{extraCount} {isEn ? "extra" : "extras"}: +${extraTotalUsd.toFixed(2)} USD
                    {extraTotalBs !== null ? ` (${extraTotalBs.toFixed(2)} Bs.)` : ""}
                  </span>
                </p>
              )}
            </div>

            <button
              type="button"
              disabled={selectedIds.length === 0 || submittingSelection}
              onClick={() => void handleConfirmSelection()}
              className="inline-flex items-center gap-2 rounded-2xl bg-[var(--brand-accent)] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[var(--brand-accent-hover)] disabled:opacity-50"
            >
              <Check className="h-4 w-4" />
              <span>
                {submittingSelection
                  ? isEn
                    ? "Sending..."
                    : "Enviando..."
                  : isEn
                    ? "Confirm Selection"
                    : "Confirmar Selección"}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* LIGHTBOX TÁCTIL CON ZOOM Y DESLIZAMIENTO                          */}
      {/* ================================================================= */}
      {activeLightboxFoto && lightboxIdx !== null && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-between bg-black/95 p-4 select-none"
          onContextMenu={(e) => e.preventDefault()}
          onTouchStart={(e) => {
            touchStartX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartX.current === null) return;
            const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
            const delta = endX - touchStartX.current;
            if (delta > 50) {
              setZoom(1);
              setLightboxIdx((lightboxIdx - 1 + pruebas.length) % pruebas.length);
            } else if (delta < -50) {
              setZoom(1);
              setLightboxIdx((lightboxIdx + 1) % pruebas.length);
            }
            touchStartX.current = null;
          }}
        >
          <div className="flex items-center justify-between text-white">
            <span className="text-xs font-medium">
              {lightboxIdx + 1} / {pruebas.length} · {activeLightboxFoto.nombre_archivo}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
                className="rounded-full bg-white/10 p-2 hover:bg-white/20"
                aria-label="Alejar"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.5).toFixed(1))))}
                className="rounded-full bg-white/10 p-2 hover:bg-white/20"
                aria-label="Acercar"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setLightboxIdx(null)}
                className="rounded-full bg-white/10 p-2 hover:bg-white/20"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="relative flex flex-1 items-center justify-center overflow-auto">
            {pruebas.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setLightboxIdx((lightboxIdx - 1 + pruebas.length) % pruebas.length);
                  }}
                  className="absolute left-2 z-10 rounded-full bg-white/10 p-2.5 text-white hover:bg-white/20"
                  aria-label="Anterior"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setLightboxIdx((lightboxIdx + 1) % pruebas.length);
                  }}
                  className="absolute right-2 z-10 rounded-full bg-white/10 p-2.5 text-white hover:bg-white/20"
                  aria-label="Siguiente"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}

            {(activeLightboxFoto.url_marca_agua || activeLightboxFoto.url_miniatura) && (
              <div
                style={{ transform: `scale(${zoom})` }}
                className="transition-transform duration-200"
              >
                <Image
                  src={
                    (activeLightboxFoto.url_marca_agua ||
                      activeLightboxFoto.url_miniatura) as string
                  }
                  alt={activeLightboxFoto.nombre_archivo}
                  width={1200}
                  height={1400}
                  draggable={false}
                  onContextMenu={(e) => e.preventDefault()}
                  className="pointer-events-none max-h-[75vh] w-auto select-none object-contain"
                />
              </div>
            )}
          </div>

          <div className="flex justify-center pt-3">
            <button
              type="button"
              disabled={sesion.estado === "completada"}
              onClick={() => togglePhotoSelection(activeLightboxFoto.id)}
              className={`inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-xs font-semibold transition ${
                selectedIds.includes(activeLightboxFoto.id)
                  ? "bg-[var(--brand-accent)] text-white"
                  : "bg-white/15 text-white hover:bg-white/25"
              }`}
            >
              <Heart
                className={`h-4 w-4 ${
                  selectedIds.includes(activeLightboxFoto.id) ? "fill-current" : ""
                }`}
              />
              <span>
                {selectedIds.includes(activeLightboxFoto.id)
                  ? isEn
                    ? "Selected"
                    : "Seleccionada"
                  : isEn
                    ? "Select Photo"
                    : "Seleccionar Foto"}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function SesionClienteDetallePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
          <div className="soft-glass h-72 animate-pulse rounded-3xl" />
        </div>
      }
    >
      <SesionClienteDetalleContent params={params} />
    </Suspense>
  );
}
