import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          bg: "var(--brand-bg)",
          surface: "var(--brand-surface-solid)",
          border: "var(--brand-border)",
          text: "var(--brand-text)",
          muted: "var(--brand-text-muted)",
          accent: "var(--brand-accent)",
          "accent-hover": "var(--brand-accent-hover)",
          secondary: "var(--brand-secondary)",
        },
      },
      fontFamily: {
        serif: ["var(--font-playfair)", "Georgia", "serif"],
        sans: ["var(--font-jakarta)", "system-ui", "sans-serif"],
      },
      borderRadius: {
        "4xl": "2rem",
      },
    },
  },
  plugins: [],
};

export default config;
