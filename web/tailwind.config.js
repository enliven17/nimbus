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
        card: "none",
        float: "none",
      },
      borderRadius: { "4xl": "28px" },
      screens: { tab: "600px" },
    },
  },
  plugins: [],
};
