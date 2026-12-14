"use client";

import { useSyncExternalStore } from "react";
import { Cookie } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

const COOKIE_CONSENT_KEY = "jhophoto_cookies_consent";
const COOKIE_EVENT = "jhophoto:cookie-consent";

function getConsentSnapshot(): string | null {
  if (typeof window === "undefined") {
    return "pending";
  }
  return window.localStorage.getItem(COOKIE_CONSENT_KEY);
}

function getServerConsentSnapshot(): string | null {
  return "pending";
}

function subscribeConsent(callback: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  window.addEventListener("storage", callback);
  window.addEventListener(COOKIE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(COOKIE_EVENT, callback);
  };
}

export function CookieBanner() {
  const { t } = useLanguage();
  const consent = useSyncExternalStore(
    subscribeConsent,
    getConsentSnapshot,
    getServerConsentSnapshot,
  );

  if (consent !== null) {
    return null;
  }

  const handleDecision = (value: "accepted" | "rejected") => {
    window.localStorage.setItem(COOKIE_CONSENT_KEY, value);
    window.dispatchEvent(new Event(COOKIE_EVENT));
  };

  return (
    <div className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-xl sm:right-auto">
      <div className="soft-glass-elevated flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Cookie className="mt-0.5 h-5 w-5 shrink-0 text-[var(--brand-secondary)]" />
          <p className="text-xs leading-relaxed text-[var(--brand-text-muted)]">
            {t.cookies.text}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
          <button
            type="button"
            onClick={() => handleDecision("rejected")}
            className="rounded-xl border border-[var(--brand-border)] px-3 py-1.5 text-xs font-medium text-[var(--brand-text-muted)] transition hover:text-[var(--brand-text)]"
          >
            {t.cookies.reject}
          </button>
          <button
            type="button"
            onClick={() => handleDecision("accepted")}
            className="rounded-xl bg-[var(--brand-accent)] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--brand-accent-hover)]"
          >
            {t.cookies.accept}
          </button>
        </div>
      </div>
    </div>
  );
}
