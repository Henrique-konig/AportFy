// Configuração do Tailwind usada para gerar o public/css/tailwind.css (npm run build:css).
// É a mesma que antes ficava no index.html, quando o Tailwind rodava no navegador pelo CDN.
// O Tailwind lê as classes usadas no app/ (HTML das telas e layout) e em public/js/ e
// gera só o CSS que o app usa (bem menor, e sem compilar nada na hora de abrir).

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./app/**/*.{js,html}", "./public/js/**/*.js"],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        sans: ["Geist", "Inter", "system-ui", "sans-serif"],
        mono: ["Geist Mono", "ui-monospace", "monospace"],
      },
      colors: {
        // Paleta preta com detalhes vibrantes. "blue" é a cor do modo Pessoal e "purple"/"couple" a do Casal:
        // as duas vêm de variáveis CSS (--accent-*, --couple-*) que o usuário troca em Configurações > Aparência.
        slate: { 50: "#fafafa", 100: "#f4f4f5", 200: "#e4e4e7", 300: "#d4d4d8", 400: "#a1a1aa", 500: "#71717a", 600: "#52525b", 700: "#3a3a42", 800: "#1f1f26", 900: "#0e0e12", 950: "#000000" },
        blue: { 50: "rgb(var(--accent-50) / <alpha-value>)", 100: "rgb(var(--accent-100) / <alpha-value>)", 200: "rgb(var(--accent-200) / <alpha-value>)", 300: "rgb(var(--accent-300) / <alpha-value>)", 400: "rgb(var(--accent-400) / <alpha-value>)", 500: "rgb(var(--accent-500) / <alpha-value>)", 600: "rgb(var(--accent-600) / <alpha-value>)", 700: "rgb(var(--accent-700) / <alpha-value>)", 800: "rgb(var(--accent-800) / <alpha-value>)", 900: "rgb(var(--accent-900) / <alpha-value>)", 950: "rgb(var(--accent-950) / <alpha-value>)" },
        purple: { 300: "rgb(var(--couple-300) / <alpha-value>)", 400: "rgb(var(--couple-400) / <alpha-value>)", 500: "rgb(var(--couple-500) / <alpha-value>)", 600: "rgb(var(--couple-600) / <alpha-value>)", 700: "rgb(var(--couple-700) / <alpha-value>)" },
        couple: { 50: "rgb(var(--couple-50) / <alpha-value>)", 500: "rgb(var(--couple-500) / <alpha-value>)", 600: "rgb(var(--couple-600) / <alpha-value>)", 700: "rgb(var(--couple-700) / <alpha-value>)" },
      },
      animation: {
        "fade-in": "fadeIn 0.6s ease-out forwards",
        "slide-up": "slideUp 0.6s ease-out forwards",
        "scale-in": "scaleIn 0.3s ease-out forwards",
      },
    },
  },
};
