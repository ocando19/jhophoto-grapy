import type { Metadata } from "next";
import { Playfair_Display, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { Providers } from "@/context/Providers";
import { Navbar } from "@/components/Navbar";
import { CookieBanner } from "@/components/CookieBanner";
import { ChatbotWidget } from "@/components/ChatbotWidget";

const playfairDisplay = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "jhophoto_grapy | Estudio Fotográfico Editorial",
  description:
    "Estudio fotográfico editorial: sesiones privadas, galería de selección en línea y entrega digital curada.",
};

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem('jhophoto_theme');
    var theme = saved === 'light' ? 'light' : 'dark';
    document.documentElement.classList.remove('dark', 'light');
    document.documentElement.classList.add(theme);
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      suppressHydrationWarning
      className={`${playfairDisplay.variable} ${plusJakartaSans.variable} dark h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full flex flex-col font-sans">
        <Providers>
          <Navbar />
          <main className="flex-1">{children}</main>
          <CookieBanner />
          <ChatbotWidget />
        </Providers>
      </body>
    </html>
  );
}
