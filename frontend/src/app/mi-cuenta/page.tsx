"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Lock,
  Phone,
  Save,
  Sparkles,
  User,
} from "lucide-react";
import { ApiError, apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import type { EstadoSesion, LanguageCode, SesionFotografica, ThemeMode } from "@/types/studio";

const PROGRESS_STEPS: EstadoSesion[] = [
  "pendiente_confirmacion",
  "agendada",
  "en_seleccion",
  "en_edicion",
  "completada",
];

function getStepLabel(step: EstadoSesion, isEn: boolean): string {
  const labels: Record<EstadoSesion, { es: string; en: string }> = {
    pendiente_confirmacion: { es: "Por confirmar", en: "Pending" },
    agendada: { es: "Agendada", en: "Scheduled" },
    en_seleccion: { es: "En selección", en: "Selecting" },
    en_edicion: { es: "En edición", en: "Editing" },
    completada: { es: "Completada", en: "Completed" },
    cancelada: { es: "Cancelada", en: "Cancelled" },
  };
  return isEn ? labels[step].en : labels[step].es;
}

export default function MiCuentaPage() {
  const router = useRouter();
  const { user, token, isAuthenticated, isLoading: authLoading, updateProfile } = useAuth();
  const { language } = useLanguage();
  const isEn = language === "en";

  const [sesiones, setSesiones] = useState<SesionFotografica[]>([]);
  const [loadingSesiones, setLoadingSesiones] = useState(true);

  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [idioma, setIdioma] = useState<LanguageCode>("es");
  const [tema, setTema] = useState<ThemeMode>("dark");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [profileSyncedUserId, setProfileSyncedUserId] = useState<number | null>(null);

  const [saving, setSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: "ok" | "err"; text: string } | null>(
    null,
  );

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.replace("/login?redirect=/mi-cuenta");
    }
  }, [authLoading, isAuthenticated, router]);

  useEffect(() => {
    if (!user || profileSyncedUserId === user.id) return;
    Promise.resolve().then(() => {
      setNombre(user.nombre);
      setTelefono(user.telefono ?? "");
      setIdioma(user.idioma);
      setTema(user.tema);
      setProfileSyncedUserId(user.id);
    });
  }, [user, profileSyncedUserId]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    apiFetch<SesionFotografica[]>("/sesiones", { token })
      .then((res) => {
        if (active) setSesiones(res);
      })
      .catch(() => {
        if (active) setSesiones([]);
      })
      .finally(() => {
        if (active) setLoadingSesiones(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const handleSaveProfile = async (event: FormEvent) => {
    event.preventDefault();
    setProfileMsg(null);

    if (password && password.length < 8) {
      setProfileMsg({
        type: "err",
        text: isEn
          ? "Password must be at least 8 characters."
          : "La contraseña debe tener al menos 8 caracteres.",
      });
      return;
    }

    if (password && password !== confirmPassword) {
      setProfileMsg({
        type: "err",
        text: isEn ? "Passwords do not match." : "Las contraseñas no coinciden.",
      });
      return;
    }

    setSaving(true);
    try {
      await updateProfile({
        nombre: nombre.trim(),
        telefono: telefono.trim() || null,
        idioma,
        tema,
        ...(password ? { password } : {}),
      });
      setPassword("");
      setConfirmPassword("");
      setProfileMsg({
        type: "ok",
        text: isEn ? "Profile updated successfully." : "Perfil actualizado correctamente.",
      });
    } catch (err) {
      setProfileMsg({
        type: "err",
        text:
          err instanceof ApiError
            ? err.message
            : isEn
              ? "Could not update profile."
              : "No se pudo actualizar el perfil.",
      });
    } finally {
      setSaving(false);
    }
  };

  if (authLoading || !isAuthenticated || !user) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="soft-glass h-64 animate-pulse rounded-3xl p-8" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[var(--brand-secondary)]">
          <Sparkles className="h-3.5 w-3.5" />
          {isEn ? "Client Workspace" : "Área Personal"}
        </span>
        <h1 className="font-editorial mt-1 text-3xl font-semibold sm:text-4xl">
          {isEn ? `Welcome, ${user.nombre}` : `Hola, ${user.nombre}`}
        </h1>
      </div>

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Columna Perfil */}
        <section className="lg:col-span-5">
          <form onSubmit={handleSaveProfile} className="soft-glass space-y-4 rounded-3xl p-6">
            <h2 className="font-editorial text-2xl font-semibold">
              {isEn ? "My Profile" : "Mis Datos"}
            </h2>

            {profileMsg && (
              <div
                className={`rounded-2xl border px-4 py-2.5 text-xs ${
                  profileMsg.type === "ok"
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                    : "border-red-500/40 bg-red-500/10 text-red-300"
                }`}
              >
                {profileMsg.text}
              </div>
            )}

            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs text-[var(--brand-text-muted)]">
                <User className="h-3.5 w-3.5" />
                <span>{isEn ? "Full name" : "Nombre completo"}</span>
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                className="w-full rounded-2xl border border-[var(--brand-border)] bg-transparent px-4 py-2.5 text-sm outline-none focus:border-[var(--brand-accent)]"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs text-[var(--brand-text-muted)]">
                <Phone className="h-3.5 w-3.5" />
                <span>{isEn ? "Phone / WhatsApp" : "Teléfono / WhatsApp"}</span>
              </label>
              <input
                type="tel"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                className="w-full rounded-2xl border border-[var(--brand-border)] bg-transparent px-4 py-2.5 text-sm outline-none focus:border-[var(--brand-accent)]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs text-[var(--brand-text-muted)]">
                  {isEn ? "Language" : "Idioma"}
                </label>
                <select
                  value={idioma}
                  onChange={(e) => setIdioma(e.target.value as LanguageCode)}
                  className="w-full rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-surface-solid)] px-3 py-2.5 text-sm outline-none focus:border-[var(--brand-accent)]"
                >
                  <option value="es">Español (ES)</option>
                  <option value="en">English (EN)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--brand-text-muted)]">
                  {isEn ? "Theme" : "Tema"}
                </label>
                <select
                  value={tema}
                  onChange={(e) => setTema(e.target.value as ThemeMode)}
                  className="w-full rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-surface-solid)] px-3 py-2.5 text-sm outline-none focus:border-[var(--brand-accent)]"
                >
                  <option value="dark">{isEn ? "Warm Dark" : "Oscuro cálido"}</option>
                  <option value="light">{isEn ? "Warm Light" : "Claro descansado"}</option>
                </select>
              </div>
            </div>

            <div className="border-t border-[var(--brand-border)] pt-3">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-[var(--brand-text-muted)]">
                <Lock className="h-3.5 w-3.5" />
                <span>
                  {isEn ? "Change password (optional)" : "Cambiar contraseña (opcional)"}
                </span>
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isEn ? "New password" : "Nueva contraseña"}
                  className="w-full rounded-2xl border border-[var(--brand-border)] bg-transparent px-3.5 py-2.5 text-xs outline-none focus:border-[var(--brand-accent)]"
                />
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={isEn ? "Confirm password" : "Confirmar"}
                  className="w-full rounded-2xl border border-[var(--brand-border)] bg-transparent px-3.5 py-2.5 text-xs outline-none focus:border-[var(--brand-accent)]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand-accent)] px-5 py-3 text-xs font-semibold text-white transition hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? (isEn ? "Saving..." : "Guardando...") : isEn ? "Save Changes" : "Guardar Cambios"}</span>
            </button>
          </form>
        </section>

        {/* Columna Mis Sesiones */}
        <section className="space-y-4 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-2xl font-semibold">
              {isEn ? "My Photo Sessions" : "Mis Sesiones Fotográficas"}
            </h2>
            <Link
              href="/paquetes"
              className="text-xs font-semibold text-[var(--brand-accent)] hover:underline"
            >
              + {isEn ? "Book new" : "Nueva sesión"}
            </Link>
          </div>

          {loadingSesiones ? (
            <div className="space-y-4">
              <div className="soft-glass h-40 animate-pulse rounded-3xl" />
              <div className="soft-glass h-40 animate-pulse rounded-3xl" />
            </div>
          ) : sesiones.length === 0 ? (
            <div className="soft-glass rounded-3xl p-10 text-center">
              <Calendar className="mx-auto mb-3 h-10 w-10 text-[var(--brand-text-muted)] opacity-60" />
              <p className="text-sm text-[var(--brand-text-muted)]">
                {isEn
                  ? "You haven't booked any photo sessions yet."
                  : "Aún no tienes sesiones fotográficas registradas."}
              </p>
              <Link
                href="/paquetes"
                className="mt-4 inline-flex rounded-2xl bg-[var(--brand-accent)] px-5 py-2.5 text-xs font-semibold text-white"
              >
                {isEn ? "Explore packages" : "Explorar paquetes"}
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {sesiones.map((sesion) => {
                const activeIdx = PROGRESS_STEPS.indexOf(sesion.estado);
                const isCancelled = sesion.estado === "cancelada";
                const pendingUsd = Number(sesion.saldo_pendiente_usd);

                return (
                  <article key={sesion.id} className="soft-glass rounded-3xl p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <span className="text-xs font-semibold uppercase tracking-wider text-[var(--brand-secondary)]">
                          {sesion.codigo_sesion}
                        </span>
                        <p className="mt-1 text-xs text-[var(--brand-text-muted)]">
                          {new Date(sesion.fecha_sesion).toLocaleString(isEn ? "en-US" : "es-VE")}
                          {sesion.es_domicilio ? (isEn ? " · Home service" : " · A domicilio") : ""}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-bold">${Number(sesion.total_usd).toFixed(2)} USD</p>
                        <p className="text-[11px] text-[var(--brand-text-muted)]">
                          {Number(sesion.total_bs).toFixed(2)} Bs.
                        </p>
                      </div>
                    </div>

                    {/* Barra de progreso visual */}
                    {isCancelled ? (
                      <div className="mt-4 rounded-xl bg-red-500/15 px-3 py-2 text-xs font-semibold text-red-300">
                        {getStepLabel("cancelada", isEn)}
                      </div>
                    ) : (
                      <div className="mt-5">
                        <div className="grid grid-cols-5 gap-1.5">
                          {PROGRESS_STEPS.map((step, idx) => {
                            const reached = activeIdx >= idx;
                            return (
                              <div key={step} className="space-y-1.5">
                                <div
                                  className={`h-2 rounded-full transition ${
                                    reached
                                      ? idx === activeIdx
                                        ? "bg-[var(--brand-accent)]"
                                        : "bg-[var(--brand-secondary)]"
                                      : "bg-white/10"
                                  }`}
                                />
                                <p
                                  className={`truncate text-[10px] font-medium ${
                                    reached
                                      ? "text-[var(--brand-text)]"
                                      : "text-[var(--brand-text-muted)] opacity-60"
                                  }`}
                                >
                                  {getStepLabel(step, isEn)}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--brand-border)] pt-4">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                          pendingUsd > 0 ? "text-[var(--brand-secondary)]" : "text-emerald-400"
                        }`}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {pendingUsd > 0
                          ? isEn
                            ? `Pending balance: $${pendingUsd.toFixed(2)} USD`
                            : `Saldo pendiente: $${pendingUsd.toFixed(2)} USD`
                          : isEn
                            ? "Paid in full"
                            : "Solvente ($0.00)"}
                      </span>

                      <Link
                        href={`/mi-cuenta/sesion/${sesion.id}`}
                        className="inline-flex items-center gap-2 rounded-2xl bg-[var(--brand-accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--brand-accent-hover)]"
                      >
                        <span>
                          {sesion.estado === "en_seleccion"
                            ? isEn
                              ? "Select Proofs"
                              : "Seleccionar Pruebas"
                            : sesion.estado === "completada"
                              ? isEn
                                ? "View & Download Finals"
                                : "Ver y Descargar"
                              : isEn
                                ? "View Session"
                                : "Ver Sesión"}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
