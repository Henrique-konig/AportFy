// =========================================================
// AportFy — ui/motion.js
// Efeitos de movimento: luz e inclinação 3D nos KPIs seguindo o mouse, destaque
// que desliza no menu, "pulo" dos valores que mudam e gráficos mais elegantes.
// O visual fica em public/css/custom.css; nada aqui altera texto ou dados.
// =========================================================

const BUMP_TARGETS = ".kpi-card h3, #networth-total, #inv-kpi-total";
const MAX_TILT = 5; // graus

/** Destaque do menu lateral: um bloco que desliza até o item ativo. */
function bindNavIndicator() {
  const nav = document.querySelector("#sidebar nav");
  if (!nav) return;
  const pill = Object.assign(document.createElement("span"), { className: "nav-indicator", ariaHidden: "true" });
  nav.prepend(pill);
  document.body.classList.add("has-nav-indicator");
  const place = () => {
    const active = nav.querySelector(".nav-item.active-nav");
    pill.style.opacity = active ? "1" : "0";
    if (!active) return;
    pill.style.height = `${active.offsetHeight}px`;
    pill.style.transform = `translateY(${active.offsetTop}px)`;
  };
  new MutationObserver(place).observe(nav, { subtree: true, attributes: true, attributeFilter: ["class"] });
  new ResizeObserver(place).observe(nav);
  place();
}

export function bindMotion() {
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

  bindNavIndicator();

  // KPIs: luz na posição do mouse e inclinação 3D leve. Um cálculo por quadro, só no cartão sob o mouse.
  let pending = null;
  document.addEventListener(
    "pointermove",
    (e) => {
      const card = e.pointerType === "mouse" && e.target.closest?.(".kpi-card");
      if (!card) return;
      if (!pending) requestAnimationFrame(() => {
        const { card, x, y } = pending;
        pending = null;
        const r = card.getBoundingClientRect();
        const px = (x - r.left) / r.width;
        const py = (y - r.top) / r.height;
        card.style.setProperty("--mx", `${x - r.left}px`);
        card.style.setProperty("--my", `${y - r.top}px`);
        card.style.setProperty("--ry", `${((px - 0.5) * 2 * MAX_TILT).toFixed(2)}deg`);
        card.style.setProperty("--rx", `${((0.5 - py) * 2 * MAX_TILT).toFixed(2)}deg`);
      });
      pending = { card, x: e.clientX, y: e.clientY };
    },
    { passive: true }
  );
  document.addEventListener(
    "pointerout",
    (e) => {
      const card = e.target.closest?.(".kpi-card");
      if (card && !card.contains(e.relatedTarget)) {
        card.style.removeProperty("--rx");
        card.style.removeProperty("--ry");
      }
    },
    { passive: true }
  );

  // Valor novo: reinicia a animação de entrada (só a classe muda; o texto é o do app).
  const bump = new MutationObserver((mutations) => {
    new Set(mutations.map((m) => (m.target.nodeType === 1 ? m.target : m.target.parentElement).closest(BUMP_TARGETS))).forEach((el) => {
      if (!el) return;
      el.classList.remove("value-bump");
      requestAnimationFrame(() => el.classList.add("value-bump"));
    });
  });
  document.querySelectorAll(BUMP_TARGETS).forEach((el) => bump.observe(el, { childList: true, characterData: true, subtree: true }));

  // Gráficos: entrada suave, fonte do app e dicas (tooltip) de vidro escuro com borda acesa.
  const Chart = window.Chart;
  if (Chart) {
    Object.assign(Chart.defaults.animation, { duration: 650, easing: "easeOutQuart" });
    Chart.defaults.font.family = "Geist, Inter, system-ui, sans-serif";
    Object.assign(Chart.defaults.plugins.tooltip, {
      backgroundColor: "rgba(10, 10, 14, 0.94)",
      borderColor: "rgba(255, 255, 255, 0.12)",
      borderWidth: 1,
      padding: 10,
      cornerRadius: 10,
      titleColor: "#e4e4e7",
      bodyColor: "#a1a1aa",
      boxPadding: 4,
    });
  }
}
