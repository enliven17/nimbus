/** @type {import('tailwindcss').Config} */
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: v("ink"), soft: v("ink-soft"), faint: v("ink-faint") },
        paper: v("paper"),
        surface: v("surface"),
        accent: { DEFAULT: v("accent"), deep: v("accent-deep"), 2: v("accent-2") },
      },
      fontFamily: {
        sans: ['"Google Sans"', '"Google Sans Text"', "Roboto", "system-ui", "sans-serif"],
        mono: ['"Roboto Mono"', "ui-monospace", "monospace"],
      },
      boxShadow: {
        card: "0 1px 0 rgb(255 255 255 / var(--hl, 0.9)) inset, 0 12px 32px -18px rgb(var(--shadow) / 0.35)",
        float: "0 1px 0 rgb(255 255 255 / var(--hl, 0.9)) inset, 0 18px 40px -16px rgb(var(--shadow) / 0.4)",
      },
      borderRadius: { "4xl": "28px" },
    },
  },
  plugins: [],
};
