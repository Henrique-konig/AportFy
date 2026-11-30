// =========================================================
// AportFy — assistant-commands.js
// Comandos do assistente grátis (sem IA, tudo no aparelho): entende pedidos para o app inteiro.
//   "conta de internet de 120 todo dia 10"          → conta a pagar mensal
//   "paguei a conta de luz"                         → marca a conta como paga
//   "comprei um celular de 2400 em 12x no Nubank"   → compra parcelada no cartão
//   "novo cartão Inter limite 3000 fecha dia 3 vence dia 10"
//   "criar meta Viagem de 5000 até dezembro"  ·  "coloca 200 na meta Viagem"
//   "orçamento de 800 para mercado"  ·  "recebo salário de 3000 todo dia 5"
//   "comprei 10 MXRF11 a 10,50"  ·  "vendi 5 PETR4 a 40"  ·  "recebi 35 de dividendos de MXRF11"
// O que não for comando vira transação (parseEntries). Tudo passa pela prévia antes de salvar.
// =========================================================

import { shiftMonth } from "./calc.js";
import { addDays, findAmounts, findDate, fold, parseEntries } from "./assistant.js";
import { guessCategory, norm } from "./insights.js";

const pad = (n) => String(n).padStart(2, "0");
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const toNum = (v) => Number((/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(v) ? v.replace(/\./g, "") : v).replace(",", "."));
const lastDay = (month) => new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
const dayIn = (month, day) => `${month}-${pad(Math.min(day, lastDay(month)))}`;
/** Próximo dia N a partir de hoje (este mês ou o que vem). */
const nextDay = (day, today) => (dayIn(today.slice(0, 7), day) >= today ? dayIn(today.slice(0, 7), day) : dayIn(shiftMonth(today.slice(0, 7), 1), day));

/** Apaga (com espaços, para os índices continuarem batendo) os trechos de `re` no texto dobrado e no original. */
function cut([orig, s], re) {
  for (const m of [...s.matchAll(new RegExp(re.source, "g"))]) {
    const blank = " ".repeat(m[0].length);
    orig = orig.slice(0, m.index) + blank + orig.slice(m.index + m[0].length);
    s = s.slice(0, m.index) + blank + s.slice(m.index + m[0].length);
  }
  return [orig, s];
}
const words = (s) => ` ${s.replace(/[^a-z0-9]+/g, " ")} `;
/** Item da lista cujo nome aparece no texto (o nome mais longo ganha). */
function findIn(list, key, s, strip = (x) => x) {
  const w = words(s);
  return (list || [])
    .map((x) => ({ x, n: strip(norm(x[key] || "")).trim() }))
    .filter(({ n }) => n.length >= 2 && w.includes(` ${n} `))
    .sort((a, b) => b.n.length - a.n.length)[0]?.x;
}
const DATE_WORDS = /\b(?:hoje|ontem|anteontem|dia \d{1,2}|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b/;
const firstAmount = (s) => findAmounts(s)[0]?.value || 0;
/** Original com o pedaço [i, i+len) do texto dobrado: mantém maiúsculas e acentos. */
const origPart = (orig, s, m, group) => orig.substr(m.index + m[0].indexOf(m[group]), m[group].length).trim();

const MONTHS = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
function deadline(s, today) {
  let m = s.match(/\bate (?:o fim de |o final de )?(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?: de (\d{4}))?/);
  if (m) {
    let month = `${m[2] || today.slice(0, 4)}-${pad(MONTHS.indexOf(m[1]) + 1)}`;
    if (!m[2] && month < today.slice(0, 7)) month = shiftMonth(month, 12);
    return dayIn(month, 31);
  }
  if ((m = s.match(/\bate (\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/))) return `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${pad(m[2])}-${pad(m[1])}`;
  if ((m = s.match(/\bate (\d{1,2})\/(\d{4})\b/))) return dayIn(`${m[2]}-${pad(m[1])}`, 31);
  if ((m = s.match(/\bate (?:o fim de |o final de )?(\d{4})\b/))) return `${m[1]}-12-31`;
  if ((m = s.match(/\bem (\d{1,2}) (meses|mes|anos|ano)\b/))) return dayIn(shiftMonth(today.slice(0, 7), Number(m[1]) * (/ano/.test(m[2]) ? 12 : 1)), 31);
  return null;
}
const DEADLINE = /\b(?:ate (?:o fim de |o final de )?(?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?: de \d{4})?|ate \d{1,2}\/\d{1,2}\/\d{2,4}|ate \d{1,2}\/\d{4}|ate (?:o fim de |o final de )?\d{4}|em \d{1,2} (?:meses|mes|anos|ano))\b/;

/* ---------------- Investimentos ---------------- */
const TICKER = /\b([a-z]{4}\d{1,2}|btc|eth|sol|usdt|bitcoin|ethereum)\b/;
const CRYPTO = { bitcoin: "BTC", ethereum: "ETH" };
const tickerOf = (m) => (CRYPTO[m[1]] || m[1]).toUpperCase();
const invCategory = (ticker, data) =>
  (data.investments || []).find((i) => String(i.ticker).toUpperCase() === ticker)?.category ||
  (["BTC", "ETH", "SOL", "USDT"].includes(ticker) ? "Criptomoedas" : /11$/.test(ticker) ? "FIIs" : "Ações");

function investment(orig, s, today, data) {
  const t = s.match(TICKER);
  if (!t || /\b(dividendos?|jcp|proventos?|rendimentos?)\b/.test(s)) return null;
  const sell = /\b(vendi|vender|venda|vendo)\b/.test(s);
  if (!sell && !/\b(comprei|comprar|compra|aportei|investi)\b/.test(s)) return null;
  const ticker = tickerOf(t);
  const when = findDate(s, today);
  const qtyM = s.slice(0, t.index).match(/(\d+(?:[.,]\d+)?)\s*(?:cotas?|acoes|acao|unidades?|papeis|papel)?\s*(?:de|do|da|das|dos)?\s*$/);
  const priceM = s.slice(t.index).match(/\b(?:a|por|preco de|cotacao de|pagando)\s*(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?)\s*(?:reais)?\s*(no total|ao todo|total)?/);
  let quantity = qtyM ? toNum(qtyM[1]) : 0;
  let price = priceM ? toNum(priceM[1]) : 0;
  if (priceM?.[2] && quantity) price = Math.round((price / quantity) * 100) / 100; // "por 500 no total"
  if (!quantity && price) {
    const total = s.slice(0, t.index).match(/(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?)\s*(?:reais|r\$)/);
    if (total) quantity = Math.floor((toNum(total[1]) / price) * 1e6) / 1e6; // "1000 reais de MXRF11 a 10"
  }
  if (!(quantity > 0 && price > 0)) return null;
  return { kind: sell ? "investment_sell" : "investment_buy", ticker, category: invCategory(ticker, data), quantity, price, date: when.date };
}

function dividend(orig, s, today) {
  const k = s.match(/\b(dividendos?|jcp|juros sobre capital|proventos?|rendimentos?)\b/);
  const t = s.match(TICKER);
  if (!k || !t || !/\b(recebi|caiu|cairam|ganhei|entrou|entraram|pagou|pagaram)\b/.test(s)) return null;
  const when = findDate(s, today);
  const [, rest] = cut(cut([orig, s], TICKER), DATE_WORDS);
  const amount = firstAmount(rest);
  if (!amount) return null;
  const dividendType = /jcp|juros sobre/.test(k[1]) ? "JCP" : /rendimento/.test(k[1]) ? "Rendimento" : "Dividendo";
  return { kind: "dividend", ticker: tickerOf(t), dividendType, amount, date: when.date };
}

/* ---------------- Cartões ---------------- */
function newCard(orig, s) {
  if (!/\b(novo cartao|cartao novo|(?:cadastr|cri|adicion)\w* (?:o |um |meu )?cartao)\b/.test(s)) return null;
  const name = s.match(/cartao(?: de credito)?(?: novo)?\s+(?:do |da |de )?([a-z0-9][a-z0-9 ]*?)(?=\s+(?:com|de|limite|fecha|vence|que|e)\b|[,.;]|$)/);
  const limit = s.match(/\blimite (?:de )?(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?)(\s*mil\b)?/);
  const closing = s.match(/\bfecha(?:mento)?\s*(?:e |no |todo |em )?(?:dia )?(\d{1,2})\b/);
  const due = s.match(/\bvence(?:imento)?\s*(?:no |todo |em )?(?:dia )?(\d{1,2})\b/);
  return {
    kind: "card",
    description: name ? cap(origPart(orig, s, name, 1)).slice(0, 60) : "Cartão",
    amount: limit ? toNum(limit[1]) * (limit[2] ? 1000 : 1) : 0,
    closingDay: closing ? Math.min(31, Number(closing[1])) : 1,
    dueDay: due ? Math.min(31, Number(due[1])) : 10,
  };
}

const INSTALLMENTS = /\b(?:em |de )?(\d{1,2})\s*x\b|\bem (\d{1,2}) (?:vezes|parcelas)\b|\bparcelad[oa] em (\d{1,2})\b/;
function cardPurchase(orig, s, today, data) {
  const cards = data.cards || [];
  const card = findIn(cards, "name", s) || (/\bno (?:cartao|credito)\b/.test(s) && cards.length === 1 ? cards[0] : null);
  if (!card || !/\b(comprei|compra|gastei|paguei|parcel\w*|passei)\b/.test(s)) return null;
  const inst = s.match(INSTALLMENTS);
  const installments = Math.min(72, Math.max(1, inst ? Number(inst[1] || inst[2] || inst[3]) : 1));
  let parts = cut([orig, s], INSTALLMENTS);
  parts = cut(parts, /\b(?:no|pelo|com o) (?:cartao(?: de credito)?|credito)\b|\bparcelad[oa]\b|\ba vista\b/);
  const cardWord = norm(card.name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  parts = cut(parts, new RegExp(`\\b(?:no |pelo |com o |do )?${cardWord}\\b`));
  const items = parseEntries(parts[0], today);
  return items.length ? items.map((t) => ({ kind: "card_purchase", ref: card.name, description: t.description, amount: t.amount, category: t.category, date: t.date, installments })) : null;
}

/* ---------------- Metas ---------------- */
function newGoal(orig, s, today) {
  if (!/\b(?:(?:cri|cadastr|adicion)\w*|nova|novo|abr\w*|quero (?:ter |fazer )?uma)\b[^.;]*\bmeta\b/.test(s)) return null;
  const until = deadline(s, today);
  const [o2, s2] = cut([orig, s], DEADLINE);
  const amount = findAmounts(s2)[0];
  if (!amount) return null;
  const head = s2.match(/\bmeta\s+(?:de |da |do |para |pra |chamada |com o nome |com nome |nome )?/);
  const from = head ? head.index + head[0].length : 0;
  const clean = (a, b) => o2.slice(a, b).replace(/\s+/g, " ").replace(/^(?:\s*(?:de|da|do|para|pra|no valor de|valor de|com|em|r\$|reais|juntar|guardar)\b)+/i, "").replace(/(?:\s*\b(?:de|da|do|no valor de|valor de|com|em|para|pra|r\$|reais|e)\b)+\s*$/i, "").trim();
  let name = amount.start > from ? clean(from, amount.start) : "";
  if (!name) name = clean(amount.end, s2.length).replace(/^(?:reais|r\$)\s*/i, "");
  return { kind: "goal", description: cap(name || "Nova meta").slice(0, 120), amount: amount.value, date: until };
}

function goalDeposit(orig, s, today, data) {
  const named = s.match(/\bmeta (?:da |do |de )?([a-z0-9][a-z0-9 ]{0,40}?)(?=\s*[,.!?;]|\s+(?:hoje|ontem|com|de|no valor)\b|$)/);
  const strong = /\b(guard\w*|deposit\w*|separ\w*|junt\w*|aport\w*)\b/.test(s);
  if (!(named ? strong || /\b(coloc\w*|poe|pus|bot\w*|adicion\w*|transfer\w*|mand\w*)\b/.test(s) : strong)) return null;
  const goal = findIn(data.goals, "name", s);
  if (!goal && !named) return null;
  let parts = cut([orig, s], new RegExp(`\\b${norm(goal?.name || named[1]).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`));
  parts = cut(parts, DATE_WORDS);
  const amount = firstAmount(parts[1]);
  if (!amount) return null;
  return { kind: "goal_deposit", ref: goal?.name || cap(origPart(orig, s, named, 1)), amount };
}

/* ---------------- Orçamento ---------------- */
function budget(orig, s, today, data, categories) {
  if (!/\b(orcamento|limite|teto)\b/.test(s) || /\bcartao\b/.test(s)) return null;
  const amount = firstAmount(s);
  if (!amount) return null;
  const w = words(s);
  const category = categories.find((c) => w.includes(` ${norm(c)} `)) || guessCategory(s.replace(/\b(orcamento|limite|teto)\b/g, ""), "expense");
  return { kind: "budget", category, amount };
}

/* ---------------- Contas a pagar e recorrências ---------------- */
function billPay(orig, s, today, data) {
  if (!/\b(paguei|pagar|paga|pague|quitei|quitar)\b/.test(s) || /\b(todo|mensal|vence|boleto de)\b/.test(s)) return null;
  const unpaid = (data.bills || []).filter((b) => !b.paid);
  const bill = findIn(unpaid, "description", s) || findIn(unpaid, "description", s, (n) => n.replace(/^(?:conta|boleto|fatura) (?:de |da |do )?/, ""));
  return bill ? { kind: "bill_pay", ref: bill.description, amount: null } : null;
}

const MONTHLY = /\b(?:todo (?:santo )?mes|todos os meses|mensal(?:mente)?|por mes|ao mes|todo dia \d{1,2})\b/;
function billOrRecurrence(orig, s, today) {
  const monthly = MONTHLY.test(s);
  const future = /\b(vence|vencimento|boleto|a pagar|tenho que pagar|preciso pagar|vou pagar|vai vencer)\b/.test(s);
  const inst = /\bparcel/.test(s) ? s.match(INSTALLMENTS) : null;
  if (!monthly && !future && !inst) return null;
  const day = Number(s.match(/\bdia (\d{1,2})\b/)?.[1]) || 0;
  const dm = s.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  const due = dm ? `${dm[3] ? (dm[3].length === 2 ? `20${dm[3]}` : dm[3]) : today.slice(0, 4)}-${pad(dm[2])}-${pad(dm[1])}` : day ? nextDay(day, today) : /\bamanha\b/.test(s) ? addDays(today, 1) : today;
  let parts = cut([orig, s], /\b(?:todo (?:santo )?mes|todos os meses|mensal(?:mente)?|por mes|ao mes|todo dia \d{1,2}|(?:que )?(?:vence|vencimento|vai vencer)(?: (?:no|em|dia|todo))*(?: dia)?(?: \d{1,2})?|(?:no |para o |pro |com vencimento )?dia \d{1,2}|amanha|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|parcelad[oa])\b/);
  parts = cut(parts, INSTALLMENTS);
  parts = cut(parts, /\b(?:tenho que|preciso|vou) pagar\b|\ba pagar\b/);
  const t = parseEntries(parts[0], today)[0];
  if (!t) return null;
  if (monthly && (t.type === "income" || /\b(assinatura|debito automatico|recorrente)\b/.test(s)))
    return { kind: "recurrence", description: t.description, amount: t.amount, type: t.type, category: t.category, dayOfMonth: day || Number(today.slice(8)) };
  if (t.type === "income") return null;
  return {
    kind: "bill", description: t.description, amount: t.amount, category: t.category, date: due,
    repeat: monthly ? "monthly" : inst ? "installments" : "once",
    installments: inst ? Math.min(72, Math.max(2, Number(inst[1] || inst[2] || inst[3]))) : 2,
  };
}

const COMMANDS = [investment, dividend, newCard, newGoal, goalDeposit, budget, cardPurchase, billPay, billOrRecurrence];

/** Uma frase → ações (comando) ou null (não é comando). */
export function parseCommand(text, today, data = {}, categories = []) {
  const s = fold(String(text));
  for (const fn of COMMANDS) {
    const out = fn(String(text), s, today, data, categories);
    if (out) return [].concat(out);
  }
  return null;
}

/** Texto livre → ações do app inteiro. Frase sem comando vira transação. */
export function parseLocal(text, today, data = {}, categories = []) {
  return String(text)
    .split(/\n+|(?<=[.!?;])\s+(?=[A-ZÀ-Úa-zà-ú])/)
    .flatMap((sentence) => parseCommand(sentence, today, data, categories) || parseEntries(sentence, today).map((t) => ({ kind: "transaction", ...t })));
}
