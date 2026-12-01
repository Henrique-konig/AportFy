// =========================================================
// AportFy — ui/look.js
// Aparência: cor do modo Pessoal e do Casal, papel de parede (pronto ou imagem
// própria) e o vidro dos cartões (opacidade, desfoque e quanto escurecer o fundo).
// Tudo fica no navegador; o script do <head> (app/layout.js) reaplica ao abrir.
// =========================================================

import { ACCENTS, accentVars, hexOfChoice, hexToRgb, inkFor } from "../palette.js";
import { WALL_CATEGORIES, WALLPAPERS, wallpaperById } from "../wallpapers.js";
import { refreshLiveWallpaper, setLiveWallpaper } from "../live-wall.js";
import { showToast } from "./core.js";

const KEY = "aportfy_look";
const IMG_KEY = "aportfy_wallpaper";
export const DEFAULT_LOOK = { accent: "neon", couple: "rosa", wallpaper: "none", alpha: 0.55, blur: 14, dim: 0.3 };
// Miniatura de "Brilho" e de "Sua imagem" (os outros usam o próprio css do catálogo).
const TILE_BG = { cor: "var(--w-cor)", custom: "var(--w-custom)" };
const wallName = (id) => (id === "none" ? "Sem fundo" : id === "custom" ? "Sua imagem" : wallpaperById(id)?.name || "");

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
    const saved = { ...DEFAULT_LOOK, ...JSON.parse(store.get(KEY) || "{}") };
    return { ...saved, wallpaper: wallpaperById(saved.wallpaper)?.id || saved.wallpaper }; // id antigo vira o atual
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
  "--wall": wallpaperById(look.wallpaper)?.css || "none",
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
  setLiveWallpaper(root.dataset.wallpaper || "none");
  if (colorsChanged) refreshLiveWallpaper();
  // Gráficos (Chart.js) leem a cor na hora de desenhar: o app redesenha ao ouvir isto.
  if (colorsChanged) window.dispatchEvent(new CustomEvent("aportfy:look"));
}

/* Sincronização com a conta: o app liga com onLookSync; aqui só guardamos quando mudou e avisamos. */
const SYNCED = ["accent", "couple", "wallpaper", "alpha", "blur", "dim"];
let syncHandler = null;
let syncTimer = null;
export const onLookSync = (handler) => (syncHandler = handler);

function save({ sync = true } = {}) {
  if (sync) look = { ...look, changedAt: Date.now() };
  store.set(KEY, JSON.stringify({ ...look, vars: lookVars(look) }));
  if (sync && syncHandler) {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => syncHandler(Object.fromEntries([...SYNCED, "changedAt"].map((k) => [k, look[k]]))), 800);
  }
}

/** Aparência que veio da conta (outro aparelho). Só vale se for mais nova que a deste aparelho. */
export function applyRemoteLook(remote) {
  // Conta ainda sem aparência salva: sobe a deste aparelho, se ela foi personalizada.
  if (!remote) {
    if (SYNCED.some((k) => look[k] !== DEFAULT_LOOK[k])) save();
    return;
  }
  if (!remote.changedAt || remote.changedAt <= (look.changedAt || 0)) return;
  const next = Object.fromEntries(SYNCED.filter((k) => remote[k] != null).map((k) => [k, remote[k]]));
  // A imagem própria fica em cada aparelho: sem ela aqui, mantém o fundo atual.
  if (next.wallpaper === "custom" && !store.get(IMG_KEY)) delete next.wallpaper;
  const colorsChanged = next.accent !== look.accent || next.couple !== look.couple;
  look = { ...look, ...next, changedAt: remote.changedAt };
  apply({ colorsChanged });
  save({ sync: false });
  render();
}

function update(changes, opts) {
  look = { ...look, ...changes };
  apply(opts);
  save();
  render();
}

/* ---------------- Imagem própria: reduz e comprime antes de guardar ---------------- */
/** Lê a imagem, reduz para no máximo `maxSide` px e comprime em JPEG até caber em `maxLen` caracteres. */
export async function imageToDataUrl(file, maxSide = 2200, maxLen = 2_800_000) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  // O navegador guarda uns 5 MB por site: baixa a qualidade até caber com folga.
  for (const q of [0.86, 0.75, 0.62, 0.5]) {
    const url = canvas.toDataURL("image/jpeg", q);
    if (url.length < maxLen) return url;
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

/* ---------------- Galeria (pop-up) ---------------- */
let wallCat = "all";
let lastFocus = null;

function renderGallery() {
  $("wall-modal-sub").textContent = `${WALLPAPERS.length} fundos. Clique para aplicar: o fundo muda na hora, atrás desta janela.`;
  $("wall-cats").innerHTML = [{ id: "all", name: "Todos" }, ...WALL_CATEGORIES]
    .map((c) => `<button type="button" class="wall-cat" data-wall-cat="${c.id}" aria-pressed="${c.id === wallCat}">${c.name}</button>`)
    .join("");
  const hasImg = !!store.get(IMG_KEY);
  const tile = (x, i) =>
    `<button type="button" class="wall-tile" data-look-wall="${x.id}" data-i="${i}" style="animation-delay:${Math.min(i, 24) * 18}ms">${x.cat === "animado" ? `<em class="wall-fx">Animado</em>` : ""}<span>${x.name}</span></button>`;
  const special = `<button type="button" class="wall-tile is-upload" data-look-wall="custom"><i class="ph-bold ${hasImg ? "ph-pencil-simple" : "ph-upload-simple"}"></i><span>${hasImg ? "Trocar sua imagem" : "Enviar imagem"}</span></button>
    <button type="button" class="wall-tile is-none" data-look-wall="none"><i class="ph-bold ph-prohibit"></i><span>Sem fundo</span></button>`;
  const cats = wallCat === "all" ? WALL_CATEGORIES : WALL_CATEGORIES.filter((c) => c.id === wallCat);
  let i = 0;
  $("wall-grid").innerHTML =
    (wallCat === "all" ? special : "") +
    cats.map((c) => `<p class="wall-group">${c.name}</p>` + WALLPAPERS.filter((x) => x.cat === c.id).map((x) => tile(x, i++)).join("")).join("");
  // O fundo vai pelo style (e não no HTML) porque alguns têm aspas dentro (textura de ruído em SVG).
  $("wall-grid").querySelectorAll(".wall-tile:not(.is-none):not(.is-upload)").forEach((el) => {
    const id = el.dataset.lookWall;
    el.style.background = TILE_BG[id] || wallpaperById(id)?.css || "";
  });
  markTiles();
}

function markTiles() {
  $("wall-grid").querySelectorAll("[data-look-wall]").forEach((el) => el.setAttribute("aria-pressed", String(el.dataset.lookWall === look.wallpaper)));
}

function openGallery() {
  lastFocus = document.activeElement;
  $("wall-modal").classList.remove("hidden");
  renderGallery();
  $("wall-grid").querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "center" });
  $("wall-modal").querySelector("[data-wall-close].ml-auto, .wall-sheet [data-wall-close]")?.focus();
}

function closeGallery() {
  $("wall-modal").classList.add("hidden");
  lastFocus?.focus?.();
}

function render() {
  if (!$("look-wall-preview")) return;
  swatches("look-accent", "look-accent-name", "accent");
  swatches("look-couple", "look-couple-name", "couple");
  const preview = $("look-wall-preview");
  preview.style.background = look.wallpaper === "none" ? "" : TILE_BG[look.wallpaper] || wallpaperById(look.wallpaper)?.css || "";
  preview.classList.toggle("is-none", look.wallpaper === "none");
  $("look-wall-name").textContent = wallName(look.wallpaper);
  $("look-glass").classList.toggle("hidden", look.wallpaper === "none");
  if (!$("wall-modal").classList.contains("hidden")) markTiles();
  [["alpha", (v) => `${Math.round(v * 100)}%`], ["blur", (v) => `${v}px`], ["dim", (v) => `${Math.round(v * 100)}%`]].forEach(([k, fmt]) => {
    $(`look-${k}`).value = look[k];
    $(`look-${k}-out`).textContent = fmt(look[k]);
  });
}

export function bindLook() {
  apply();
  render();
  const section = $("look-wall-preview")?.closest("section");
  if (!section) return;
  const modal = $("wall-modal");
  const pick = (e) => {
    if (e.target.closest("[data-wall-open]")) return openGallery();
    if (e.target.closest("[data-wall-close]")) return closeGallery();
    const cat = e.target.closest("[data-wall-cat]")?.dataset.wallCat;
    if (cat) return (wallCat = cat), renderGallery(), $("wall-grid").scrollTo({ top: 0 });
    const t = e.target.closest("[data-look-accent],[data-look-couple],[data-look-wall]");
    if (!t) return;
    if (t.dataset.lookAccent) update({ accent: t.dataset.lookAccent }, { colorsChanged: true });
    else if (t.dataset.lookCouple) update({ couple: t.dataset.lookCouple }, { colorsChanged: true });
    else if (t.dataset.lookWall === "custom") $("look-wall-file").click();
    else update({ wallpaper: t.dataset.lookWall });
  };
  section.addEventListener("click", pick);
  modal.addEventListener("click", pick);
  document.addEventListener("keydown", (e) => e.key === "Escape" && !modal.classList.contains("hidden") && closeGallery());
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
