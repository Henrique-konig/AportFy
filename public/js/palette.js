// =========================================================
// AportFy — palette.js
// Cores do tema: gera a escala 50–950 (como as do Tailwind) a partir de uma cor e
// escolhe a "tinta" (texto preto ou branco) que lê bem em cima dela. Sem DOM.
// =========================================================

export const LEVELS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
// Quanto clarear (positivo, em direção ao branco) ou escurecer (negativo, ao preto) cada nível.
const MIX = { 50: 0.9, 100: 0.8, 200: 0.62, 300: 0.42, 400: 0.2, 500: 0, 600: -0.14, 700: -0.3, 800: -0.48, 900: -0.62, 950: -0.78 };

export const hexToRgb = (hex) => {
  const h = String(hex).replace("#", "").trim();
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h;
  if (!/^[0-9a-f]{6}$/i.test(full)) return null;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
};
export const rgbToHex = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

/** Luminância relativa (WCAG), 0 = preto, 1 = branco. */
export const luminance = ([r, g, b]) => {
  const ch = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
};

/** Texto sobre a cor: quase preto nas cores claras (neon, âmbar, lima), branco nas médias e escuras (azul, rosa). */
export const inkFor = (rgb) => (luminance(rgb) > 0.4 ? "3 12 8" : "255 255 255");

/**
 * Escala completa como variáveis CSS: { "--accent-50": "236 255 245", ..., "--accent-ink": "3 12 8" }.
 * `fixed` permite manter uma escala feita à mão (a do verde neon padrão).
 */
export function paletteVars(name, hex, fixed = null) {
  const base = hexToRgb(hex);
  if (!base) return {};
  const out = {};
  LEVELS.forEach((l) => {
    const t = MIX[l];
    const rgb = fixed?.[l] || base.map((c) => (t >= 0 ? c + (255 - c) * t : c * (1 + t)));
    out[`--${name}-${l}`] = rgb.map(Math.round).join(" ");
  });
  out[`--${name}-ink`] = inkFor(base);
  return out;
}

/* ---------------- Cores prontas ---------------- */
export const NEON = { 50: [236, 255, 245], 100: [209, 255, 230], 200: [163, 255, 207], 300: [105, 255, 176], 400: [45, 255, 143], 500: [25, 245, 138], 600: [0, 214, 111], 700: [0, 168, 85], 800: [0, 118, 60], 900: [0, 83, 43], 950: [0, 49, 25] };
export const PINK = { 50: [253, 242, 248], 300: [249, 168, 212], 400: [244, 114, 182], 500: [236, 72, 153], 600: [219, 39, 119], 700: [190, 24, 93] };

export const ACCENTS = [
  { id: "neon", name: "Verde neon", hex: "#19f58a", fixed: NEON },
  { id: "menta", name: "Menta", hex: "#2dd4bf" },
  { id: "ciano", name: "Ciano", hex: "#22d3ee" },
  { id: "azul", name: "Azul", hex: "#3b82f6" },
  { id: "indigo", name: "Índigo", hex: "#6366f1" },
  { id: "violeta", name: "Violeta", hex: "#a855f7" },
  { id: "rosa", name: "Rosa", hex: "#ec4899", fixed: PINK },
  { id: "coral", name: "Coral", hex: "#fb7185" },
  { id: "vermelho", name: "Vermelho", hex: "#ef4444" },
  { id: "laranja", name: "Laranja", hex: "#f97316" },
  { id: "ambar", name: "Âmbar", hex: "#f59e0b" },
  { id: "lima", name: "Lima", hex: "#a3e635" },
];

/** Cor escolhida (id de uma pronta ou "#rrggbb" personalizado) → variáveis. */
export function accentVars(name, choice) {
  const preset = ACCENTS.find((a) => a.id === choice);
  if (preset) return paletteVars(name, preset.hex, preset.fixed);
  return hexToRgb(choice) ? paletteVars(name, choice) : {};
}

export const hexOfChoice = (choice) => ACCENTS.find((a) => a.id === choice)?.hex || (hexToRgb(choice) ? choice : null);
