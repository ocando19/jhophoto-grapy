"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Send, Sparkles, Volume2, VolumeX, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import type { ChatbotResponse } from "@/types/studio";

interface ChatMessage {
  id: string;
  sender: "user" | "bot";
  text: string;
}

function StudioAvatar({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle cx="20" cy="20" r="19" fill="#1C1B1A" stroke="#E5A93C" strokeWidth="1.5" />
      <rect x="9" y="13" width="22" height="15" rx="4" stroke="#F5F2ED" strokeWidth="1.8" />
      <path d="M15 13L17 10H23L25 13" stroke="#E5A93C" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="20" cy="20.5" r="4.2" fill="#D95D39" />
      <circle cx="20" cy="20.5" r="1.6" fill="#FAF8F5" />
    </svg>
  );
}

function playNotificationChime() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.24);
  } catch {
    // Ignora si el navegador bloquea reproducción automática de audio
  }
}

export function ChatbotWidget() {
  const { token, isAdmin, isAuthenticated } = useAuth();
  const { language, t } = useLanguage();

  const [isOpen, setIsOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const msgCounterRef = useRef(0);

  useEffect(() => {
    const handleOpenEvent = () => setIsOpen(true);
    window.addEventListener("jhophoto:open-chatbot", handleOpenEvent);
    return () => window.removeEventListener("jhophoto:open-chatbot", handleOpenEvent);
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isOpen]);

  const roleLabel = isAdmin
    ? t.chatbot.roleAdmin
    : isAuthenticated
      ? t.chatbot.roleClient
      : t.chatbot.roleVisitor;

  const welcomeMessage = isAdmin ? t.chatbot.welcomeAdmin : t.chatbot.welcomeVisitor;
  const quickSuggestions = isAdmin
    ? t.chatbot.suggestionsAdmin
    : t.chatbot.suggestionsVisitor;

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || isSending) return;

    msgCounterRef.current += 1;
    const userMsg: ChatMessage = {
      id: `user-${msgCounterRef.current}`,
      sender: "user",
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsSending(true);

    try {
      const response = await apiFetch<ChatbotResponse>("/chatbot", {
        method: "POST",
        token,
        body: JSON.stringify({
          mensaje: trimmed,
          idioma: language,
        }),
      });
      msgCounterRef.current += 1;
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${msgCounterRef.current}`,
          sender: "bot",
          text: response.respuesta,
        },
      ]);
      if (!isMuted) {
        playNotificationChime();
      }
    } catch {
      msgCounterRef.current += 1;
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-err-${msgCounterRef.current}`,
          sender: "bot",
          text: t.chatbot.errorReply,
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void sendMessage(input);
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {isOpen && (
        <section
          className="soft-glass-elevated flex h-[30rem] w-[calc(100vw-2.5rem)] max-w-sm flex-col overflow-hidden rounded-3xl"
          aria-label={t.chatbot.title}
        >
          {/* Cabecera */}
          <div className="flex items-center justify-between border-b border-[var(--brand-border)] px-4 py-3">
            <div className="flex items-center gap-2.5">
              <StudioAvatar className="h-9 w-9 shrink-0" />
              <div>
                <h3 className="font-editorial text-sm font-semibold">{t.chatbot.title}</h3>
                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--brand-secondary)]">
                  <Sparkles className="h-3 w-3" />
                  {roleLabel}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setIsMuted((prev) => !prev)}
                className="rounded-xl p-1.5 text-[var(--brand-text-muted)] transition hover:bg-white/10 hover:text-[var(--brand-text)]"
                title={isMuted ? t.chatbot.unmute : t.chatbot.mute}
                aria-label={isMuted ? t.chatbot.unmute : t.chatbot.mute}
              >
                {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-xl p-1.5 text-[var(--brand-text-muted)] transition hover:bg-white/10 hover:text-[var(--brand-text)]"
                aria-label="Cerrar chat"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Mensajes */}
          <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs leading-relaxed">
            <div className="max-w-[88%] rounded-2xl rounded-tl-sm border border-[var(--brand-border)] bg-black/15 px-3.5 py-2.5">
              {welcomeMessage}
            </div>

            {messages.length === 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {quickSuggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => void sendMessage(suggestion)}
                    className="rounded-full border border-[var(--brand-border)] px-3 py-1 text-[11px] text-[var(--brand-text-muted)] transition hover:border-[var(--brand-accent)] hover:text-[var(--brand-text)]"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}

            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.sender === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[88%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 ${
                    msg.sender === "user"
                      ? "rounded-tr-sm bg-[var(--brand-accent)] text-white"
                      : "rounded-tl-sm border border-[var(--brand-border)] bg-black/15"
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))}

            {isSending && (
              <div className="max-w-[60%] animate-pulse rounded-2xl border border-[var(--brand-border)] bg-black/10 px-3.5 py-2 text-[var(--brand-text-muted)]">
                ...
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Formulario */}
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 border-t border-[var(--brand-border)] p-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t.chatbot.placeholder}
              className="flex-1 rounded-xl border border-[var(--brand-border)] bg-transparent px-3 py-2 text-xs outline-none transition focus:border-[var(--brand-accent)]"
            />
            <button
              type="submit"
              disabled={!input.trim() || isSending}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--brand-accent)] text-white transition hover:bg-[var(--brand-accent-hover)] disabled:opacity-50"
              aria-label={t.chatbot.send}
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </section>
      )}

      {/* Botón flotante */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="soft-glass-elevated group flex items-center gap-2.5 rounded-full p-2 pr-4 transition hover:scale-105 hover:border-[var(--brand-accent)]"
        aria-label={t.chatbot.title}
      >
        <StudioAvatar className="h-10 w-10" />
        <span className="hidden text-xs font-semibold sm:inline">
          {t.chatbot.title}
        </span>
      </button>
    </div>
  );
}
