/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        hb: {
          success: { DEFAULT: "#047857", subtle: "#ecfdf5", border: "#6ee7b7" },
          warning: { DEFAULT: "#b45309", subtle: "#fffbeb", border: "#fcd34d" },
          danger: { DEFAULT: "#be123c", subtle: "#fff1f2", border: "#fda4af" },
          info: { DEFAULT: "#0369a1", subtle: "#f0f9ff", border: "#7dd3fc" },
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "Segoe UI", "Roboto", "Helvetica Neue", "Arial", "sans-serif"],
      },
      boxShadow: {
        soft: "0 1px 3px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.04)",
        card: "0 4px 24px rgba(99, 102, 241, 0.07), 0 1px 3px rgba(15, 23, 42, 0.04)",
        header: "0 1px 0 rgba(15, 23, 42, 0.06)",
        panel: "0 4px 32px rgba(99, 102, 241, 0.08), 0 1px 2px rgba(15, 23, 42, 0.04)",
      },
      borderRadius: {
        "4xl": "2rem",
      },
    },
  },
  plugins: [],
}

