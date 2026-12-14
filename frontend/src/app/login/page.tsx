"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Aperture, ArrowRight, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";

function LoginFormContent() {
  const { login } = useAuth();
  const { t } = useLanguage();
  const searchParams = useSearchParams();
  const redirectTarget = searchParams.get("redirect");

  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      await login(correo.trim(), password, redirectTarget);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg("No se pudo iniciar sesión. Verifica tu conexión.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const registerHref = redirectTarget
    ? `/registro?redirect=${encodeURIComponent(redirectTarget)}`
    : "/registro";

  return (
    <div className="mx-auto flex min-h-[calc(100vh-5.5rem)] max-w-7xl items-center px-4 py-10 sm:px-6">
      <div className="soft-glass grid w-full overflow-hidden rounded-3xl lg:grid-cols-2">
        <div className="flex flex-col justify-center p-7 sm:p-12">
          <span className="text-xs font-semibold uppercase tracking-widest text-[var(--brand-accent)]">
            {t.auth.loginBadge}
          </span>
          <h1 className="font-editorial mt-2 text-3xl font-semibold sm:text-4xl">
            {t.auth.loginTitle}
          </h1>
          <p className="mt-2 text-sm text-[var(--brand-text-muted)]">
            {t.auth.loginSubtitle}
          </p>

          {errorMsg && (
            <div className="mt-5 rounded-2xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-7 space-y-5">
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
                  placeholder="cliente@correo.com"
                  className="w-full rounded-2xl border border-[var(--brand-border)] bg-transparent py-3 pl-10 pr-4 text-sm outline-none transition focus:border-[var(--brand-accent)]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--brand-text-muted)]">
                {t.auth.password}
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--brand-text-muted)]" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-2xl border border-[var(--brand-border)] bg-transparent py-3 pl-10 pr-11 text-sm outline-none transition focus:border-[var(--brand-accent)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--brand-text-muted)] hover:text-[var(--brand-text)]"
                  aria-label="Mostrar u ocultar contraseña"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand-accent)] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[var(--brand-accent-hover)] disabled:opacity-60"
            >
              <span>{submitting ? t.auth.loading : t.auth.submitLogin}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-[var(--brand-text-muted)]">
            {t.auth.noAccount}{" "}
            <Link
              href={registerHref}
              className="font-semibold text-[var(--brand-secondary)] hover:underline"
            >
              {t.auth.registerHere}
            </Link>
          </p>
        </div>

        <div className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-[#2B1E19] via-[#1C1B1A] to-[#3B2616] p-12 text-[#F5F2ED] lg:flex">
          <div
            className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-[var(--brand-accent)]/25 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-24 left-10 h-72 w-72 rounded-full bg-[var(--brand-secondary)]/20 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative z-10 flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-[var(--brand-secondary)]">
              <Aperture className="h-5 w-5" />
            </span>
            <span className="font-editorial text-xl font-semibold">jhophoto_grapy</span>
          </div>

          <div className="relative z-10 my-auto space-y-5">
            <div className="h-px w-16 bg-[var(--brand-secondary)]" />
            <blockquote className="font-editorial text-3xl font-medium leading-snug">
              “{t.auth.editorialQuote}”
            </blockquote>
            <p className="max-w-sm text-sm leading-relaxed text-[#A9A29A]">
              {t.auth.editorialCaption}
            </p>
          </div>

          <div className="relative z-10 flex items-center justify-between border-t border-white/10 pt-5 text-xs text-[#A9A29A]">
            <span>Estudio Editorial</span>
            <span>Galerías Privadas · USD / Bs.</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-16 text-center text-sm">...</div>}>
      <LoginFormContent />
    </Suspense>
  );
}
