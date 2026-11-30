// =========================================================
// AportFy — ui/wrapped.js
// Retrospectiva do mês em "stories": cartões em tela cheia que avançam sozinhos.
// Toque/clique na direita avança, na esquerda volta, segurar pausa, Esc fecha.
// =========================================================

import { shiftMonth } from "../calc.js";
import { monthWrapped, scoreLabel } from "../insights.js";
import { escapeHtml, formatCurrency, state } from "./core.js";
import { formatMonthLabel } from "./dividends.js";
import { localToday } from "./insights.js";

const $ = (id) => document.getElementById(id);
const SLIDE_MS = 5500;
const pct = (v) => `${Math.round(Math.abs(v) * 100)}%`;
let slides = [], index = 0, timer = null, lastFocus = null;

function buildSlides(w) {
  const name = formatMonthLabel(w.month).split(" de ")[0];
  const s = [
    { tone: "a", html: `<p class="wr-kicker">Retrospectiva</p><h2 class="wr-huge">${name}</h2><p class="wr-sub">${w.month.slice(0, 4)} em números. ${w.count} lançamentos.</p>` },
    {
      tone: "b",
      html: `<p class="wr-kicker">Neste mês você gastou</p><h2 class="wr-big">${formatCurrency(w.expense)}</h2>${
        w.vsPrev === null ? "" : `<p class="wr-sub">${pct(w.vsPrev)} ${w.vsPrev <= 0 ? "a menos" : "a mais"} que no mês anterior ${w.vsPrev <= 0 ? "👏" : ""}</p>`
      }`,
    },
  ];
  if (w.topCategories.length)
    s.push({
      tone: "c",
      html: `<p class="wr-kicker">Para onde foi o dinheiro</p><h2 class="wr-big">${escapeHtml(w.topCategories[0].name)}</h2><p class="wr-sub">${pct(w.topCategories[0].pct)} dos seus gastos</p>
      <div class="wr-list">${w.topCategories
        .map((c, i) => `<div class="wr-row" style="animation-delay:${0.25 + i * 0.12}s"><span>${i + 1}. ${escapeHtml(c.name)}</span><b>${formatCurrency(c.total)}</b></div>`)
        .join("")}</div>`,
    });
  if (w.topExpense)
    s.push({
      tone: "d",
      html: `<p class="wr-kicker">O maior gasto</p><h2 class="wr-big">${formatCurrency(Number(w.topExpense.amount) || 0)}</h2><p class="wr-sub">${escapeHtml(w.topExpense.description)} · ${w.topExpense.date.split("-").reverse().slice(0, 2).join("/")}</p>${
        w.bigDay ? `<p class="wr-note">O dia mais caro foi ${w.bigDay.date.split("-").reverse().slice(0, 2).join("/")}, com ${formatCurrency(w.bigDay.total)}.</p>` : ""
      }`,
    });
  s.push({
    tone: w.net >= 0 ? "e" : "f",
    html: `<p class="wr-kicker">Resultado</p><h2 class="wr-big">${w.net >= 0 ? "Sobrou" : "Faltou"}<br>${formatCurrency(Math.abs(w.net))}</h2>
      <div class="wr-list"><div class="wr-row"><span>Entrou</span><b>${formatCurrency(w.income)}</b></div><div class="wr-row" style="animation-delay:.37s"><span>Saiu</span><b>${formatCurrency(w.expense)}</b></div></div>`,
  });
  if (w.score)
    s.push({
      tone: "g",
      html: `<p class="wr-kicker">Seu score do mês</p><h2 class="wr-huge">${w.score.score}</h2><p class="wr-sub">${scoreLabel(w.score.score)}</p><p class="wr-note">Veja os detalhes e as conquistas na aba Conquistas.</p>`,
    });
  return s;
}

function show(i) {
  if (i < 0) i = 0;
  if (i >= slides.length) return close();
  index = i;
  const slide = $("wrapped-slide");
  slide.className = `wrapped-slide wr-tone-${slides[i].tone}`;
  slide.innerHTML = `<div class="wr-content">${slides[i].html}</div>`;
  $("wrapped-bars").innerHTML = slides.map((_, k) => `<span class="${k < i ? "is-done" : k === i ? "is-active" : ""}"><i style="animation-duration:${SLIDE_MS}ms"></i></span>`).join("");
  clearTimeout(timer);
  timer = setTimeout(() => show(index + 1), SLIDE_MS);
}

function onKey(e) {
  if (e.key === "Escape") close();
  else if (e.key === "ArrowRight") show(index + 1);
  else if (e.key === "ArrowLeft") show(index - 1);
}

export function openWrapped(transactions) {
  const today = localToday().slice(0, 7);
  let month = state.reportsPeriodFilterValue === "all" ? today : state.reportsPeriodFilterValue;
  if (!transactions.some((t) => String(t.date).startsWith(month))) month = shiftMonth(today, -1);
  slides = buildSlides(monthWrapped(transactions, month));
  lastFocus = document.activeElement;
  $("wrapped").classList.remove("hidden");
  document.addEventListener("keydown", onKey);
  $("wrapped-close").focus();
  show(0);
}

function close() {
  clearTimeout(timer);
  $("wrapped").classList.add("hidden");
  document.removeEventListener("keydown", onKey);
  lastFocus?.focus?.();
}

export function bindWrapped() {
  $("reports-wrapped")?.addEventListener("click", () => openWrapped(state.lastTransactions));
  $("wrapped-close")?.addEventListener("click", close);
  $("wrapped-next")?.addEventListener("click", () => show(index + 1));
  $("wrapped-prev")?.addEventListener("click", () => show(index - 1));
  // Segurar pausa (como nos stories).
  const stage = $("wrapped");
  stage?.addEventListener("pointerdown", () => (clearTimeout(timer), stage.classList.add("is-paused")));
  stage?.addEventListener("pointerup", () => {
    stage.classList.remove("is-paused");
    clearTimeout(timer);
    timer = setTimeout(() => show(index + 1), SLIDE_MS / 2);
  });
}
