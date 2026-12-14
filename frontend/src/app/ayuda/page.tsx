"use client";

import { useState, type FormEvent } from "react";
import { ChevronDown, HelpCircle, MessageCircle, Send } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

const STUDIO_WHATSAPP =
  process.env.NEXT_PUBLIC_STUDIO_WHATSAPP?.replace(/\D/g, "") || "584120000000";

export default function AyudaPage() {
  const { language } = useLanguage();
  const isEn = language === "en";

  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [nombre, setNombre] = useState("");
  const [asunto, setAsunto] = useState("");
  const [mensaje, setMensaje] = useState("");

  const steps = isEn
    ? [
        {
          title: "1. Choose package & extras",
          desc: "Select a photography package, toggle home service if needed, and submit your request from the cart.",
        },
        {
          title: "2. Coordinate schedule",
          desc: "Send your automated summary via WhatsApp to lock in the exact day and location with our studio.",
        },
        {
          title: "3. Select watermarked proofs",
          desc: "Review your private online gallery and pick your favorite shots. Extra photos calculate automatically.",
        },
        {
          title: "4. Editing & mobile download",
          desc: "Once editing finishes and your balance is $0 USD, download clean finals to your phone gallery or PC (.zip).",
        },
      ]
    : [
        {
          title: "1. Elige tu paquete y extras",
          desc: "Selecciona tu paquete, activa la opción A domicilio si lo deseas y solicita la sesión desde el carrito.",
        },
        {
          title: "2. Coordina día y hora",
          desc: "Envía el resumen prellenado por WhatsApp para confirmar horario definitivo con jhophoto_grapy.",
        },
        {
          title: "3. Selecciona tus pruebas",
          desc: "Revisa tu galería privada con marca de agua y marca tus favoritas. Las fotos adicionales se calculan en vivo.",
        },
        {
          title: "4. Edición y descarga segura",
          desc: "Al completarse la edición y quedar tu saldo en $0 USD, guarda tus fotos limpias en el teléfono o en .zip para PC.",
        },
      ];

  const faqs = isEn
    ? [
        {
          q: "How is the home service surcharge calculated?",
          a: "Each package defines a travel percentage (porcentaje_domicilio) applied over the base package price in USD and converted at the daily rate.",
        },
        {
          q: "Can I select more photos than included in my package?",
          a: "Yes! During online proof selection you will see the real-time extra photo cost in USD and Bs. before confirming.",
        },
        {
          q: "Why are final downloads locked if I have a pending balance?",
          a: "Final unwatermarked high-resolution files unlock automatically once verified payments bring your pending balance to $0.00 USD.",
        },
      ]
    : [
        {
          q: "¿Cómo se calcula el recargo por sesión a domicilio?",
          a: "Cada paquete tiene un porcentaje de recargo configurado que se suma automáticamente sobre el precio base en USD y se convierte a Bs. con la tasa vigente.",
        },
        {
          q: "¿Puedo elegir más fotos de las incluidas en mi paquete?",
          a: "Sí. En la galería de selección verás en tiempo real el costo adicional en USD y Bs. según el precio por foto extra del paquete antes de confirmar.",
        },
        {
          q: "¿Por qué la descarga final se habilita al tener saldo $0?",
          a: "Los archivos editados sin marca de agua se desbloquean de inmediato una vez verificados tus pagos hasta dejar el saldo pendiente en $0.00 USD.",
        },
      ];

  const handleWhatsAppContact = (event: FormEvent) => {
    event.preventDefault();
    const body = isEn
      ? `Hello jhophoto_grapy! My name is ${nombre}. Topic: ${asunto}. Message: ${mensaje}`
      : `¡Hola jhophoto_grapy! Soy ${nombre}. Asunto: ${asunto}. Consulta: ${mensaje}`;
    window.open(
      `https://wa.me/${STUDIO_WHATSAPP}?text=${encodeURIComponent(body)}`,
      "_blank",
      "noopener,noreferrer",
    );
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-10">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[var(--brand-accent)]">
          <HelpCircle className="h-3.5 w-3.5" />
          {isEn ? "Client Guide" : "Guía del Cliente"}
        </span>
        <h1 className="font-editorial mt-1 text-3xl font-semibold sm:text-5xl">
          {isEn ? "Help & FAQ" : "Ayuda y Preguntas Frecuentes"}
        </h1>
      </div>

      {/* Paso a paso */}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step) => (
          <div key={step.title} className="soft-glass rounded-3xl p-5">
            <h2 className="font-editorial text-lg font-semibold text-[var(--brand-secondary)]">
              {step.title}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[var(--brand-text-muted)]">
              {step.desc}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-12 grid gap-8 lg:grid-cols-12">
        {/* FAQ */}
        <div className="space-y-3 lg:col-span-7">
          <h2 className="font-editorial mb-4 text-2xl font-semibold">
            {isEn ? "Frequently Asked Questions" : "Preguntas Frecuentes"}
          </h2>
          {faqs.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="soft-glass overflow-hidden rounded-2xl">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-4 p-4 text-left text-sm font-semibold"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 transition-transform ${
                      isOpen ? "rotate-180 text-[var(--brand-accent)]" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="border-t border-[var(--brand-border)] px-4 py-3 text-xs leading-relaxed text-[var(--brand-text-muted)]">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {/* Formulario contacto directo WhatsApp */}
        <div className="lg:col-span-5">
          <form
            onSubmit={handleWhatsAppContact}
            className="soft-glass space-y-4 rounded-3xl p-6"
          >
            <div className="flex items-center gap-2 text-[var(--brand-secondary)]">
              <MessageCircle className="h-5 w-5" />
              <h2 className="font-editorial text-xl font-semibold text-[var(--brand-text)]">
                {isEn ? "Direct Studio Contact" : "Contacto Directo"}
              </h2>
            </div>
            <p className="text-xs text-[var(--brand-text-muted)]">
              {isEn
                ? "Send your message directly to our studio WhatsApp."
                : "Envía tu consulta directamente al WhatsApp oficial de jhophoto_grapy."}
            </p>

            <input
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder={isEn ? "Your name" : "Tu nombre"}
              className="w-full rounded-2xl border border-[var(--brand-border)] bg-transparent px-4 py-2.5 text-sm outline-none focus:border-[var(--brand-accent)]"
            />
            <input
              type="text"
              required
              value={asunto}
              onChange={(e) => setAsunto(e.target.value)}
              placeholder={isEn ? "Subject (e.g. Custom quote)" : "Asunto (ej. Cotización especial)"}
              className="w-full rounded-2xl border border-[var(--brand-border)] bg-transparent px-4 py-2.5 text-sm outline-none focus:border-[var(--brand-accent)]"
            />
            <textarea
              required
              rows={3}
              value={mensaje}
              onChange={(e) => setMensaje(e.target.value)}
              placeholder={isEn ? "Write your message..." : "Escribe tu consulta..."}
              className="w-full rounded-2xl border border-[var(--brand-border)] bg-transparent px-4 py-2.5 text-sm outline-none focus:border-[var(--brand-accent)]"
            />

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3 text-xs font-semibold text-white transition hover:bg-emerald-500"
            >
              <Send className="h-4 w-4" />
              <span>{isEn ? "Send via WhatsApp" : "Enviar por WhatsApp"}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
