"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Aperture,
  Bell,
  Check,
  Globe,
  LogOut,
  Menu,
  Moon,
  ShoppingBag,
  Sun,
  User as UserIcon,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { useLanguage } from "@/context/LanguageContext";
import { useTheme } from "@/context/ThemeContext";
import { CartDrawer } from "@/components/CartDrawer";
import type { Notificacion, TasaCambio } from "@/types/studio";

export function Navbar() {
  const { isDark, toggleTheme } = useTheme();
  const { language, toggleLanguage, t } = useLanguage();
  const { user, token, isAuthenticated, isAdmin, logout } = useAuth();
  const { itemCount } = useCart();

  const [cartOpen, setCartOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notificacion[]>([]);
  const [exchangeRate, setExchangeRate] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<TasaCambio>("/catalogo/tasa-cambio")
      .then((res) => {
        if (active) setExchangeRate(Number(res.valor_bs_por_usd));
      })
      .catch(() => {
        // Mantiene null si el backend aún no responde
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!token) return;

    apiFetch<Notificacion[]>("/notificaciones", { token })
      .then((res) => {
        if (active) setNotifications(res);
      })
      .catch(() => {
        // Silencia si falla la carga de notificaciones
      });
    return () => {
      active = false;
    };
  }, [token]);

  const unreadCount = isAuthenticated
    ? notifications.filter((item) => !item.leida).length
    : 0;

  const markAsRead = async (id: number) => {
    if (!token) return;
    try {
      const updated = await apiFetch<Notificacion>(`/notificaciones/${id}/leer`, {
        method: "PATCH",
        token,
      });
      setNotifications((prev) =>
        prev.map((item) => (item.id === id ? updated : item)),
      );
    } catch {
      // Sin acción si falla
    }
  };

  const navLinks = [
    { href: "/", label: t.nav.home },
    { href: "/portafolio", label: t.nav.portfolio },
    { href: "/paquetes", label: t.nav.packages },
    { href: "/promociones", label: t.nav.promotions },
    { href: "/ayuda", label: t.nav.contact },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 px-4 pt-3 sm:px-6">
        <nav className="soft-glass mx-auto flex max-w-7xl items-center justify-between rounded-2xl px-4 py-3 sm:px-6">
          {/* Marca */}
          <Link href="/" className="group flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--brand-accent)]/15 text-[var(--brand-accent)] transition group-hover:bg-[var(--brand-accent)] group-hover:text-white">
              <Aperture className="h-5 w-5" />
            </span>
            <span className="font-editorial text-lg font-semibold tracking-wide sm:text-xl">
              jhophoto<span className="text-[var(--brand-accent)]">_grapy</span>
            </span>
          </Link>

          {/* Enlaces Desktop */}
          <div className="hidden items-center gap-7 lg:flex">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="text-sm font-medium text-[var(--brand-text-muted)] transition hover:text-[var(--brand-text)]"
              >
                {link.label}
              </Link>
            ))}
          </div>

          {/* Controles Derecha */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Selector de idioma ES / EN */}
            <button
              type="button"
              onClick={toggleLanguage}
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--brand-border)] px-2.5 py-2 text-xs font-semibold uppercase transition hover:border-[var(--brand-accent)]/60"
              title="Cambiar idioma"
              aria-label="Cambiar idioma"
            >
              <Globe className="h-3.5 w-3.5 text-[var(--brand-secondary)]" />
              <span>{language}</span>
            </button>

            {/* Interruptor de tema */}
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-xl border border-[var(--brand-border)] p-2 text-[var(--brand-text-muted)] transition hover:border-[var(--brand-accent)]/60 hover:text-[var(--brand-text)]"
              title={isDark ? "Modo claro" : "Modo oscuro"}
              aria-label={isDark ? "Modo claro" : "Modo oscuro"}
            >
              {isDark ? <Sun className="h-4 w-4 text-[var(--brand-secondary)]" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Botón de carrito */}
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="relative rounded-xl border border-[var(--brand-border)] p-2 text-[var(--brand-text-muted)] transition hover:border-[var(--brand-accent)]/60 hover:text-[var(--brand-text)]"
              aria-label={t.nav.cart}
            >
              <ShoppingBag className="h-4 w-4" />
              {itemCount > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--brand-accent)] px-1 text-[10px] font-bold text-white">
                  {itemCount}
                </span>
              )}
            </button>

            {/* Campanita de notificaciones */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((prev) => !prev);
                  setProfileOpen(false);
                }}
                className="relative rounded-xl border border-[var(--brand-border)] p-2 text-[var(--brand-text-muted)] transition hover:border-[var(--brand-accent)]/60 hover:text-[var(--brand-text)]"
                aria-label={t.nav.notifications}
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--brand-secondary)] px-1 text-[10px] font-bold text-black">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="soft-glass-elevated absolute right-0 mt-2 w-80 rounded-2xl p-4">
                  <div className="mb-2 flex items-center justify-between border-b border-[var(--brand-border)] pb-2">
                    <span className="text-xs font-semibold uppercase tracking-wider">
                      {t.nav.notifications}
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-[var(--brand-text-muted)] hover:text-[var(--brand-text)]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  {!isAuthenticated || notifications.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[var(--brand-text-muted)]">
                      {t.nav.noNotifications}
                    </p>
                  ) : (
                    <div className="max-h-64 space-y-2 overflow-y-auto">
                      {notifications.slice(0, 8).map((n) => (
                        <div
                          key={n.id}
                          className={`rounded-xl border border-[var(--brand-border)] p-2.5 text-xs ${
                            n.leida ? "opacity-65" : "bg-[var(--brand-accent)]/10"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold">
                              {language === "en" ? n.titulo_en : n.titulo_es}
                            </p>
                            {!n.leida && (
                              <button
                                type="button"
                                onClick={() => markAsRead(n.id)}
                                className="rounded p-0.5 text-[var(--brand-accent)] hover:bg-white/10"
                                title="Marcar leída"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                          <p className="mt-1 text-[var(--brand-text-muted)]">
                            {language === "en" ? n.mensaje_en : n.mensaje_es}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Login / Perfil */}
            {isAuthenticated && user ? (
              <div className="relative hidden sm:block">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen((prev) => !prev);
                    setNotifOpen(false);
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-[var(--brand-accent)]/15 px-3 py-2 text-xs font-semibold text-[var(--brand-text)] transition hover:bg-[var(--brand-accent)]/25"
                >
                  <UserIcon className="h-3.5 w-3.5 text-[var(--brand-accent)]" />
                  <span className="max-w-28 truncate">{user.nombre}</span>
                </button>
                {profileOpen && (
                  <div className="soft-glass-elevated absolute right-0 mt-2 w-56 rounded-2xl p-2 text-sm">
                    <div className="border-b border-[var(--brand-border)] px-3 py-2">
                      <p className="truncate font-medium">{user.nombre}</p>
                      <p className="text-[11px] uppercase tracking-wider text-[var(--brand-secondary)]">
                        {isAdmin ? t.chatbot.roleAdmin : t.chatbot.roleClient}
                      </p>
                    </div>
                    <Link
                      href="/mi-cuenta"
                      onClick={() => setProfileOpen(false)}
                      className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs transition hover:bg-white/5"
                    >
                      <UserIcon className="h-3.5 w-3.5 text-[var(--brand-secondary)]" />
                      {t.nav.profile}
                    </Link>
                    <Link
                      href="/carrito"
                      onClick={() => setProfileOpen(false)}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs transition hover:bg-white/5"
                    >
                      <ShoppingBag className="h-3.5 w-3.5 text-[var(--brand-accent)]" />
                      {t.nav.cart}
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        logout();
                      }}
                      className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs text-red-400 transition hover:bg-white/5"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      {t.nav.logout}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link
                href="/login"
                className="hidden items-center gap-1.5 rounded-xl bg-[var(--brand-accent)] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[var(--brand-accent-hover)] sm:inline-flex"
              >
                <UserIcon className="h-3.5 w-3.5" />
                <span>{t.nav.login}</span>
              </Link>
            )}

            {/* Menú móvil */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="rounded-xl border border-[var(--brand-border)] p-2 lg:hidden"
              aria-label="Abrir menú"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </nav>

        {/* Menú desplegable móvil */}
        {mobileMenuOpen && (
          <div className="soft-glass-elevated mx-auto mt-2 flex max-w-7xl flex-col gap-2 rounded-2xl p-4 lg:hidden">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2 text-sm font-medium transition hover:bg-white/5"
              >
                {link.label}
              </Link>
            ))}
            <div className="mt-2 border-t border-[var(--brand-border)] pt-3">
              {isAuthenticated && user ? (
                <div className="flex flex-col gap-2">
                  <Link
                    href="/mi-cuenta"
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-xl border border-[var(--brand-border)] px-3 py-2 text-center text-xs font-semibold"
                  >
                    {t.nav.profile} ({user.nombre})
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      logout();
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-red-500/15 px-3 py-2 text-xs font-semibold text-red-400"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    {t.nav.logout}
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex-1 rounded-xl bg-[var(--brand-accent)] py-2.5 text-center text-xs font-semibold text-white"
                  >
                    {t.nav.login}
                  </Link>
                  <Link
                    href="/registro"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex-1 rounded-xl border border-[var(--brand-border)] py-2.5 text-center text-xs font-semibold"
                  >
                    {t.nav.register}
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      <CartDrawer
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        exchangeRate={exchangeRate}
      />
    </>
  );
}
