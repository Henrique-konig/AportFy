// =========================================================
// AportFy — assistant.js
// Assistente em português, sem IA externa (nada sai do aparelho):
//  - parseEntries: "fiz uma compra ontem no mercado de 50 reais, nela foi 20 em carne e 30 em frango" → transações
//  - answerQuestion: "quanto gastei com mercado esse mês?" → resposta com os números do app
// =========================================================

import { projectNextMonth, shiftMonth } from "./calc.js";
import { detectSubscriptions, guessCategory, monthlyScore, norm, rule503020, scoreLabel, spendingAnomalies } from "./insights.js";

const num = (v) => Number(v) || 0;
const cents = (v) => Math.round(v * 100) / 100;
/** Minúsculo e sem acento, com o MESMO tamanho do texto original (os índices batem com o original). */
export const fold = (s) => Array.from({ length: s.length }, (_, i) => (s[i].normalize("NFD")[0] || s[i]).toLowerCase()[0] || s[i]).join("");
const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const addDays = (iso, n) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return isoOf(d);
};
const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/* ---------------- Datas ---------------- */
const WEEKDAYS = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"];
const DATE_RULES = [
  [/\banteontem\b/, (_, today) => addDays(today, -2)],
  [/\bontem\b/, (_, today) => addDays(today, -1)],
  [/\bhoje\b/, (_, today) => today],
  [
    /\b(?:(?:no|em) )?(?:dia )?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/,
    (m, today) => `${m[3] ? (m[3].length === 2 ? `20${m[3]}` : m[3]) : today.slice(0, 4)}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`,
  ],
  [
    /\b(?:no |em )?dia (\d{1,2})\b/,
    (m, today) => {
      const day = `${today.slice(0, 8)}${m[1].padStart(2, "0")}`;
      return day > today ? `${shiftMonth(today.slice(0, 7), -1)}-${m[1].padStart(2, "0")}` : day;
    },
  ],
  [
    /\b(?:na |no |nessa |nesta |essa |esta |ultima |ultimo )?(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:[- ]feira)?(?: passad[ao])?\b/,
    (m, today) => {
      const back = (new Date(`${today}T12:00:00`).getDay() - WEEKDAYS.indexOf(m[1]) + 7) % 7;
      return addDays(today, -back);
    },
  ],
];

export function findDate(s, today) {
  for (const [re, fn] of DATE_RULES) {
    const m = s.match(re);
    if (m) {
      const date = fn(m, today);
      if (/^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(new Date(`${date}T12:00:00`).getTime())) return { date, start: m.index, end: m.index + m[0].length };
    }
  }
  return { date: today, start: -1, end: -1 };
}

/* ---------------- Valores ---------------- */
const MONEY = /(r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(\s*mil\b)?(\s*(?:reais|real|conto|contos|pila|pilas|centavos|r\$))?/g;
const MONEY_BEFORE = /\b(de|por|custou|custaram|paguei|gastei|foi|foram|deu|valor|total|recebi|ganhei|caiu|entrou|uns|umas|mais|r\$)\s*$/;
const SEPARATOR = /^\s*($|[,;.!?\n]|e\b|mais\b|em\b|com\b|de\b|do\b|da\b|no\b|na\b|pra\b|para\b|pro\b|num\b|numa\b|pelo\b|pela\b)/;

function toValue(m) {
  let v = m[2];
  if (/^\d{1,3}(\.\d{3})+/.test(v)) v = v.replace(/\./g, "");
  v = Number(v.replace(",", "."));
  if (m[3]) v *= 1000;
  if (/centavos/.test(m[4] || "")) v /= 100;
  return cents(v);
}

export function findAmounts(s) {
  return [...s.matchAll(MONEY)]
    .filter((m) => {
      const before = s.slice(0, m.index);
      const after = s.slice(m.index + m[0].length);
      if (/\bdia\s*$/.test(before) || /^\s*(x\b|%|vez|parcela)/.test(after) || /[\d/]$/.test(before)) return false;
      return !!(m[1] || m[3] || m[4] || /[.,]/.test(m[2]) || MONEY_BEFORE.test(before) || SEPARATOR.test(after));
    })
    .map((m) => ({ value: toValue(m), start: m.index, end: m.index + m[0].length }))
    .filter((a) => a.value > 0);
}

/* ---------------- Rótulos (o que foi comprado / recebido) ---------------- */
const FILLER = new Set(
  "fiz uma um umas uns compra compras comprei gastei gasto paguei pagamento pago recebi ganhei caiu entrou eu meu minha meus minhas o a os as de do da dos das no na nos nas em com foi foram nela nele sendo que por custou deu total valor mais e pra pro para la ai tambem so reais real r$ ja tive teve hoje ontem anteontem dessa desse nesse nessa quais qual dentre entre eles elas incluindo me mim agora ainda acabei acabou fui vez outra outro".split(" ")
);
const LEADING_PREP = /^\s*(em|com|de|do|da|dos|das|no|na|nos|nas|pra|pro|para|num|numa|pelo|pela)\b/;

/** Tira palavras de enchimento do começo e do fim. Devolve os índices do que sobrou dentro de [from, to). */
function trimFiller(s, from, to) {
  const words = [...s.slice(from, to).matchAll(/[a-z0-9$]+(?:[-'][a-z0-9]+)*/g)].map((w) => ({ w: w[0], start: from + w.index, end: from + w.index + w[0].length }));
  while (words.length && FILLER.has(words[0].w)) words.shift();
  while (words.length && FILLER.has(words.at(-1).w)) words.pop();
  return words.length ? { start: words[0].start, end: words.at(-1).end } : null;
}

function boundaryAfter(s, from, nextStart) {
  const rest = s.slice(from, nextStart);
  const m = rest.match(/[,;.!?\n]|\s(e|mais)\s/);
  return from + (m ? m.index : rest.length);
}

const INCOME = /\b(recebi|ganhei|caiu|entrou|recebimento|salario|freela|vendi|reembolso|rendeu|rendimento|me pagou|me pagaram|me transferiu|me mandou|me mandaram|pix recebido|dividendo)/;
const EXPENSE = /\b(paguei|gastei|comprei|compra|gasto|conta de|pagar|boleto|fatura)/;
const SPLIT_HINT = /\b(nela|nele|sendo|dos quais|das quais|incluindo|entre eles|dentre|dessa compra|desse valor|desse total)\b/;

function parseSentence(orig, today) {
  const s0 = fold(orig);
  const when = findDate(s0, today);
  const s = when.start >= 0 ? s0.slice(0, when.start) + " ".repeat(when.end - when.start) + s0.slice(when.end) : s0;
  const amounts = findAmounts(s);
  if (!amounts.length) return [];
  const type = INCOME.test(s) && !EXPENSE.test(s) ? "income" : "expense";

  let cursor = 0;
  const labeled = amounts.map((a, i) => {
    const next = amounts[i + 1]?.start ?? s.length;
    const end = boundaryAfter(s, a.end, next);
    const afterRaw = s.slice(a.end, end);
    const after = trimFiller(s, a.end, end);
    const before = trimFiller(s, Math.max(cursor, s.lastIndexOf(",", a.start) + 1, s.lastIndexOf(";", a.start) + 1), a.start);
    const useAfter = after && (LEADING_PREP.test(afterRaw) || !before);
    const pick = useAfter ? after : before || after;
    cursor = useAfter ? end : a.end;
    return { ...a, label: pick ? orig.slice(pick.start, pick.end).trim() : "" };
  });

  const [first, ...rest] = labeled;
  const restSum = cents(rest.reduce((sum, a) => sum + a.value, 0));
  const isTotal = rest.length && (Math.abs(first.value - restSum) < 0.01 || (first.value > restSum && SPLIT_HINT.test(s)));
  const merchant = isTotal ? first.label : "";
  const items = isTotal ? rest : labeled;
  if (isTotal && first.value - restSum >= 0.01) items.push({ value: cents(first.value - restSum), label: `${merchant || "Compra"} (outros itens)` });

  return items.map((a) => {
    const label = a.label || merchant;
    let category = guessCategory(label, type);
    if (category === "Outros") category = guessCategory(merchant, type);
    if (category === "Outros") category = guessCategory(orig, type);
    const sameAsCategory = norm(label) === norm(category);
    const base = !label || sameAsCategory ? category === "Outros" ? (type === "income" ? "Receita" : "Despesa") : category : capitalize(label);
    const description = merchant && a.label && a.label !== merchant && !a.label.startsWith(merchant) ? `${base} (${capitalize(merchant)})` : base;
    return { description: description.slice(0, 200), amount: a.value, type, category, date: when.date };
  });
}

/** Texto livre → transações (uma frase pode virar várias). */
export function parseEntries(text, today) {
  return String(text)
    .split(/\n+|(?<=[.!?])\s+(?=[A-ZÀ-Úa-zà-ú])/)
    .flatMap((sentence) => parseSentence(sentence, today));
}

/* ---------------- Perguntas ---------------- */
export const isQuestion = (text) => /\?\s*$/.test(text) || /^\s*(quanto|quantos|qual|quais|como|mostra|me mostra|resumo|saldo)\b/.test(fold(text));

function periodOf(s, today) {
  const month = today.slice(0, 7);
  if (/\bhoje\b/.test(s)) return { from: today, to: today, label: "hoje" };
  if (/\bontem\b/.test(s)) return { from: addDays(today, -1), to: addDays(today, -1), label: "ontem" };
  if (/\bsemana\b/.test(s)) {
    const back = (new Date(`${today}T12:00:00`).getDay() + 6) % 7;
    return /passada/.test(s)
      ? { from: addDays(today, -back - 7), to: addDays(today, -back - 1), label: "na semana passada" }
      : { from: addDays(today, -back), to: today, label: "nesta semana" };
  }
  if (/\bmes passado\b/.test(s)) {
    const m = shiftMonth(month, -1);
    return { from: `${m}-01`, to: `${m}-31`, label: "no mês passado" };
  }
  if (/\bano\b/.test(s)) return { from: `${today.slice(0, 4)}-01-01`, to: today, label: "neste ano" };
  return { from: `${month}-01`, to: `${month}-31`, label: "neste mês" };
}

/** Perguntas sobre o resto do app (carteira, metas, faturas, contas, orçamento, proventos). null = não é sobre isso. */
function answerAbout(s, data, today, fmt) {
  const list = (rows, empty) => (rows.length ? rows.join("\n") : empty);
  const pct = (v) => `${(v * 100).toFixed(1).replace(".", ",")}%`;
  const br = (d) => d.split("-").reverse().join("/");
  const tx = data.transactions || [];
  const month = today.slice(0, 7);
  const monthName = (m) => new Date(`${m}-15T12:00:00`).toLocaleDateString("pt-BR", { month: "long" });
  if (/\b(score|nota)\b/.test(s)) {
    const sc = monthlyScore(tx, month);
    if (!sc) return "Ainda não há lançamentos neste mês para calcular o score.";
    const p = sc.parts;
    return `Seu score de ${monthName(month)}: ${sc.score}/100 (${scoreLabel(sc.score)}).\n• Quanto sobrou: ${p.savings}/40\n• Necessidades até 50%: ${p.needs}/20\n• Desejos até 30%: ${p.wants}/15\n• Sem gasto fora do padrão: ${p.pattern}/15\n• Mês no azul: ${p.positive}/10`;
  }
  if (/\bassinaturas?\b/.test(s)) {
    const subs = detectSubscriptions(tx, today).filter((x) => !x.stopped);
    if (!subs.length) return "Não encontrei assinaturas (gastos que se repetem há 3 meses ou mais).";
    return `${subs.slice(0, 8).map((x) => `• ${x.name}: ${fmt(x.avg)}/mês (${fmt(x.yearly)}/ano)`).join("\n")}\nTotal: ${fmt(cents(subs.reduce((a, x) => a + x.avg, 0)))} por mês.`;
  }
  if (/\b(previsao|mes que vem|proximo mes|vou fechar|vai sobrar|fechar o mes|vai faltar)\b/.test(s)) {
    const p = projectNextMonth({ today, transactions: tx, recurrences: data.recurrences || [], bills: data.bills || [], invoices: data.invoices || [] });
    return `Previsão para ${monthName(p.month)}: entra ~${fmt(p.income)}, sai ~${fmt(p.expense)} (fixas ${fmt(p.fixed)}, cartões ${fmt(p.cards)}, dia a dia ${fmt(p.variable)}).\n${p.projected >= 0 ? "Deve sobrar" : "Pode faltar"} ${fmt(Math.abs(p.projected))}.`;
  }
  if (/\b(dicas?|economiz\w*|economia|cortar|reduzir|gastando demais|gastando muito)\b/.test(s)) {
    const tips = spendingAnomalies(tx, month).slice(0, 2).map((a) => `• ${a.category} está ${fmt(cents(a.value - a.avg))} acima da sua média (${fmt(a.avg)}).`);
    const r5 = rule503020(tx, month);
    if (r5.income && r5.pct.wants > 0.3) tips.push(`• Desejos (lazer, compras) levam ${pct(r5.pct.wants)} da renda; o ideal é até 30%.`);
    if (r5.income && r5.pct.needs > 0.5) tips.push(`• Necessidades levam ${pct(r5.pct.needs)} da renda; o ideal é até 50%.`);
    const sub = detectSubscriptions(tx, today).filter((x) => !x.stopped)[0];
    if (sub) tips.push(`• Revise a assinatura ${sub.name}: ${fmt(sub.yearly)} por ano.`);
    if (r5.income && r5.pct.savings < 0.2) tips.push(`• Tente guardar 20% da renda: ${fmt(cents(r5.income * 0.2))} por mês.`);
    return tips.length ? `Onde dá para economizar:\n${tips.join("\n")}` : "Seus gastos estão dentro do padrão este mês. Continue assim!";
  }
  if (/\b(carteira|investiment|investi|acoes|fiis?|patrimonio)/.test(s) && data.investments) {
    const inv = data.investments;
    if (!inv.length) return "Você ainda não tem investimentos cadastrados.";
    const value = (i) => num(i.quantity) * (num(i.currentPrice) || num(i.avgPrice));
    const cost = cents(inv.reduce((a, i) => a + num(i.quantity) * num(i.avgPrice), 0));
    const total = cents(inv.reduce((a, i) => a + value(i), 0));
    const top = [...inv].sort((a, b) => value(b) - value(a)).slice(0, 3).map((i) => `${i.ticker}: ${fmt(value(i))}`);
    return `Carteira: ${fmt(total)} (investido ${fmt(cost)}, resultado ${fmt(cents(total - cost))}, ${cost ? pct((total - cost) / cost) : "0%"}).\nMaiores posições: ${top.join(", ")}.`;
  }
  if (/\bmetas?\b/.test(s) && data.goals) {
    return list(data.goals.map((g) => `• ${g.name}: ${fmt(num(g.currentAmount))} de ${fmt(num(g.targetAmount))} (${num(g.targetAmount) ? pct(num(g.currentAmount) / num(g.targetAmount)) : "—"}${num(g.targetAmount) > num(g.currentAmount) ? `, faltam ${fmt(cents(num(g.targetAmount) - num(g.currentAmount)))}` : ", concluída"})${g.deadline ? ` até ${br(g.deadline)}` : ""}`), "Você ainda não tem metas.");
  }
  if (/\b(fatura|faturas|cartao|cartoes)\b/.test(s) && data.invoices) {
    return list(data.invoices.map((i) => `• ${i.cardName}: ${fmt(i.total)}, vence ${br(i.dueDate)}`), "Nenhuma fatura em aberto.");
  }
  if (/\b(boletos?|vencer|vence|vencem|vencidas?|a pagar|quais contas|minhas contas|contas do mes)\b/.test(s) && data.bills) {
    const soon = data.bills.filter((b) => !b.paid).sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 8);
    return list(soon.map((b) => `• ${br(b.dueDate)}: ${b.description}, ${fmt(num(b.amount))}${b.dueDate < today ? " (vencida)" : ""}`), "Nenhuma conta a pagar.");
  }
  if (/\b(orcamento|orcamentos|limite)/.test(s) && data.budgets) {
    const month = today.slice(0, 7);
    const spent = (c) => cents((data.transactions || []).filter((t) => t.type === "expense" && t.category === c && String(t.date).startsWith(month)).reduce((a, t) => a + num(t.amount), 0));
    return list(data.budgets.map((b) => `• ${b.category}: ${fmt(spent(b.category))} de ${fmt(num(b.monthlyLimit))}${spent(b.category) > num(b.monthlyLimit) ? " (estourou)" : ""}`), "Você ainda não tem orçamentos.");
  }
  if (/\b(proventos?|dividendos?|jcp)\b/.test(s) && data.dividends) {
    const p = periodOf(s, today);
    const got = data.dividends.filter((d) => d.date >= p.from && d.date <= p.to);
    return `Você recebeu ${fmt(cents(got.reduce((a, d) => a + num(d.amount), 0)))} em proventos ${p.label} (${got.length} pagamentos).`;
  }
  return null;
}

/** Resposta só se a mensagem for sobre um assunto conhecido (score, metas, carteira…); senão null. */
export const answerTopic = (text, data, today, fmt = (v) => `R$ ${v.toFixed(2).replace(".", ",")}`) => answerAbout(fold(text), Array.isArray(data) ? { transactions: data } : data, today, fmt);

/**
 * Resposta em texto (pode ter várias linhas) para perguntas sobre os dados.
 * `data` = { transactions, investments, goals, bills, budgets, dividends, invoices } (ou só a lista de transações).
 */
export function answerQuestion(text, data, today, fmt = (v) => `R$ ${v.toFixed(2).replace(".", ",")}`) {
  const s = fold(text);
  if (Array.isArray(data)) data = { transactions: data };
  const other = answerAbout(s, data, today, fmt);
  if (other) return other;
  const transactions = data.transactions || [];
  const p = periodOf(s, today);
  const topic = s.match(/\b(?:com|em|no|na|de)\s+(?!hoje|ontem|semana|mes|ano|esse|este|nesse|neste)([a-z0-9 ]{3,30}?)(?=\s+(?:esse|este|nesse|neste|hoje|ontem|na|no|mes|semana|ano)\b|\?|$)/)?.[1]?.trim();
  const list = transactions.filter((t) => t.date >= p.from && t.date <= p.to && (!topic || norm(t.category).startsWith(topic) || norm(t.description).includes(topic)));
  const sum = (type) => cents(list.filter((t) => t.type === type).reduce((acc, t) => acc + num(t.amount), 0));
  const about = topic ? ` com "${topic}"` : "";

  if (/\bmaior(es)? (gasto|despesa)/.test(s)) {
    const top = list.filter((t) => t.type === "expense").sort((a, b) => num(b.amount) - num(a.amount)).slice(0, 3);
    return top.length ? `Maiores gastos ${p.label}:\n${top.map((t, i) => `${i + 1}. ${t.description} — ${fmt(num(t.amount))}`).join("\n")}` : `Nenhum gasto ${p.label}.`;
  }
  if (/\b(saldo|sobrou|sobra|balanco|resumo)\b/.test(s)) {
    const inc = sum("income"), exp = sum("expense");
    return `${capitalize(p.label)}: entrou ${fmt(inc)}, saiu ${fmt(exp)}. ${inc - exp >= 0 ? "Sobrou" : "Faltou"} ${fmt(Math.abs(cents(inc - exp)))}.`;
  }
  if (/\b(recebi|ganhei|entrou|receita|recebido)/.test(s)) return `Você recebeu ${fmt(sum("income"))}${about} ${p.label}.`;
  // Só responde "quanto gastou" se a pergunta for sobre gasto (ou citar algo que existe nos lançamentos).
  if (!/\b(gast\w*|despes\w*|pague\w*|saiu|sairam|compr\w*|custou|consumi)\b/.test(s) && !(topic && list.length)) return null;
  const exp = list.filter((t) => t.type === "expense");
  const byCat = Object.entries(exp.reduce((acc, t) => ((acc[t.category] = cents((acc[t.category] || 0) + num(t.amount))), acc), {})).sort((a, b) => b[1] - a[1]);
  const detail = !topic && byCat.length ? `\nMais em: ${byCat.slice(0, 3).map(([c, v]) => `${c} (${fmt(v)})`).join(", ")}.` : "";
  return `Você gastou ${fmt(sum("expense"))}${about} ${p.label} (${exp.length} ${exp.length === 1 ? "lançamento" : "lançamentos"}).${detail}`;
}
