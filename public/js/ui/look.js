// =========================================================
// AportFy — ui/look.js
// Aparência: cor do modo Pessoal e do Casal, papel de parede (pronto ou imagem
// própria) e o vidro dos cartões (opacidade, desfoque e quanto escurecer o fundo).
// Tudo fica no navegador; o script do <head> (app/layout.js) reaplica ao abrir.
// =========================================================

import { ACCENTS, accentVars, hexOfChoice, hexToRgb, inkFor } from "../palette.js";
import { showToast } from "./core.js";

const KEY = "aportfy_look";
const IMG_KEY = "aportfy_wallpaper";
export const DEFAULT_LOOK = { accent: "neon", couple: "rosa", wallpaper: "none", alpha: 0.55, blur: 14, dim: 0.3 };
const WALLS = [
  { id: "none", name: "Nenhum" },
  { id: "aurora", name: "Aurora" },
  { id: "galaxia", name: "Galáxia" },
  { id: "sunset", name: "Pôr do sol" },
  { id: "oceano", name: "Oceano" },
  { id: "floresta", name: "Floresta" },
  { id: "grafite", name: "Grafite" },
  { id: "cor", name: "Sua cor" },
  { id: "custom", name: "Sua imagem" },
];

const $ = (id) => document.getElementById(id);
const store = {
  get: (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem(k, v);
      return true;
    } catch {
      return false;
    }
  },
};

export function loadLook() {
  try {
    return { ...DEFAULT_LOOK, ...JSON.parse(store.get(KEY) || "{}") };
  } catch {
    return { ...DEFAULT_LOOK };
  }
}

/** Variáveis CSS do visual (o <head> só copia isto, sem calcular nada). */
export const lookVars = (look) => ({
  ...accentVars("accent", look.accent),
  ...accentVars("couple", look.couple),
  "--glass-alpha": String(look.alpha),
  "--glass-blur": `${look.blur}px`,
  "--wall-dim": String(look.dim),
});

let look = loadLook();

function apply({ colorsChanged = false } = {}) {
  const root = document.documentElement;
  Object.entries(lookVars(look)).forEach(([k, v]) => root.style.setProperty(k, v));
  const img = look.wallpaper === "custom" ? store.get(IMG_KEY) : null;
  if (img) root.style.setProperty("--wallpaper-img", `url("${img}")`);
  else root.style.removeProperty("--wallpaper-img");
  if (look.wallpaper === "none" || (look.wallpaper === "custom" && !img)) delete root.dataset.wallpaper;
  else root.dataset.wallpaper = look.wallpaper;
  // Gráficos (Chart.js) leem a cor na hora de desenhar: o app redesenha ao ouvir isto.
  if (colorsChanged) window.dispatchEvent(new CustomEvent("aportfy:look"));
}

function save() {
  store.set(KEY, JSON.stringify({ ...look, vars: lookVars(look) }));
}

function update(changes, opts) {
  look = { ...look, ...changes };
  apply(opts);
  save();
  render();
}

/* ---------------- Imagem própria: reduz e comprime antes de guardar ---------------- */
async function imageToDataUrl(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2200 / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  // O navegador guarda uns 5 MB por site: baixa a qualidade até caber com folga.
  for (const q of [0.86, 0.75, 0.62, 0.5]) {
    const url = canvas.toDataURL("image/jpeg", q);
    if (url.length < 2_800_000) return url;
  }
  return canvas.toDataURL("image/jpeg", 0.4);
}

async function onWallpaperFile(file) {
  if (!file?.type.startsWith("image/")) return showToast("Escolha um arquivo de imagem (JPG, PNG, WebP…).", "error");
  try {
    const url = await imageToDataUrl(file);
    if (!store.set(IMG_KEY, url)) return showToast("Não deu para guardar a imagem neste navegador (espaço cheio).", "error");
    update({ wallpaper: "custom" });
    showToast("Papel de parede aplicado.", "success");
  } catch (err) {
    console.error(err);
    showToast("Não consegui abrir essa imagem.", "error");
  }
}

/* ---------------- Tela ---------------- */
function swatches(containerId, nameId, key) {
  const box = $(containerId);
  if (!box) return;
  const choice = look[key];
  const custom = !ACCENTS.some((a) => a.id === choice);
  const ink = (hex) => `rgb(${inkFor(hexToRgb(hex))})`;
  box.innerHTML =
    ACCENTS.map(
      (a) => `<button type="button" class="look-swatch" style="--sw:${a.hex};--ink:${ink(a.hex)}" data-look-${key}="${a.id}" aria-pressed="${a.id === choice}" title="${a.name}" aria-label="${a.name}"></button>`
    ).join("") +
    `<label class="look-swatch is-custom" style="--sw:${custom ? choice : "#ffffff"};--ink:${custom ? ink(choice) : "#000"}" title="Escolher outra cor" aria-pressed="${custom}">
      <input type="color" data-look-custom="${key}" value="${hexOfChoice(choice) || "#19f58a"}" aria-label="Escolher outra cor" />
    </label>`;
  $(nameId).textContent = custom ? choice.toUpperCase() : ACCENTS.find((a) => a.id === choice)?.name || "";
}

function render() {
  if (!$("look-walls")) return;
  swatches("look-accent", "look-accent-name", "accent");
  swatches("look-couple", "look-couple-name", "couple");
  const hasImg = !!store.get(IMG_KEY);
  $("look-walls").innerHTML = WALLS.map((w) => {
    const bg = w.id === "none" ? "" : w.id === "custom" ? (hasImg ? "var(--w-custom)" : "linear-gradient(135deg,#18181b,#27272a)") : `var(--w-${w.id})`;
    const icon = w.id === "custom" ? `<i class="ph-bold ${hasImg ? "ph-pencil-simple" : "ph-image"} look-wall-icon"></i>` : w.id === "none" ? `<i class="ph-bold ph-prohibit look-wall-icon"></i>` : "";
    return `<button type="button" class="look-wall${w.id === "none" ? " is-none" : ""}" style="--wp:${bg}" data-look-wall="${w.id}" aria-pressed="${look.wallpaper === w.id}">${icon}<span>${w.name}</span></button>`;
  }).join("");
  $("look-glass").classList.toggle("hidden", look.wallpaper === "none");
  [["alpha", (v) => `${Math.round(v * 100)}%`], ["blur", (v) => `${v}px`], ["dim", (v) => `${Math.round(v * 100)}%`]].forEach(([k, fmt]) => {
    $(`look-${k}`).value = look[k];
    $(`look-${k}-out`).textContent = fmt(look[k]);
  });
}

export function bindLook() {
  apply();
  render();
  const section = $("look-walls")?.closest("section");
  if (!section) return;
  section.addEventListener("click", (e) => {
    const t = e.target.closest("[data-look-accent],[data-look-couple],[data-look-wall]");
    if (!t) return;
    if (t.dataset.lookAccent) update({ accent: t.dataset.lookAccent }, { colorsChanged: true });
    else if (t.dataset.lookCouple) update({ couple: t.dataset.lookCouple }, { colorsChanged: true });
    else if (t.dataset.lookWall === "custom") $("look-wall-file").click();
    else update({ wallpaper: t.dataset.lookWall });
  });
  // Cor personalizada: aplica enquanto arrasta, salva ao soltar.
  section.addEventListener("input", (e) => {
    const key = e.target.dataset.lookCustom;
    if (key) {
      look = { ...look, [key]: e.target.value };
      apply();
    }
    const range = e.target.id?.match(/^look-(alpha|blur|dim)$/)?.[1];
    if (range) {
      look = { ...look, [range]: Number(e.target.value) };
      apply();
      $(`look-${range}-out`).textContent = range === "blur" ? `${look.blur}px` : `${Math.round(look[range] * 100)}%`;
    }
  });
  section.addEventListener("change", (e) => {
    if (e.target.dataset.lookCustom) update({}, { colorsChanged: true });
    else if (/^look-(alpha|blur|dim)$/.test(e.target.id)) save();
  });
  $("look-wall-file").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) onWallpaperFile(file);
  });
  $("look-reset").addEventListener("click", () => {
    try {
      localStorage.removeItem(IMG_KEY);
    } catch {}
    update({ ...DEFAULT_LOOK }, { colorsChanged: true });
  });
}
