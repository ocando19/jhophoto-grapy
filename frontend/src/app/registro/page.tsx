"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Aperture, ArrowRight, Eye, EyeOff, Lock, Mail, Phone, User } from "lucide-react";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { useTheme } from "@/context/ThemeContext";
import { TurnstileWidget } from "@/components/TurnstileWidget";

function RegistroFormContent() {
  const { registerCliente } = useAuth();
  const { language, t } = useLanguage();
  const { theme } = useTheme();
  const searchParams = useSearchParams();
  const redirectTarget = searchParams.get("redirect");

  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [telefono, setTelefono] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);

    if (password !== confirmPassword) {
      setErrorMsg(t.auth.passwordMismatch);
      return;
    }

    if (!turnstileToken) {
      setErrorMsg(t.auth.turnstileRequired);
      return;
    }

    setSubmitting(true);
    try {
      await registerCliente(
        {
          nombre: nombre.trim(),
          correo: correo.trim(),
          telefono: telefono.trim() || undefined,
          password,
          idioma: language,
          tema: theme,
          turnstile_token: turnstileToken,
        },
        redirectTarget,
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg("No se pudo completar el registro. Inténtalo nuevamente.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const loginHref = redirectTarget
    ? `/login?redirect=${encodeURIComponent(redirectTarget)}`
    : "/login";

  return (
    <div className="mx-auto flex min-h-[calc(100vh-5.5rem)] max-w-7xl items-center px-4 py-10 sm:px-6">
      <div className="soft-glass grid w-full overflow-hidden rounded-3xl lg:grid-cols-2">
        <div className="flex flex-col justify-center p-7 sm:p-12">
          <span className="text-xs font-semibold uppercase tracking-widest text-[var(--brand-accent)]">
            {t.auth.registerBadge}
          </span>
          <h1 className="font-editorial mt-2 text-3xl font-semibold sm:text-4xl">
            {t.auth.registerTitle}
          </h1>
          <p className="mt-2 text-sm text-[var(--brand-text-muted)]">
            {t.auth.registerSubtitle}
          </p>

          {errorMsg && (
            <div className="mt-5 rounded-2xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--brand-text-muted)]">
                {t.auth.fullName}
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--brand-text-muted)]" />
                <input
                  type="text"
                  required
                  minLength={2}
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Sofía Mendoza"
                  className="w-full rounded-2xl border border-[var(--brand-border)] bg-transparent py-3 pl-10 pr-4 text-sm outline-none transition focus:border-[var(--brand-accent)]"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--brand-text-muted)]">
                  {t.auth.email}
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--brand-text-muted)]" />
                  <input
                    type="email"
                    required
                    value={correo}
                    onChange={(e) => setCorreo(e.target.value)}
                    placeholder="sofia@correo.com"
                    className="w-full rounded-2xl border border-[var(--brand-border)] bg-transparent py-3 pl-10 pr-4 text-sm outline-none transition focus:border-[var(--brand-accent)]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--brand-text-muted)]">
                  {t.auth.phone}
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--brand-text-muted)]" />
                  <input
                    type="tel"
                    value={telefono}
                    onChange={(e) => setTelefono(e.target.value)}
                    placeholder="+58 412 000 0000"
                    className="w-full rounded-2xl border border-[var(--brand-border)] bg-transparent py-3 pl-10 pr-4 text-sm outline-none transition focus:border-[var(--brand-accent)]"
                  />
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--brand-text-muted)]">
                  {t.auth.password}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--brand-text-muted)]" />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-2xl border border-[var(--brand-border)] bg-transparent py-3 pl-10 pr-10 text-sm outline-none transition focus:border-[var(--brand-accent)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--brand-text-muted)] hover:text-[var(--brand-text)]"
                    aria-label="Mostrar u ocultar contraseña"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--brand-text-muted)]">
                  {t.auth.confirmPassword}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--brand-text-muted)]" />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-2xl border border-[var(--brand-border)] bg-transparent py-3 pl-10 pr-4 text-sm outline-none transition focus:border-[var(--brand-accent)]"
                  />
                </div>
              </div>
            </div>

            <div className="pt-1">
              <TurnstileWidget
                onVerify={(token) => setTurnstileToken(token)}
                onExpire={() => setTurnstileToken("")}
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand-accent)] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
            >
              <span>{submitting ? t.auth.loading : t.auth.submitRegister}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-[var(--brand-text-muted)]">
            {t.auth.hasAccount}{" "}
            <Link
              href={loginHref}
              className="font-semibold text-[var(--brand-secondary)] hover:underline"
            >
              {t.auth.loginHere}
            </Link>
          </p>
        </div>

        <div className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-[#271C17] via-[#1C1B1A] to-[#342318] p-12 text-[#F5F2ED] lg:flex">
          <div
            className="pointer-events-none absolute -left-16 top-12 h-72 w-72 rounded-full bg-[var(--brand-secondary)]/20 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-20 right-6 h-80 w-80 rounded-full bg-[var(--brand-accent)]/25 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative z-10 flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-[var(--brand-accent)]">
              <Aperture className="h-5 w-5" />
            </span>
            <span className="font-editorial text-xl font-semibold">jhophoto_grapy</span>
          </div>

          <div className="relative z-10 my-auto space-y-6">
            <div className="h-px w-16 bg-[var(--brand-accent)]" />
            <blockquote className="font-editorial text-3xl font-medium leading-snug">
              “{t.auth.editorialQuote}”
            </blockquote>
            <p className="max-w-sm text-sm leading-relaxed text-[#A9A29A]">
              {t.auth.editorialCaption}
            </p>
            <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
                <p className="font-semibold text-[var(--brand-secondary)]">Pruebas WebP</p>
                <p className="mt-1 text-[#A9A29A]">Selección en línea con marca de agua.</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
                <p className="font-semibold text-[var(--brand-accent)]">Descarga Segura</p>
                <p className="mt-1 text-[#A9A29A]">Entrega final limpia en alta resolución.</p>
              </div>
            </div>
          </div>

          <div className="relative z-10 flex items-center justify-between border-t border-white/10 pt-5 text-xs text-[#A9A29A]">
            <span>Protegido con Turnstile</span>
            <span>ES / EN · Dark / Light</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function RegistroPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-16 text-center text-sm">...</div>}>
      <RegistroFormContent />
    </Suspense>
  );
}
