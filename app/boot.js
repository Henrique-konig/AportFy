"use client";
// Liga o app (public/js/app.js) depois que o React assume a página e o Chart.js (defer) já carregou.
// Assim o React nunca encontra o DOM já mexido pelo app, e o app acha tudo pronto.
import { useEffect } from "react";

export default function Boot() {
  useEffect(() => {
    if (window.__aportfyBooted) return;
    window.__aportfyBooted = true;
    const start = () => {
      const s = document.createElement("script");
      s.type = "module";
      s.src = "/js/app.js";
      document.body.appendChild(s);
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
    else start();
  }, []);
  return null;
}
