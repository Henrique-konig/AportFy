// =========================================================
// AportFy — layout do Next.js (o antigo <head> do index.html).
// O app em si continua em public/js (módulos ES) e o HTML das telas em app/shell.html.
// =========================================================
import { appModules } from "./modules.js";

const FIREBASE = "https://www.gstatic.com/firebasejs/10.13.0/";

export const metadata = {
  title: "AportFy — Controle Financeiro Inteligente",
  description: "AportFy - Plataforma de controle financeiro pessoal e de casal",
  manifest: "/manifest.webmanifest",
  icons: { icon: { url: "/assets/images/favicon.svg", type: "image/svg+xml" }, apple: "/assets/images/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "AportFy", statusBarStyle: "black-translucent" },
  other: { "mobile-web-app-capable": "yes" },
};

export const viewport = { width: "device-width", initialScale: 1, themeColor: "#000000" };

// Tema e privacidade salvos, aplicados antes de a página aparecer (para não piscar).
const THEME_SCRIPT = `try {
  var p = localStorage.getItem("aportfy_theme") || "dark";
  if (p === "light" || (p === "system" && matchMedia("(prefers-color-scheme: light)").matches)) {
    document.documentElement.classList.add("theme-light");
    document.documentElement.classList.remove("dark");
  }
} catch (e) {}
try {
  if (localStorage.getItem("aportfy_privacy") === "1") document.documentElement.classList.add("privacy-on");
} catch (e) {}
try {
  var look = JSON.parse(localStorage.getItem("aportfy_look") || "null"), root = document.documentElement;
  if (look) {
    for (var k in look.vars || {}) root.style.setProperty(k, look.vars[k]);
    var img = look.wallpaper === "custom" && localStorage.getItem("aportfy_wallpaper");
    if (img) root.style.setProperty("--wallpaper-img", 'url("' + img + '")');
    if (look.wallpaper && look.wallpaper !== "none" && (look.wallpaper !== "custom" || img)) root.dataset.wallpaper = look.wallpaper;
  }
} catch (e) {}`;

export default function RootLayout({ children }) {
  return (
    <html lang="pt-BR" className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />

        {/* Conexões antecipadas (DNS + TLS já prontos quando o arquivo for pedido) */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="preconnect" href="https://unpkg.com" crossOrigin="" />
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="" />
        <link rel="preconnect" href="https://www.gstatic.com" crossOrigin="" />

        <link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700;800&family=Geist+Mono:wght@500;600&display=swap" rel="stylesheet" />

        {/* Phosphor Icons (só os pesos usados: bold, fill e thin) */}
        <link rel="stylesheet" href="https://unpkg.com/@phosphor-icons/web@2.1.1/src/bold/style.css" />
        <link rel="stylesheet" href="https://unpkg.com/@phosphor-icons/web@2.1.1/src/fill/style.css" />
        <link rel="stylesheet" href="https://unpkg.com/@phosphor-icons/web@2.1.1/src/thin/style.css" />

        <script defer src="https://cdn.jsdelivr.net/npm/chart.js@4.4.4/dist/chart.umd.min.js" />

        {/* Módulos do app: o navegador baixa todos em paralelo já no começo. */}
        {appModules().map((href) => (
          <link key={href} rel="modulepreload" href={href} />
        ))}
        {["firebase-app.js", "firebase-auth.js", "firebase-firestore.js"].map((f) => (
          <link key={f} rel="modulepreload" href={FIREBASE + f} crossOrigin="" />
        ))}

        {/* Custom CSS e, depois dele (mesma cascata de antes), o Tailwind pré-compilado (npm run build:css). */}
        <link rel="stylesheet" href="/css/custom.css" />
        <link rel="stylesheet" href="/css/tailwind.css" />
      </head>
      <body className="bg-slate-950 text-slate-100 font-sans antialiased overflow-x-hidden" suppressHydrationWarning>
        {/* Papel de parede escolhido em Configurações > Aparência (fica atrás de tudo). */}
        <div id="app-wallpaper" aria-hidden="true">
          <span className="fx fx1" />
          <span className="fx fx2" />
          <span className="fx fx3" />
        </div>
        {children}
      </body>
    </html>
  );
}
