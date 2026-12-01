// =========================================================
// AportFy — ui/assistant.js
// Painel do assistente: conversa, prévia do que vai ser feito (em todo o app) e desfazer.
// O entendimento do texto fica em js/assistant.js (roda no aparelho, sem IA externa).
// =========================================================

import { AI_EFFORTS, AI_MODELS, DEFAULT_AI, aiEffort, aiModel } from "../ai-models.js";
import { answerQuestion, answerTopic, isQuestion } from "../assistant.js";
import { parseLocal } from "../assistant-commands.js";
import { askWikipedia, calculate, followUp, glossary, memoryCommand, recall, wikiTopic } from "../assistant-brain.js";
import { answerMarket, isMarketQuestion, tickersIn } from "../assistant-market.js";
import { escapeHtml, formatCurrency } from "./core.js";
import { localToday } from "./insights.js";
import { imageToDataUrl } from "./look.js";

const $ = (id) => document.getElementById(id);
const EXAMPLES = [
  "Fiz uma compra ontem no mercado de 50 reais, nela foi 20 em carne de gado e 30 em frango",
  "Hoje recebi meu salário de 1500 reais",
  "Quanto está a cota do MXRF11?",
  "Quanto rendeu minha carteira?",
  "Me dê recomendações para minha carteira",
  "Onde aportar 1000 reais na carteira?",
  "Qual minha renda passiva?",
  "Qual a Selic hoje?",
  "Quais contas vencem esta semana?",
  "Como estão minhas metas?",
  "Comprei 10 cotas de MXRF11 a 10,50 hoje",
  "Coloca 200 reais na meta Viagem",
  "Conta de internet de 120 todo dia 10",
  "Me dá dicas para economizar",
  "Qual a previsão do mês que vem?",
  "Quanto rende 10 mil no CDI em 2 anos?",
  "O que é dividend yield?",
  "Lembre que o aluguel vence dia 5",
];
const HELP = `Eu cuido do app inteiro: transações, contas, cartões, metas, orçamentos, recorrências e investimentos. Conte o que aconteceu ou pergunte. Antes de salvar eu mostro tudo para você conferir.<br><br>
<b>Lançar e criar</b><br>• gastei 35,90 no uber hoje<br>• comprei um celular de 2400 em 12x no Nubank<br>• conta de internet de 120 todo dia 10 · paguei a conta de luz<br>• novo cartão Inter limite 3000 fecha dia 3 vence dia 10<br>• criar meta Viagem de 5000 até dezembro · coloca 200 na meta Viagem<br>• orçamento de 800 para alimentação<br>• recebo salário de 3000 todo dia 5<br>• comprei 5 PETR4 a 38 ontem · vendi 10 MXRF11 a 10,80<br>• recebi 35 de dividendos de MXRF11<br><br>
<b>Perguntar</b><br>• quanto está a cota do MXRF11? · compare PETR4 e VALE3 · preço do bitcoin<br>• qual a Selic? · como está o mercado hoje? · taxas do Tesouro<br>• quanto gastei com mercado esse mês? · qual meu saldo?<br>• como estão minhas metas? · quais contas vencem?<br>• recomendações para minha carteira · onde aportar 1000? · piores ativos · minha renda passiva · alocação · risco<br>• qual meu score? · minhas assinaturas<br>• previsão do mês que vem · dicas para economizar<br>• e no mês passado? · e o dividend yield dele? (eu lembro do assunto)<br><br>
<b>Saber e calcular</b><br>• o que é CDI? · diferença entre CDB e LCI · como funciona o come-cotas?<br>• quanto rende 10 mil no CDI em 2 anos? · se eu investir 500 por mês por 10 anos a 10% ao ano<br>• quanto preciso guardar por mês para juntar 20 mil em 3 anos? · 15% de 2400<br>• quem foi Santos Dumont? (Wikipédia)<br><br>
<b>Memória</b><br>• meu nome é Ana · lembre que o aluguel vence dia 5 · o que você lembra?`;

let api = { getData: () => ({ transactions: [] }), runActions: async () => ({ done: 0, errors: [], undo: async () => {} }), askAI: null };
let aiAvailable = true;
// "claude" (escolhe modelo e força) ou "free" (IA grátis: Gemini com Groq de reserva).
let aiKind = "claude";
// Modelo e força escolhidos na aba (ficam neste navegador).
const AI_KEY = "aportfy_ai";
let ai = (() => {
  try {
    return { ...DEFAULT_AI, ...JSON.parse(localStorage.getItem(AI_KEY) || "{}") };
  } catch {
    return { ...DEFAULT_AI };
  }
})();
// Memória: o que você pediu para lembrar (fica neste navegador) e o assunto da conversa.
const MEM_KEY = "aportfy_memory";
const CHAT_KEY = "aportfy_chat";
const load = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
};
const store = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
};
let mem = load(MEM_KEY, { name: "", notes: [] });
let ctx = { prev: "", kind: "", tickers: [] }; // última pergunta respondida, de que tipo e quais ativos
let pendingImage = null; // foto ou PDF anexado (data URL), enviado junto com a próxima mensagem
let pendingName = ""; // nome do PDF anexado
const MAX_PDF = 2_500_000; // ~3,4 MB em base64: cabe no limite de 4 MB da função
/** Conversas salvas na conta (lista) e a conversa aberta. */
let chats = [];
let chatId = newChatId();
let lastSaved = "";
function newChatId() {
  return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
const pending = new Map(); // id da prévia → ações
const undos = new Map(); // id → desfazer
let seq = 0;

const categories = () => [...($("transaction-category")?.options || [])].map((o) => o.value);
const money = (v) => formatCurrency(Number(v) || 0);
const shortDate = (d) => (d ? d.split("-").reverse().join("/") : "");

function bubble(html, who = "bot") {
  const log = $("assistant-log");
  const div = document.createElement("div");
  div.className = `assistant-msg is-${who}`;
  div.innerHTML = html;
  log.appendChild(div);
  log.scrollTo({ top: log.scrollHeight, behavior: "smooth" });
  return div;
}

/** Ícone e resumo de cada tipo de ação (transações têm cartão editável à parte). */
const ACTION = {
  bill: { icon: "ph-receipt", title: "Conta a pagar", text: (a) => `${a.description} · ${money(a.amount)} · vence ${shortDate(a.date)}${a.repeat === "monthly" ? " · todo mês" : a.repeat === "installments" ? ` · em ${a.installments}x` : ""}` },
  bill_pay: { icon: "ph-check-circle", title: "Pagar conta", text: (a) => a.ref },
  card: { icon: "ph-credit-card", title: "Novo cartão", text: (a) => `${a.description} · limite ${money(a.amount)} · fecha dia ${a.closingDay}, vence dia ${a.dueDay}` },
  card_purchase: { icon: "ph-credit-card", title: "Compra no cartão", text: (a) => `${a.description} · ${money(a.amount)}${a.installments > 1 ? ` em ${a.installments}x` : ""} · ${a.ref} · ${shortDate(a.date)}` },
  goal: { icon: "ph-target", title: "Nova meta", text: (a) => `${a.description} · ${money(a.amount)}${a.date ? ` até ${shortDate(a.date)}` : ""}` },
  goal_deposit: { icon: "ph-piggy-bank", title: "Guardar na meta", text: (a) => `${money(a.amount)} em ${a.ref}` },
  budget: { icon: "ph-wallet", title: "Orçamento", text: (a) => `${a.category}: até ${money(a.amount)} por mês` },
  recurrence: { icon: "ph-arrows-clockwise", title: "Recorrência", text: (a) => `${a.description} · ${a.type === "income" ? "+" : "−"} ${money(a.amount)} todo dia ${a.dayOfMonth}` },
  investment_buy: { icon: "ph-chart-line-up", title: "Compra de ativo", text: (a) => `${a.quantity} ${a.ticker} a ${money(a.price)} = ${money(a.quantity * a.price)} · ${shortDate(a.date)}` },
  investment_sell: { icon: "ph-chart-line-down", title: "Venda de ativo", text: (a) => `${a.quantity} ${a.ticker} a ${money(a.price)} = ${money(a.quantity * a.price)} · ${shortDate(a.date)}` },
  dividend: { icon: "ph-coins", title: "Provento", text: (a) => `${a.ticker} · ${a.dividendType} · ${money(a.amount)} · ${shortDate(a.date)}` },
};

function previewHtml(id, items) {
  const cats = categories();
  const remove = `<button type="button" class="text-slate-500 hover:text-red-400 transition-colors" data-act="remove" aria-label="Remover"><i class="ph-bold ph-trash"></i></button>`;
  const card = (t, i) =>
    t.kind === "transaction"
      ? `<div class="assistant-item" data-i="${i}">
      <div class="flex items-center gap-2">
        <button type="button" class="assistant-type ${t.type === "income" ? "is-income" : "is-expense"}" data-act="type" aria-label="Trocar entre entrada e saída">${t.type === "income" ? "Entrada" : "Saída"}</button>
        <input class="assistant-field flex-1 min-w-0" data-f="description" value="${escapeHtml(t.description)}" aria-label="Descrição" maxlength="200" />
        ${remove}
      </div>
      <div class="assistant-grid mt-2">
        <input class="assistant-field" data-f="amount" type="number" step="0.01" min="0.01" value="${t.amount}" aria-label="Valor" />
        <select class="assistant-field" data-f="category" aria-label="Categoria">${cats.map((c) => `<option${c === t.category ? " selected" : ""}>${escapeHtml(c)}</option>`).join("")}</select>
        <input class="assistant-field" data-f="date" type="date" value="${t.date}" aria-label="Data" />
      </div>
    </div>`
      : `<div class="assistant-item flex items-center gap-3" data-i="${i}">
      <span class="assistant-kind"><i class="ph-bold ${ACTION[t.kind].icon}"></i></span>
      <span class="min-w-0 flex-1"><span class="block text-[11px] font-bold text-slate-400">${ACTION[t.kind].title}</span><span class="block text-[13px]">${escapeHtml(ACTION[t.kind].text(t))}</span></span>
      ${remove}
    </div>`;
  return `<p class="mb-2">${items.length === 1 ? "Confira antes de salvar:" : `Confira as ${items.length} ações antes de salvar:`}</p>
    <div class="space-y-2" data-preview="${id}">${items.map(card).join("")}</div>
    <div class="flex items-center justify-end gap-2 mt-3">
      <button type="button" class="assistant-ghost" data-act="cancel" data-preview-id="${id}">Cancelar</button>
      <button type="button" class="assistant-confirm" data-act="confirm" data-preview-id="${id}"><i class="ph-bold ph-check"></i> Salvar</button>
    </div>`;
}

function refreshPreview(id) {
  const box = document.querySelector(`[data-preview="${id}"]`)?.closest(".assistant-msg");
  const items = pending.get(id);
  if (!box) return;
  if (!items?.length) {
    pending.delete(id);
    box.innerHTML = `<p class="text-slate-400">Prévia vazia, nada foi salvo.</p>`;
    return;
  }
  box.innerHTML = previewHtml(id, items);
}

function showActions(items) {
  const id = `p${++seq}`;
  pending.set(id, items);
  bubble(previewHtml(id, items));
}

const text2html = (t) => escapeHtml(t).replace(/\n/g, "<br>");

/** Markdown leve e seguro (escapa tudo antes): **negrito**, `código`, títulos, listas com -, *, • ou 1. */
export function md(t) {
  const inline = (s) => escapeHtml(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/`([^`\n]+)`/g, "<code>$1</code>");
  const out = [];
  let list = null;
  for (const raw of String(t ?? "").split("\n")) {
    const line = raw.trimEnd();
    const ul = line.match(/^\s*[-*•]\s+(.*)$/);
    const ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
    const kind = ul ? "ul" : ol ? "ol" : null;
    if (list && list !== kind) out.push(`</${list}>`), (list = null);
    if (kind) {
      if (!list) out.push(`<${kind}>`), (list = kind);
      out.push(`<li>${inline((ul || ol)[1])}</li>`);
      continue;
    }
    const h = line.match(/^#{1,4}\s+(.*)$/);
    if (h) out.push(`<p class="md-h">${inline(h[1])}</p>`);
    else if (!line.trim()) out.push(`<div class="md-gap"></div>`);
    else out.push(`<p>${inline(line)}</p>`);
  }
  if (list) out.push(`</${list}>`);
  return out.join("").replace(/^(<div class="md-gap"><\/div>)+|(<div class="md-gap"><\/div>)+$/g, "");
}

/** Sugestões da tela inicial (ícone, título, pergunta). */
const STARTERS = [
  ["ph-chart-pie-slice", "Analisar minha carteira", "Me dê recomendações para minha carteira"],
  ["ph-coins", "Onde aportar", "Onde aportar 1000 reais na carteira?"],
  ["ph-receipt", "Lançar um gasto", "Gastei 50 no mercado hoje"],
  ["ph-calendar-check", "Contas da semana", "Quais contas vencem esta semana?"],
  ["ph-trend-up", "Previsão do mês", "Qual a previsão do mês que vem?"],
  ["ph-lightbulb", "Dicas para economizar", "Me dá dicas para economizar"],
];

function welcomeHtml() {
  const hour = new Date().getHours();
  const hi = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  return `<div class="assistant-welcome-badge"><i class="ph-fill ph-sparkle"></i></div>
    <h2>${hi}${mem.name ? `, ${escapeHtml(mem.name)}` : ""}! Como posso ajudar?</h2>
    <p>Pergunte qualquer coisa sobre o seu dinheiro ou peça para eu lançar, criar e organizar. Eu mostro tudo antes de salvar.</p>
    <div class="assistant-starters">${STARTERS.map(([icon, title, q]) => `<button type="button" class="assistant-starter" data-ask="${escapeHtml(q)}"><i class="ph-bold ${icon}"></i><span><b>${title}</b><small>${escapeHtml(q)}</small></span></button>`).join("")}</div>
    <p class="assistant-welcome-foot">Digite <b>ajuda</b> para ver tudo o que eu sei fazer · anexe foto ou PDF pelo clipe</p>`;
}

const isPdf = (data) => String(data || "").startsWith("data:application/pdf");
const fileChip = (name) => `<span class="assistant-file"><i class="ph-bold ph-file-pdf"></i> ${escapeHtml(name || "documento.pdf")}</span>`;

/** Últimas mensagens em texto, para a IA lembrar do que já foi dito na conversa. */
function history() {
  return [...$("assistant-log").children]
    .filter((m) => m.classList.contains("assistant-msg") && !m.querySelector("[data-preview], .assistant-typing"))
    .slice(-9, -1)
    .map((m) => ({ who: m.classList.contains("is-user") ? "user" : "bot", text: m.textContent.trim().slice(0, 600) }))
    .filter((m) => m.text);
}

async function handle(text, image = null, name = "") {
  $("assistant-log").querySelector(".assistant-welcome")?.remove();
  bubble(`${image ? (isPdf(image) ? fileChip(name) : `<img src="${image}" alt="Foto enviada" class="assistant-photo" />`) : ""}${text2html(text)}`, "user");
  const today = localToday();
  if (/^\s*(ajuda|help|como funciona|o que (voce|você) faz)\??\s*$/i.test(text)) return bubble(HELP);
  const said = (answer, kind, tickers = []) => ((ctx = { prev: text, kind, tickers }), bubble(md(answer)));
  const typing = (label) => bubble(`<span class="assistant-typing" aria-label="Consultando"><i></i><i></i><i></i></span><span class="assistant-thinking">${label}</span>`);

  if (!image) {
    // Memória: nome e anotações.
    const mc = memoryCommand(text);
    if (mc?.type === "name") return (mem.name = mc.value), store(MEM_KEY, mem), bubble(`Prazer, ${escapeHtml(mem.name)}! Vou lembrar.`);
    if (mc?.type === "note") return mem.notes.push(mc.value), (mem.notes = mem.notes.slice(-50)), store(MEM_KEY, mem), bubble(`Anotado: "${escapeHtml(mc.value)}". Pergunte quando quiser.`);
    if (mc?.type === "forget") return (mem = { name: "", notes: [] }), store(MEM_KEY, mem), bubble("Pronto, esqueci tudo o que você tinha pedido para lembrar.");
    if (mc?.type === "list")
      return bubble(mem.name || mem.notes.length ? text2html([mem.name && `Seu nome: ${mem.name}`, ...mem.notes.map((n) => `• ${n}`)].filter(Boolean).join("\n")) : `Ainda não sei nada sobre você. Diga <b>"meu nome é…"</b> ou <b>"lembre que…"</b>.`);

    // Continuação da conversa: "e no mês passado?", "e o dividend yield dele?", "e o FII?".
    if (ctx.kind === "data" || ctx.kind === "calc") text = followUp(ctx.prev, text) || text;
    else if (ctx.kind === "glossary" && /^\s*e\s+/i.test(text)) text = `o que é ${text.replace(/^\s*e\s+(?:o|a|os|as)?\s*/i, "")}`;
    else if (ctx.kind === "market" && ctx.tickers.length && !tickersIn(text).length && /^\s*e\s|\b(dele|dela|desse|dessa|deste|desta|ele|ela|esse ativo|essa acao|essa ação|esse fii)\b/i.test(text))
      text = `${text} ${ctx.tickers.join(" ")}`;

    // Contas (juros compostos, quanto guardar, %, aritmética) e glossário: na hora, sem internet.
    const rates = async () => (await api.market?.overview?.())?.taxas;
    const calc = await calculate(text, { fmt: formatCurrency, rates }).catch(() => null);
    if (calc) return said(calc, "calc");
    const term = glossary(text);
    if (term) return said(term, "glossary");
  }

  // Mercado (cotação, indicadores, proventos, taxas): dados ao vivo, com ou sem IA.
  if (api.market && !image && isMarketQuestion(text)) {
    const t = typing("consultando o mercado");
    const answer = await answerMarket(text, { today, data: api.getData(), fmt: formatCurrency, fetchers: api.market }).catch(() => null);
    t.remove();
    if (answer) return said(answer, "market", tickersIn(text).slice(0, 3).map((x) => x.t));
  }

  // IA (Claude), quando configurada: enxerga e mexe no app inteiro. Sem ela (ou se falhar), segue o modo local.
  if (api.askAI && aiAvailable) {
    const m = aiModel(ai.model);
    const typing = bubble(`<span class="assistant-typing" aria-label="Pensando"><i></i><i></i><i></i></span><span class="assistant-thinking">${aiKind === "free" ? "IA grátis pensando" : `${m.name} · força ${aiEffort(ai.effort).name.toLowerCase()}`}</span>`);
    let reply = null;
    try {
      reply = await api.askAI({ text, image, today, categories: categories(), model: m.id, effort: aiEffort(ai.effort).id, history: history() });
    } catch (err) {
      reply = { error: err.message };
    }
    typing.remove();
    if (reply === null) (aiAvailable = false), renderStatus(); // não configurada: nem tenta de novo nesta visita
    else if (reply.error) bubble(`<span class="text-slate-400">${escapeHtml(reply.error)} Usando o modo offline.</span>`);
    else {
      if (reply.answer) bubble(md(reply.answer));
      if (reply.actions?.length) showActions(reply.actions);
      else if (!reply.answer) bubble("Não entendi. Pode detalhar?");
      return;
    }
  }
  if (image) return bubble("Para ler fotos e PDFs é preciso ativar a IA do assistente (veja o README).");
  // Modo grátis: entende comandos para o app inteiro e responde com os dados, tudo no aparelho.
  if (/^\s*(oi|ola|olá|bom dia|boa tarde|boa noite|e ai|eae|opa)\b[\s!.?]*$/i.test(text)) return bubble(`Oi${mem.name ? `, ${escapeHtml(mem.name)}` : ""}! Me conte um gasto, uma conta, uma meta ou um investimento, ou pergunte algo sobre seu dinheiro. Digite <b>ajuda</b> para ver exemplos.`);
  if (/^\s*(obrigad[oa]|valeu|vlw|brigad[oa])\b/i.test(text)) return bubble("Por nada! É só chamar.");
  const data = api.getData();
  const question = isQuestion(text) || /\?\s*$/.test(text);
  const items = question ? [] : parseLocal(text, today, data, categories());
  if (items.length) return showActions(items);
  const answer = question ? answerQuestion(text, data, today, formatCurrency) : answerTopic(text, data, today, formatCurrency);
  // Algo que você pediu para eu lembrar? Vai junto com a resposta (ou sozinho).
  const notes = recall(text, mem.notes).slice(-3);
  const remembered = notes.length ? `${answer ? "\n\n" : ""}Você me pediu para lembrar:\n${notes.map((n) => `• ${n}`).join("\n")}` : "";
  if (answer || notes.length) return said(`${answer || ""}${remembered}`, answer ? "data" : "note");
  // Pergunta de conhecimento geral: resumo da Wikipédia.
  const topic = wikiTopic(text);
  if (topic) {
    const t = typing("procurando na Wikipédia");
    const wiki = await askWikipedia(topic).catch(() => null);
    t.remove();
    if (wiki) return (ctx = { prev: text, kind: "wiki", tickers: [] }), bubble(`${md(wiki.extract)}<a href="${escapeHtml(wiki.url)}" target="_blank" rel="noopener" class="text-[11px] text-slate-400 underline">Fonte: Wikipédia · ${escapeHtml(wiki.title)}</a>`);
  }
  bubble(`Não entendi. Tente <b>"gastei 50 no mercado hoje"</b>, <b>"conta de luz de 180 todo dia 10"</b> ou pergunte <b>"como estão minhas metas?"</b>. Digite <b>ajuda</b> para mais exemplos.`);
}

async function confirm(id, button) {
  const items = (pending.get(id) || []).filter((t) => t.kind !== "transaction" || (t.description.trim() && t.amount > 0 && /^\d{4}-\d{2}-\d{2}$/.test(t.date)));
  if (!items.length) return;
  button.disabled = true;
  try {
    const { done, errors, undo } = await api.runActions(items.map((t) => (t.kind === "transaction" ? { ...t, description: t.description.trim(), amount: Math.round(t.amount * 100) / 100 } : t)));
    pending.delete(id);
    const undoId = `u${++seq}`;
    undos.set(undoId, undo);
    button.closest(".assistant-msg").innerHTML = `${done ? `<p class="flex items-center gap-2"><i class="ph-fill ph-check-circle text-emerald-400"></i> ${done === 1 ? "Feito" : `${done} ações feitas`}:</p>
      <ul class="mt-1.5 space-y-0.5 text-[12px] text-slate-300">${items.map((t) => `<li>${t.kind === "transaction" ? `${t.type === "income" ? "+" : "−"} ${money(t.amount)} · ${escapeHtml(t.description)} <span class="text-slate-500">(${escapeHtml(t.category)})</span>` : `${ACTION[t.kind].title}: ${escapeHtml(ACTION[t.kind].text(t))}`}</li>`).join("")}</ul>` : ""}
      ${errors.length ? `<p class="text-[12px] text-red-400 mt-1.5">${errors.map(escapeHtml).join("<br>")}</p>` : ""}
      ${done ? `<button type="button" class="assistant-ghost mt-2" data-act="undo" data-undo="${undoId}"><i class="ph-bold ph-arrow-counter-clockwise"></i> Desfazer</button>` : ""}`;
  } catch (err) {
    console.error(err);
    button.disabled = false;
    bubble("Não consegui salvar agora. Tente de novo em instantes.");
  }
}

/* ---------------- Modelo e força ---------------- */
function renderStatus() {
  // Sem IA configurada, modelo e força não valem: apaga os dois e avisa.
  const off = !(aiAvailable && api.askAI) || aiKind === "free";
  // IA grátis: modelo e força do Claude não valem; some com eles e mostra o cartão da IA grátis.
  const free = aiKind === "free" && aiAvailable && Boolean(api.askAI);
  ["assistant-models", "assistant-effort"].forEach((id) => {
    const sec = $(id).closest("section");
    sec.classList.toggle("is-ai-off", off);
    sec.classList.toggle("hidden", free);
  });
  $("assistant-free")?.classList.toggle("hidden", !free);
  $("assistant-effort-hint").textContent = aiKind === "free" && aiAvailable ? "Você está usando a IA grátis (Gemini, com Groq de reserva). A escolha de modelo vale só para o Claude." : off ? "Você está no modo grátis, sem IA. Para usar os modelos, ligue a IA (veja o README)." : aiEffort(ai.effort).hint;
  $("assistant-status").textContent = aiKind === "free" && aiAvailable && api.askAI
    ? "IA grátis · responde qualquer pergunta · confere tudo antes de salvar"
    : aiAvailable && api.askAI
    ? `${aiModel(ai.model).name} · força ${aiEffort(ai.effort).name.toLowerCase()} · confere tudo antes de salvar`
    : "Modo grátis (sem IA): lança, cria e responde sobre seus dados";
}

function renderAiPicker() {
  const cur = aiModel(ai.model).id;
  $("assistant-models").innerHTML = AI_MODELS.map(
    (m) => `<button type="button" class="assistant-model" role="radio" aria-checked="${m.id === cur}" data-ai-model="${m.id}">
      <span class="assistant-model-icon"><i class="ph-bold ${m.icon}"></i></span>
      <span class="min-w-0 flex-1"><span class="flex items-center gap-2"><b>${m.name}</b><em>${m.tag}</em></span><span class="block text-[11px] text-slate-500 leading-snug mt-0.5">${m.desc}</span></span>
    </button>`
  ).join("");
  const e = aiEffort(ai.effort);
  const i = AI_EFFORTS.indexOf(e);
  $("assistant-effort").value = i;
  $("assistant-effort").style.setProperty("--fill", `${(i / (AI_EFFORTS.length - 1)) * 100}%`);
  $("assistant-effort").setAttribute("aria-valuetext", e.name);
  $("assistant-effort-out").textContent = e.name;
  $("assistant-effort-out").dataset.level = i;
  $("assistant-effort-hint").textContent = e.hint;
  renderStatus();
}

function setAi(changes) {
  ai = { ...ai, ...changes };
  try {
    localStorage.setItem(AI_KEY, JSON.stringify(ai));
  } catch {}
  renderAiPicker();
}

function greet() {
  chatId = newChatId();
  lastSaved = "";
  $("assistant-log").innerHTML = "";
  pending.clear();
  ctx = { prev: "", kind: "", tickers: [] };
  const w = document.createElement("div");
  w.className = "assistant-welcome";
  w.innerHTML = welcomeHtml();
  $("assistant-log").appendChild(w);
  updateJump();
}

/** Botão "ir para o fim" aparece quando a conversa foi rolada para cima. */
function updateJump() {
  const log = $("assistant-log");
  $("assistant-jump")?.classList.toggle("is-on", log.scrollHeight - log.scrollTop - log.clientHeight > 160);
}

/** Celular: a lateral (conversas, IA) vira uma gaveta. */
function toggleSide(open) {
  document.querySelector(".assistant-side")?.classList.toggle("is-open", open);
  $("assistant-side-backdrop")?.classList.toggle("is-on", open);
}

/** Tira do HTML salvo o que pode executar código (a conversa volta da conta e vira innerHTML). */
export function cleanChatHtml(html) {
  const t = document.createElement("template");
  t.innerHTML = String(html || "");
  t.content.querySelectorAll("script, iframe, object, embed, style, link, meta, form").forEach((n) => n.remove());
  t.content.querySelectorAll("*").forEach((el) =>
    [...el.attributes].forEach((a) => (/^on/i.test(a.name) || (/^(href|src|xlink:href|action)$/i.test(a.name) && /^\s*(javascript|vbscript|data:(?!image\/))/i.test(a.value))) && el.removeAttribute(a.name))
  );
  return t.innerHTML;
}

/** A conversa aberta, pronta para salvar (sem prévias pendentes, botões de desfazer nem fotos, que pesam). */
function chatSnapshot() {
  const msgs = [...$("assistant-log").children].filter((m) => m.classList.contains("assistant-msg") && !m.querySelector("[data-preview], .assistant-typing")).slice(-60);
  const html = msgs.map((m) =>
    m.outerHTML
      .replace(/<button[^>]*data-act="undo"[\s\S]*?<\/button>/g, "")
      .replace(/<img[^>]*class="assistant-photo"[^>]*>/g, '<span class="assistant-file"><i class="ph-bold ph-image"></i> foto</span>')
  );
  const first = msgs.find((m) => m.classList.contains("is-user"))?.textContent.trim();
  return { id: chatId, title: (first || "Conversa").slice(0, 80), html, ctx };
}

/** Salva neste navegador e, se já tiver pergunta, na conta (aparece em qualquer aparelho). */
function saveChat() {
  const snap = chatSnapshot();
  store(CHAT_KEY, snap);
  if (!api.chats || !snap.html.some((h) => h.includes("is-user"))) return;
  const sig = snap.html.join("");
  if (sig === lastSaved) return;
  lastSaved = sig;
  Promise.resolve(api.chats.save(chatId, { title: snap.title, html: snap.html, ctx: snap.ctx, updatedAt: Date.now() })).catch(() => (lastSaved = ""));
}

function showChat(saved) {
  chatId = saved.id || newChatId();
  lastSaved = (saved.html || []).join("");
  pending.clear();
  $("assistant-log").innerHTML = cleanChatHtml((saved.html || []).join(""));
  ctx = { prev: "", kind: "", tickers: [], ...saved.ctx };
  requestAnimationFrame(() => ($("assistant-log").scrollTop = 1e9));
  renderChats();
}

function restoreChat() {
  const saved = load(CHAT_KEY, null);
  if (!saved?.html?.length) return false;
  showChat(saved);
  return true;
}

/** Lista de conversas salvas na conta (aba do assistente). */
function renderChats() {
  const box = $("assistant-chats");
  if (!box) return;
  box.closest("section").classList.toggle("hidden", !api.chats);
  const when = (t) => new Date(t || 0).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  box.innerHTML = chats.length
    ? chats
        .slice(0, 50)
        .map(
          (c) => `<div class="assistant-chat-item${c.id === chatId ? " is-active" : ""}">
        <button type="button" class="assistant-chat-open" data-chat-open="${escapeHtml(c.id)}"><b>${escapeHtml(c.title || "Conversa")}</b><span>${when(c.updatedAt)}</span></button>
        <button type="button" class="assistant-chat-del" data-chat-del="${escapeHtml(c.id)}" aria-label="Apagar conversa" title="Apagar conversa"><i class="ph-bold ph-trash"></i></button>
      </div>`
        )
        .join("")
    : `<p class="text-[11px] text-slate-500 leading-relaxed">Suas conversas ficam salvas aqui, na sua conta, e aparecem em qualquer aparelho.</p>`;
}

/** Conversas salvas na conta (chamado pela escuta do Firestore). */
export function setChats(list) {
  chats = Array.isArray(list) ? list : [];
  renderChats();
}

/** @param {{getData:()=>Object, runActions:(list:Array)=>Promise<{done:number, errors:string[], undo:Function}>, askAI:Function}} handlers */
export function bindAssistant(handlers) {
  api = { ...api, ...handlers };
  const input = $("assistant-input");
  if (!input) return;
  if (!restoreChat()) greet();
  let saving;
  new MutationObserver(() => (clearTimeout(saving), (saving = setTimeout(saveChat, 300)))).observe($("assistant-log"), { childList: true, subtree: true });
  addEventListener("pagehide", saveChat);
  renderAiPicker();
  renderChats();
  $("assistant-chats")?.addEventListener("click", (e) => {
    const open = e.target.closest("[data-chat-open]")?.dataset.chatOpen;
    const del = e.target.closest("[data-chat-del]")?.dataset.chatDel;
    if (open && open !== chatId) {
      const c = chats.find((x) => x.id === open);
      if (c) (saveChat(), showChat(c), store(CHAT_KEY, chatSnapshot()), toggleSide(false));
    }
    if (del && confirm("Apagar esta conversa? Não dá para desfazer.")) {
      Promise.resolve(api.chats?.remove(del)).catch(() => {});
      if (del === chatId) greet();
    }
  });
  // Qual IA está ligada no servidor (Claude, grátis ou nenhuma).
  api.aiKind?.().then((kind) => {
    if (kind === undefined) return;
    aiKind = kind || "claude";
    aiAvailable = Boolean(kind);
    renderStatus();
  }).catch(() => {});
  $("assistant-new").addEventListener("click", () => (saveChat(), greet(), renderChats(), toggleSide(false), input.focus()));
  // No celular a gaveta mora no <body>: dentro da página animada ela ficaria presa atrás da barra inferior.
  const side = document.querySelector(".assistant-side");
  const backdrop = $("assistant-side-backdrop");
  const page = side?.parentElement;
  const mobile = matchMedia("(max-width: 1023px)");
  const placeSide = () => {
    if (!side || !page) return;
    toggleSide(false);
    if (mobile.matches) document.body.append(backdrop, side);
    else page.append(backdrop, side);
  };
  placeSide();
  mobile.addEventListener?.("change", placeSide);
  document.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => toggleSide(false)));
  $("assistant-side-toggle")?.addEventListener("click", () => toggleSide(!side?.classList.contains("is-open")));
  $("assistant-side-backdrop")?.addEventListener("click", () => toggleSide(false));
  $("assistant-log").addEventListener("scroll", updateJump, { passive: true });
  $("assistant-jump")?.addEventListener("click", () => $("assistant-log").scrollTo({ top: 1e9, behavior: "smooth" }));
  $("assistant-models").addEventListener("click", (e) => {
    const id = e.target.closest("[data-ai-model]")?.dataset.aiModel;
    if (id) setAi({ model: id });
  });
  $("assistant-effort").addEventListener("input", (e) => setAi({ effort: AI_EFFORTS[Number(e.target.value)].id }));
  // Ao abrir a aba, já deixa pronto para digitar (no computador; no celular abriria o teclado).
  document.querySelectorAll('[data-view="assistant"]').forEach((b) =>
    b.addEventListener("click", () => matchMedia("(pointer: fine)").matches && setTimeout(() => input.focus(), 60))
  );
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
    const name = pendingName;
    pendingImage = null;
    pendingName = "";
    $("assistant-attach").classList.remove("has-photo");
    input.value = "";
    autosize();
    handle(text, image, name);
  });
  $("assistant-attach").addEventListener("click", () => $("assistant-photo").click());
  $("assistant-photo").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      if (file.type === "application/pdf") {
        if (file.size > MAX_PDF) return bubble("Esse PDF é grande demais (máximo 2,5 MB). Tente um com menos páginas.");
        pendingImage = await new Promise((ok, fail) => {
          const r = new FileReader();
          r.onload = () => ok(r.result);
          r.onerror = fail;
          r.readAsDataURL(file);
        });
        pendingName = file.name;
      } else {
        pendingImage = await imageToDataUrl(file, 1600, 1_500_000);
        pendingName = "";
      }
      $("assistant-attach").classList.add("has-photo");
      input.placeholder = `${pendingName ? "PDF" : "Foto"} anexado. Escreva algo ou envie`;
      input.focus();
    } catch {
      bubble("Não consegui abrir esse arquivo.");
    }
  });

  const log = $("assistant-log");
  log.addEventListener("click", (e) => {
    const ask = e.target.closest("[data-ask]")?.dataset.ask;
    if (ask) (input.value = ask), $("assistant-form").requestSubmit();
  });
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
        await undos.get(btn.dataset.undo)?.();
        undos.delete(btn.dataset.undo);
        btn.outerHTML = `<p class="text-[11px] text-slate-400 mt-2">Desfeito.</p>`;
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
