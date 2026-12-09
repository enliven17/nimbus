/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: "#1b1714", soft: "#5f5650", faint: "#9a8f87" },
        glass: "rgba(255,252,249,0.62)",
        coral: { DEFAULT: "#f2774f", deep: "#e0603a" },
      },
      fontFamily: {
        sans: ['"Google Sans"', '"Google Sans Text"', "Roboto", "system-ui", "sans-serif"],
        mono: ['"Roboto Mono"', "ui-monospace", "monospace"],
      },
      boxShadow: {
        card: "0 1px 0 rgba(255,255,255,0.9) inset, 0 12px 32px -18px rgba(90,50,30,0.35)",
        float: "0 1px 0 rgba(255,255,255,0.9) inset, 0 18px 40px -16px rgba(90,50,30,0.4)",
      },
      borderRadius: { "4xl": "28px" },
    },
  },
  plugins: [],
};
