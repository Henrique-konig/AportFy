// =========================================================
// AportFy — ui/assistant.js
// Painel do assistente: conversa, prévia editável do que vai ser lançado e desfazer.
// O entendimento do texto fica em js/assistant.js (roda no aparelho, sem IA externa).
// =========================================================

import { answerQuestion, isQuestion, parseEntries } from "../assistant.js";
import { escapeHtml, formatCurrency } from "./core.js";
import { localToday } from "./insights.js";
import { imageToDataUrl } from "./look.js";

const $ = (id) => document.getElementById(id);
const EXAMPLES = [
  "Fiz uma compra ontem no mercado de 50 reais, nela foi 20 em carne de gado e 30 em frango",
  "Hoje recebi meu salário de 1500 reais",
  "Almoço 32 e café 8,50",
  "Quanto gastei este mês?",
  "Qual meu saldo?",
];
const HELP = `Me conte em português o que entrou ou saiu e eu lanço nas transações. Antes de salvar eu mostro tudo para você conferir.<br><br>
<b>Exemplos</b><br>• gastei 35,90 no uber hoje<br>• paguei a conta de luz de 180 dia 10<br>• recebi 2 mil de freela ontem<br>• quanto gastei com mercado este mês?`;

let api = { getTransactions: () => [], onCommit: async () => [], onUndo: async () => {}, askAI: null };
let aiAvailable = true;
let pendingImage = null; // foto anexada, enviada junto com a próxima mensagem
let pending = new Map(); // id da prévia → itens
let seq = 0;

const categories = () => [...($("transaction-category")?.options || [])].map((o) => o.value);

function bubble(html, who = "bot") {
  const log = $("assistant-log");
  const div = document.createElement("div");
  div.className = `assistant-msg is-${who}`;
  div.innerHTML = html;
  log.appendChild(div);
  log.scrollTo({ top: log.scrollHeight, behavior: "smooth" });
  return div;
}

function previewHtml(id, items) {
  const cats = categories();
  const card = (t, i) => `
    <div class="assistant-item" data-i="${i}">
      <div class="flex items-center gap-2">
        <button type="button" class="assistant-type ${t.type === "income" ? "is-income" : "is-expense"}" data-act="type" aria-label="Trocar entre entrada e saída">${t.type === "income" ? "Entrada" : "Saída"}</button>
        <input class="assistant-field flex-1 min-w-0" data-f="description" value="${escapeHtml(t.description)}" aria-label="Descrição" maxlength="200" />
        <button type="button" class="text-slate-500 hover:text-red-400 transition-colors" data-act="remove" aria-label="Remover"><i class="ph-bold ph-trash"></i></button>
      </div>
      <div class="assistant-grid mt-2">
        <input class="assistant-field" data-f="amount" type="number" step="0.01" min="0.01" value="${t.amount}" aria-label="Valor" />
        <select class="assistant-field" data-f="category" aria-label="Categoria">${cats.map((c) => `<option${c === t.category ? " selected" : ""}>${escapeHtml(c)}</option>`).join("")}</select>
        <input class="assistant-field" data-f="date" type="date" value="${t.date}" aria-label="Data" />
      </div>
    </div>`;
  const total = items.reduce((s, t) => s + (t.type === "income" ? 1 : -1) * t.amount, 0);
  return `<p class="mb-2">Entendi ${items.length === 1 ? "isto" : `estes ${items.length} lançamentos`}. Confira e ajuste se precisar:</p>
    <div class="space-y-2" data-preview="${id}">${items.map(card).join("")}</div>
    <div class="flex items-center justify-between gap-2 mt-3">
      <span class="text-[11px] text-slate-400">Total: <b class="${total >= 0 ? "text-emerald-400" : "text-slate-100"}">${total >= 0 ? "+" : "−"} ${formatCurrency(Math.abs(total))}</b></span>
      <span class="flex gap-2">
        <button type="button" class="assistant-ghost" data-act="cancel" data-preview-id="${id}">Cancelar</button>
        <button type="button" class="assistant-confirm" data-act="confirm" data-preview-id="${id}"><i class="ph-bold ph-check"></i> Lançar</button>
      </span>
    </div>`;
}

function refreshPreview(id) {
  const box = document.querySelector(`[data-preview="${id}"]`)?.closest(".assistant-msg");
  const items = pending.get(id);
  if (!box) return;
  if (!items?.length) {
    pending.delete(id);
    box.innerHTML = `<p class="text-slate-400">Prévia vazia, nada foi lançado.</p>`;
    return;
  }
  box.innerHTML = previewHtml(id, items);
}

function showEntries(items) {
  const id = `p${++seq}`;
  pending.set(id, items);
  bubble(previewHtml(id, items));
}

async function handle(text, image = null) {
  bubble(`${image ? `<img src="${image}" alt="Foto enviada" class="assistant-photo" />` : ""}${escapeHtml(text).replace(/\n/g, "<br>")}`, "user");
  const today = localToday();
  if (/^\s*(ajuda|help|como funciona|o que (voce|você) faz)\??\s*$/i.test(text)) return bubble(HELP);

  // IA (Claude), quando configurada. Sem ela (ou se falhar), segue o assistente local abaixo.
  if (api.askAI && aiAvailable) {
    const typing = bubble(`<span class="assistant-typing" aria-label="Pensando"><i></i><i></i><i></i></span>`);
    let ai = null;
    try {
      ai = await api.askAI({ text, image, today, categories: categories() });
    } catch (err) {
      ai = { error: err.message };
    }
    typing.remove();
    if (ai === null) aiAvailable = false; // não configurada: nem tenta de novo nesta visita
    else if (ai.error) bubble(`<span class="text-slate-400">${escapeHtml(ai.error)} Usando o modo offline.</span>`);
    else if (ai.kind === "answer" && ai.answer) return bubble(escapeHtml(ai.answer).replace(/\n/g, "<br>"));
    else if (ai.entries?.length) return showEntries(ai.entries);
    else return bubble("Não encontrei nenhum lançamento nessa mensagem. Pode detalhar o valor e o que foi?");
  }
  if (image) return bubble("Para ler fotos de notas é preciso ativar a IA do assistente (veja o README).");
  const items = isQuestion(text) ? [] : parseEntries(text, today);
  if (!items.length && (isQuestion(text) || /\?\s*$/.test(text))) {
    return bubble(escapeHtml(answerQuestion(text, api.getTransactions(), today, formatCurrency)).replace(/\n/g, "<br>"));
  }
  if (!items.length) return bubble(`Não encontrei nenhum valor nessa mensagem. Tente algo como <b>"gastei 50 no mercado hoje"</b> ou pergunte <b>"quanto gastei este mês?"</b>`);
  showEntries(items);
}

async function confirm(id, button) {
  const items = (pending.get(id) || []).filter((t) => t.description.trim() && t.amount > 0 && /^\d{4}-\d{2}-\d{2}$/.test(t.date));
  if (!items.length) return;
  button.disabled = true;
  try {
    const ids = await api.onCommit(items.map((t) => ({ ...t, description: t.description.trim(), amount: Math.round(t.amount * 100) / 100 })));
    pending.delete(id);
    const msg = button.closest(".assistant-msg");
    msg.innerHTML = `<p class="flex items-center gap-2"><i class="ph-fill ph-check-circle text-emerald-400"></i> ${items.length === 1 ? "Lançado" : `${items.length} lançamentos feitos`}:</p>
      <ul class="mt-1.5 space-y-0.5 text-[12px] text-slate-300">${items.map((t) => `<li>${t.type === "income" ? "+" : "−"} ${formatCurrency(t.amount)} · ${escapeHtml(t.description)} <span class="text-slate-500">(${escapeHtml(t.category)})</span></li>`).join("")}</ul>
      ${ids?.length ? `<button type="button" class="assistant-ghost mt-2" data-act="undo" data-ids="${ids.join(",")}"><i class="ph-bold ph-arrow-counter-clockwise"></i> Desfazer</button>` : ""}`;
  } catch (err) {
    console.error(err);
    button.disabled = false;
    bubble("Não consegui salvar agora. Tente de novo em instantes.");
  }
}

function setOpen(open) {
  $("assistant-panel").classList.toggle("hidden", !open);
  $("assistant-fab").classList.toggle("is-open", open);
  $("assistant-fab").setAttribute("aria-expanded", String(open));
  if (open) {
    if (!$("assistant-log").children.length) bubble(`Olá! ${HELP}`);
    setTimeout(() => $("assistant-input").focus(), 50);
  }
}

/** @param {{getTransactions:()=>Array, onCommit:(list:Array)=>Promise<string[]>, onUndo:(ids:string[])=>Promise}} handlers */
export function bindAssistant(handlers) {
  api = { ...api, ...handlers };
  const input = $("assistant-input");
  if (!input) return;
  $("assistant-fab").addEventListener("click", () => setOpen($("assistant-panel").classList.contains("hidden")));
  $("assistant-close").addEventListener("click", () => setOpen(false));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("assistant-panel").classList.contains("hidden")) setOpen(false);
  });
  $("assistant-chips").innerHTML = EXAMPLES.map((t) => `<button type="button" class="assistant-chip">${escapeHtml(t)}</button>`).join("");
  $("assistant-chips").addEventListener("click", (e) => {
    const chip = e.target.closest(".assistant-chip");
    if (chip) (input.value = chip.textContent), input.focus(), autosize();
  });

  const autosize = () => ((input.style.height = "auto"), (input.style.height = `${Math.min(input.scrollHeight, 140)}px`));
  input.addEventListener("input", autosize);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) (e.preventDefault(), $("assistant-form").requestSubmit());
  });
  $("assistant-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text && !pendingImage) return;
    const image = pendingImage;
    pendingImage = null;
    $("assistant-attach").classList.remove("has-photo");
    input.value = "";
    autosize();
    handle(text, image);
  });
  $("assistant-attach").addEventListener("click", () => $("assistant-photo").click());
  $("assistant-photo").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      pendingImage = await imageToDataUrl(file, 1600, 1_500_000);
      $("assistant-attach").classList.add("has-photo");
      input.placeholder = "Foto anexada. Escreva algo ou envie";
      input.focus();
    } catch {
      bubble("Não consegui abrir essa imagem.");
    }
  });

  const log = $("assistant-log");
  log.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const previewId = btn.dataset.previewId || btn.closest("[data-preview]")?.dataset.preview;
    const items = pending.get(previewId);
    const i = Number(btn.closest("[data-i]")?.dataset.i);
    if (btn.dataset.act === "type" && items) {
      items[i].type = items[i].type === "income" ? "expense" : "income";
      refreshPreview(previewId);
    } else if (btn.dataset.act === "remove" && items) {
      items.splice(i, 1);
      refreshPreview(previewId);
    } else if (btn.dataset.act === "cancel") {
      pending.delete(previewId);
      btn.closest(".assistant-msg").innerHTML = `<p class="text-slate-400">Cancelado, nada foi lançado.</p>`;
    } else if (btn.dataset.act === "confirm") {
      confirm(previewId, btn);
    } else if (btn.dataset.act === "undo") {
      btn.disabled = true;
      try {
        await api.onUndo(btn.dataset.ids.split(","));
        btn.outerHTML = `<p class="text-[11px] text-slate-400 mt-2">Desfeito, os lançamentos foram removidos.</p>`;
      } catch {
        btn.disabled = false;
      }
    }
  });
  log.addEventListener("change", (e) => {
    const f = e.target.dataset.f;
    const previewId = e.target.closest("[data-preview]")?.dataset.preview;
    const items = pending.get(previewId);
    if (!f || !items) return;
    const i = Number(e.target.closest("[data-i]").dataset.i);
    items[i][f] = f === "amount" ? Number(e.target.value) || 0 : e.target.value;
    if (f === "amount") refreshPreview(previewId);
  });
}
