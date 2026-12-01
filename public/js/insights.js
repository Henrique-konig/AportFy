// =========================================================
// AportFy — insights.js
// Cálculos puros (sem DOM) de extrato, relatórios, assinaturas, gastos fora do padrão,
// 50/30/20, score mensal, conquistas, retrospectiva, calendário e importação de extrato.
// =========================================================

import { shiftMonth } from "./calc.js";

const num = (v) => Number(v) || 0;
const cents = (v) => Math.round(v * 100) / 100;
const signed = (t) => (t.type === "income" ? num(t.amount) : -num(t.amount));
const ym = (d) => String(d).slice(0, 7);
/** Texto sem acento e minúsculo, para comparar e buscar. */
export const norm = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const inMonth = (list, month) => list.filter((t) => ym(t.date) === month);
const totals = (list) => {
  let income = 0, expense = 0;
  list.forEach((t) => (t.type === "income" ? (income += num(t.amount)) : (expense += num(t.amount))));
  return { income: cents(income), expense: cents(expense), net: cents(income - expense) };
};
const byCategory = (list) =>
  list.filter((t) => t.type === "expense").reduce((acc, t) => ((acc[t.category || "Outros"] = cents((acc[t.category || "Outros"] || 0) + num(t.amount))), acc), {});

/* ---------------- Categorias automáticas ---------------- */
const KEYWORDS = {
  "Salário": ["salario", "holerite", "contracheque", "decimo terceiro", "13o", "ferias", "adiantamento", "vale"],
  "Freelance": ["freela", "freelance", "bico", "job", "cliente", "servico prestado"],
  "Investimentos": ["dividendo", "rendimento", "juros", "jcp", "aporte", "investi", "tesouro", "cdb", "acoes", "fii", "corretora", "cripto", "bitcoin"],
  "Alimentação": ["mercado", "supermercado", "atacad", "carne", "frango", "gado", "boi", "peixe", "pao", "paes", "padaria", "almoco", "janta", "cafe", "lanche", "ifood", "restaurante", "pizza", "hamburg", "acougue", "feira", "fruta", "verdura", "leite", "delivery", "comida", "bebida", "cerveja", "acai", "sorvete", "doce", "marmita", "rappi", "ze delivery", "hortifruti", "arroz", "feijao", "ovo"],
  "Transporte": ["uber", "99", "taxi", "gasolina", "combustivel", "etanol", "posto", "onibus", "metro", "estacionamento", "pedagio", "oficina", "mecanico", "ipva", "pneu", "passagem", "bilhete", "seguro do carro", "lavagem"],
  "Moradia": ["aluguel", "condominio", "luz", "energia", "agua", "internet", "gas", "iptu", "reforma", "movel", "moveis", "limpeza", "diarista", "faxina", "telefone", "celular", "claro", "vivo", "tim"],
  "Saúde": ["farmacia", "remedio", "medico", "consulta", "exame", "dentista", "academia", "plano de saude", "hospital", "drogaria", "psicolog", "terapia", "vacina"],
  "Educação": ["curso", "faculdade", "escola", "livro", "mensalidade", "udemy", "alura", "material escolar", "apostila", "ingles"],
  "Lazer": ["cinema", "netflix", "spotify", "disney", "prime video", "hbo", "show", "viagem", "bar", "festa", "jogo", "steam", "playstation", "xbox", "passeio", "praia", "hotel", "ingresso", "balada", "youtube premium"],
};
const INCOME_CATEGORIES = ["Salário", "Freelance", "Investimentos", "Outros"];

/** Categoria pelo texto (sem acento, por palavra). Receita só cai em categorias de receita. */
export function guessCategory(text, type = "expense") {
  const t = ` ${norm(text).replace(/[^a-z0-9 ]/g, " ")} `;
  const hit = Object.entries(KEYWORDS).find(([cat, words]) => (type === "income") === INCOME_CATEGORIES.includes(cat) && words.some((w) => t.includes(` ${w}`)));
  return hit ? hit[0] : "Outros";
}

/* ---------------- 1. Extrato ---------------- */
/**
 * Extrato por dia, do mais novo ao mais antigo. O saldo de cada dia é o acumulado de todas as transações
 * até aquele dia (os filtros só escolhem o que aparece, não mudam o saldo).
 */
export function buildStatement(transactions, { q = "", type = "all", category = "all", from = "", to = "" } = {}) {
  const sorted = [...transactions].filter((t) => t.date).sort((a, b) => a.date.localeCompare(b.date));
  const balance = {};
  let running = 0;
  sorted.forEach((t) => (balance[t.date] = cents((running += signed(t)))));
  const needle = norm(q);
  const shown = sorted.filter(
    (t) =>
      (type === "all" || t.type === type) &&
      (category === "all" || t.category === category) &&
      (!from || t.date >= from) &&
      (!to || t.date <= to) &&
      (!needle || norm(`${t.description} ${t.category} ${num(t.amount).toFixed(2).replace(".", ",")}`).includes(needle))
  );
  const days = new Map();
  [...shown].reverse().forEach((t) => {
    if (!days.has(t.date)) days.set(t.date, { date: t.date, items: [], net: 0, balance: balance[t.date] });
    const d = days.get(t.date);
    d.items.push(t);
    d.net = cents(d.net + signed(t));
  });
  return { days: [...days.values()], ...totals(shown), count: shown.length };
}

/* ---------------- 4. Comparativo com o mês anterior ---------------- */
export function monthCompare(transactions, month) {
  const prevMonth = shiftMonth(month, -1);
  const cur = byCategory(inMonth(transactions, month));
  const prev = byCategory(inMonth(transactions, prevMonth));
  const rows = [...new Set([...Object.keys(cur), ...Object.keys(prev)])]
    .map((category) => {
      const a = cur[category] || 0, b = prev[category] || 0;
      return { category, cur: a, prev: b, diff: cents(a - b), pct: b ? (a - b) / b : null };
    })
    .sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff));
  return { month, prevMonth, rows, cur: totals(inMonth(transactions, month)), prev: totals(inMonth(transactions, prevMonth)) };
}

/* ---------------- 3. Relatório anual ---------------- */
export function yearReport(transactions, year) {
  const list = transactions.filter((t) => String(t.date).startsWith(`${year}-`));
  const months = Array.from({ length: 12 }, (_, i) => {
    const m = `${year}-${String(i + 1).padStart(2, "0")}`;
    return { month: m, ...totals(inMonth(list, m)) };
  });
  const heat = {};
  list.filter((t) => t.type === "expense").forEach((t) => {
    const c = t.category || "Outros";
    heat[c] ??= Array(12).fill(0);
    heat[c][Number(t.date.slice(5, 7)) - 1] = cents(heat[c][Number(t.date.slice(5, 7)) - 1] + num(t.amount));
  });
  const active = months.filter((m) => m.income || m.expense);
  const best = active.reduce((a, m) => (!a || m.net > a.net ? m : a), null);
  const worst = active.reduce((a, m) => (!a || m.net < a.net ? m : a), null);
  const top = list.filter((t) => t.type === "expense").sort((a, b) => num(b.amount) - num(a.amount)).slice(0, 10);
  const all = totals(list);
  return { year, months, heat, top, best, worst, ...all, savingsRate: all.income ? all.net / all.income : null, activeMonths: active.length };
}

/** Anos com transação (mais novo primeiro), sempre com o ano atual. */
export const yearsWithData = (transactions, today) => [...new Set([today.slice(0, 4), ...transactions.map((t) => String(t.date).slice(0, 4))])].filter(Boolean).sort().reverse();

/* ---------------- 7. Detector de assinaturas e gastos fixos ---------------- */
const subscriptionKey = (d) => norm(d).replace(/\d+/g, "").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();

/** Despesas com a mesma descrição em 3+ meses e valor parecido (até 20% da mediana). */
export function detectSubscriptions(transactions, today) {
  const groups = {};
  transactions.filter((t) => t.type === "expense" && t.date).forEach((t) => (groups[subscriptionKey(t.description)] ||= []).push(t));
  return Object.entries(groups)
    .filter(([key]) => key.length >= 3)
    .map(([, list]) => {
      const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
      const amounts = sorted.map((t) => num(t.amount)).sort((a, b) => a - b);
      const median = amounts[Math.floor(amounts.length / 2)];
      const similar = sorted.filter((t) => Math.abs(num(t.amount) - median) <= median * 0.2);
      const months = new Set(similar.map((t) => ym(t.date)));
      const last = similar.at(-1);
      if (months.size < 3 || !last) return null;
      const avg = cents(similar.reduce((s, t) => s + num(t.amount), 0) / similar.length);
      // "Parou?" olha o último lançamento com essa descrição, de qualquer valor.
      const daysSince = Math.round((new Date(`${today}T00:00:00`) - new Date(`${sorted.at(-1).date}T00:00:00`)) / 86400000);
      return { name: last.description, category: last.category || "Outros", avg, months: months.size, yearly: cents(avg * 12), lastDate: last.date, daysSince, stopped: daysSince > 45 };
    })
    .filter(Boolean)
    .sort((a, b) => b.yearly - a.yearly);
}

/* ---------------- 8. Gastos fora do padrão ---------------- */
/** Categoria que passou 30% (e pelo menos R$ 50) da média dos 3 meses anteriores. */
export function spendingAnomalies(transactions, month) {
  const cur = byCategory(inMonth(transactions, month));
  const history = [1, 2, 3].map((i) => byCategory(inMonth(transactions, shiftMonth(month, -i))));
  return Object.entries(cur)
    .map(([category, value]) => {
      const past = history.map((h) => h[category] || 0);
      if (past.filter(Boolean).length < 2) return null;
      const avg = cents(past.reduce((s, v) => s + v, 0) / 3);
      return value > avg * 1.3 && value - avg >= 50 ? { category, value, avg, pct: avg ? (value - avg) / avg : null } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.value - b.avg - (a.value - a.avg));
}

/* ---------------- 9. Regra 50/30/20 ---------------- */
export const NEEDS = ["Moradia", "Alimentação", "Transporte", "Saúde", "Educação"];
export function rule503020(transactions, month) {
  const list = inMonth(transactions, month);
  const { income, expense } = totals(list);
  const cats = byCategory(list);
  const needs = cents(NEEDS.reduce((s, c) => s + (cats[c] || 0), 0));
  const invested = cats["Investimentos"] || 0;
  const wants = cents(expense - needs - invested);
  const savings = cents(income - needs - wants);
  const pct = (v) => (income ? v / income : 0);
  return { income, needs, wants, savings, invested, pct: { needs: pct(needs), wants: pct(wants), savings: pct(savings) } };
}

/* ---------------- 17. Score financeiro do mês ---------------- */
const clamp01 = (v) => Math.max(0, Math.min(1, v));
/** Nota 0–100: quanto sobrou (40), necessidades até 50% (20), desejos até 30% (15), sem gasto fora do padrão (15), mês no azul (10). */
export function monthlyScore(transactions, month) {
  const list = inMonth(transactions, month);
  if (!list.length) return null;
  const r = rule503020(transactions, month);
  const { income, expense } = totals(list);
  const anomalies = spendingAnomalies(transactions, month).length;
  const parts = {
    savings: income ? Math.round(clamp01((income - expense) / income / 0.2) * 40) : 0,
    needs: income ? Math.round(clamp01(1 - Math.max(0, r.pct.needs - 0.5) / 0.3) * 20) : 0,
    wants: income ? Math.round(clamp01(1 - Math.max(0, r.pct.wants - 0.3) / 0.3) * 15) : 0,
    pattern: Math.max(0, 15 - anomalies * 5),
    positive: income >= expense ? 10 : 0,
  };
  return { month, score: Object.values(parts).reduce((s, v) => s + v, 0), parts };
}

export function scoreHistory(transactions, today, n = 12) {
  return Array.from({ length: n }, (_, i) => monthlyScore(transactions, shiftMonth(today.slice(0, 7), i - n + 1))).filter(Boolean);
}

export const scoreLabel = (s) => (s >= 85 ? "Excelente" : s >= 70 ? "Muito bom" : s >= 50 ? "Bom" : s >= 30 ? "Atenção" : "Crítico");

/* ---------------- 16. Conquistas ---------------- */
const DELIVERY = /ifood|delivery|rappi|uber ?eats|ze delivery|aiqfome/;
/** Raridade de cada medalha: cor no perfil e XP para o nível. */
export const TIERS = { bronze: { name: "Bronze", xp: 10 }, prata: { name: "Prata", xp: 25 }, ouro: { name: "Ouro", xp: 50 }, lendaria: { name: "Lendária", xp: 100 } };
export const ACH_GROUPS = { controle: "Controle", economia: "Economia", investimentos: "Investimentos", metas: "Metas e planejamento" };
const LEVELS = ["Iniciante", "Aprendiz", "Organizado", "Planejador", "Estrategista", "Investidor", "Mestre das finanças", "Lenda do AportFy"];

/** Maior sequência de dias seguidos (lista de "AAAA-MM-DD" ordenada e sem repetir). */
function dayStreak(days) {
  let best = 0, cur = 0, prev = null;
  days.forEach((d) => {
    cur = prev && Math.round((new Date(`${d}T12:00:00`) - new Date(`${prev}T12:00:00`)) / 86400000) === 1 ? cur + 1 : 1;
    best = Math.max(best, cur);
    prev = d;
  });
  return best;
}

/**
 * Medalhas do perfil. `extra` traz o resto do app (investimentos, proventos, metas, orçamentos, contas,
 * cartões, recorrências); sem ele, só as de transações avançam.
 */
export function achievements(transactions, today, extra = {}) {
  const { investments = [], dividends = [], goals = [], budgets = [], bills = [], cards = [], recurrences = [] } = extra;
  const months = [...new Set(transactions.map((t) => ym(t.date)))].sort();
  const monthly = months.map((m) => ({ m, ...totals(inMonth(transactions, m)) }));
  let streak = 0, best = 0, prev = null;
  monthly.forEach((x) => {
    const positive = x.income > 0 && x.net > 0;
    streak = positive && prev && shiftMonth(prev, 1) === x.m ? streak + 1 : positive ? 1 : 0;
    prev = x.m;
    best = Math.max(best, streak);
  });
  const bestRate = Math.max(0, ...monthly.map((x) => (x.income ? x.net / x.income : 0)));
  const cut = Math.max(0, ...monthly.slice(1).map((x, i) => (monthly[i].expense && x.expense ? (monthly[i].expense - x.expense) / monthly[i].expense : 0)));
  const investMonths = new Set([
    ...transactions.filter((t) => t.type === "expense" && t.category === "Investimentos").map((t) => ym(t.date)),
    ...investments.flatMap((i) => (i.purchases || []).map((p) => ym(p.date))).filter((m) => /^\d{4}-\d{2}$/.test(m)),
  ]).size;
  const first = transactions.reduce((a, t) => (!a || t.date < a ? t.date : a), null);
  const lastDelivery = transactions.filter((t) => t.type === "expense" && DELIVERY.test(norm(t.description))).reduce((a, t) => (!a || t.date > a ? t.date : a), null);
  const daysSince = (d) => (d ? Math.round((new Date(`${today}T00:00:00`) - new Date(`${d}T00:00:00`)) / 86400000) : 0);
  const noDelivery = Math.min(daysSince(lastDelivery || first), daysSince(first));
  const bestScore = Math.max(0, ...months.map((m) => monthlyScore(transactions, m)?.score || 0));
  const days = [...new Set(transactions.map((t) => String(t.date).slice(0, 10)))].sort();
  const cats = new Set(transactions.filter((t) => t.type === "expense").map((t) => t.category)).size;
  const held = investments.filter((i) => num(i.quantity) > 0);
  const kinds = new Set(held.map((i) => i.category));
  const patrimony = held.reduce((a, i) => a + num(i.quantity) * (num(i.currentPrice) || num(i.avgPrice)), 0);
  const divTotal = dividends.reduce((a, d) => a + num(d.amount), 0);
  const divMonths = new Set(dividends.map((d) => ym(d.date))).size;
  const goalsDone = goals.filter((g) => num(g.targetAmount) > 0 && num(g.currentAmount) >= num(g.targetAmount)).length;
  const income = transactions.filter((t) => t.type === "income").reduce((a, t) => a + num(t.amount), 0);
  const streakDays = dayStreak(days);

  const badge = (id, group, tier, icon, title, desc, value, goal) => ({ id, group, tier, icon, title, desc, value: Math.min(Math.floor(value), goal), goal, done: value >= goal });
  return [
    // Controle
    badge("first", "controle", "bronze", "ph-rocket-launch", "Primeiro passo", "Lançou a primeira transação.", transactions.length, 1),
    badge("organized", "controle", "bronze", "ph-list-checks", "Organizado", "50 transações lançadas.", transactions.length, 50),
    badge("dedicated", "controle", "prata", "ph-notebook", "Dedicado", "150 transações lançadas.", transactions.length, 150),
    badge("master", "controle", "ouro", "ph-crown", "Mestre do controle", "300 transações lançadas.", transactions.length, 300),
    badge("thousand", "controle", "lendaria", "ph-infinity", "Mil lançamentos", "1.000 transações lançadas.", transactions.length, 1000),
    badge("week", "controle", "bronze", "ph-calendar-dots", "Semana completa", "Lançou algo em 7 dias seguidos.", streakDays, 7),
    badge("habit", "controle", "ouro", "ph-lightning", "Hábito de ferro", "Lançou algo em 30 dias seguidos.", streakDays, 30),
    badge("detail", "controle", "prata", "ph-tag", "Detalhista", "Gastos em 8 categorias diferentes.", cats, 8),
    badge("year", "controle", "ouro", "ph-calendar-check", "Um ano de controle", "Transações em 12 meses diferentes.", months.length, 12),
    // Economia
    badge("blue", "economia", "bronze", "ph-smiley", "No azul", "Um mês com sobra.", monthly.some((x) => x.income > 0 && x.net > 0) ? 1 : 0, 1),
    badge("streak3", "economia", "prata", "ph-fire", "Sequência de 3", "3 meses seguidos no azul.", best, 3),
    badge("streak6", "economia", "ouro", "ph-flame", "Imparável", "6 meses seguidos no azul.", best, 6),
    badge("streak12", "economia", "lendaria", "ph-sun", "Ano no azul", "12 meses seguidos no azul.", best, 12),
    badge("saver", "economia", "prata", "ph-piggy-bank", "Poupador 20%", "Guardou 20% da renda num mês.", bestRate * 100, 20),
    badge("saver40", "economia", "ouro", "ph-vault", "Cofre forte", "Guardou 40% da renda num mês.", bestRate * 100, 40),
    badge("cut", "economia", "bronze", "ph-scissors", "Tesoura afiada", "Gastou 10% menos que no mês anterior.", cut * 100, 10),
    badge("nodelivery", "economia", "prata", "ph-bowl-food", "30 dias sem delivery", "Um mês sem iFood e afins.", noDelivery, 30),
    badge("chef", "economia", "ouro", "ph-cooking-pot", "Chef de casa", "90 dias sem delivery.", noDelivery, 90),
    badge("score", "economia", "prata", "ph-medal", "Nota 80+", "Score do mês acima de 80.", bestScore, 80),
    badge("score95", "economia", "lendaria", "ph-trophy", "Nota quase perfeita", "Score do mês 95 ou mais.", bestScore, 95),
    badge("income100k", "economia", "ouro", "ph-briefcase", "Seis dígitos", "R$ 100 mil de receitas lançadas.", income, 100000),
    // Investimentos
    badge("invest1", "investimentos", "bronze", "ph-plant", "Primeira semente", "Cadastrou o primeiro investimento.", held.length, 1),
    badge("investor", "investimentos", "prata", "ph-chart-line-up", "Investidor constante", "Aportou em 6 meses diferentes.", investMonths, 6),
    badge("investor12", "investimentos", "ouro", "ph-arrows-clockwise", "Aporte sem falha", "Aportou em 12 meses diferentes.", investMonths, 12),
    badge("diverse", "investimentos", "prata", "ph-squares-four", "Diversificado", "5 ativos diferentes na carteira.", held.length, 5),
    badge("classes", "investimentos", "ouro", "ph-shapes", "Carteira completa", "3 tipos de investimento (ações, FIIs, renda fixa…).", kinds.size, 3),
    badge("crypto", "investimentos", "bronze", "ph-currency-btc", "Pioneiro cripto", "Tem criptomoeda na carteira.", kinds.has("Criptomoedas") ? 1 : 0, 1),
    badge("p10k", "investimentos", "prata", "ph-coins", "Primeiros 10 mil", "R$ 10 mil investidos.", patrimony, 10000),
    badge("p100k", "investimentos", "ouro", "ph-bank", "Cem mil", "R$ 100 mil investidos.", patrimony, 100000),
    badge("p1m", "investimentos", "lendaria", "ph-diamond", "Milionário", "R$ 1 milhão investido.", patrimony, 1000000),
    badge("div1", "investimentos", "bronze", "ph-hand-coins", "Primeiro provento", "Recebeu o primeiro dividendo ou rendimento.", dividends.length, 1),
    badge("div1k", "investimentos", "prata", "ph-money", "Mil de proventos", "R$ 1.000 em proventos recebidos.", divTotal, 1000),
    badge("passive", "investimentos", "ouro", "ph-waves", "Renda passiva", "Proventos em 12 meses diferentes.", divMonths, 12),
    badge("div10k", "investimentos", "lendaria", "ph-island", "Vivendo de renda", "R$ 10 mil em proventos recebidos.", divTotal, 10000),
    // Metas e planejamento
    badge("goal1", "metas", "bronze", "ph-target", "Sonho no papel", "Criou a primeira meta.", goals.length, 1),
    badge("goaldone", "metas", "prata", "ph-flag-checkered", "Meta batida", "Completou uma meta.", goalsDone, 1),
    badge("goals3", "metas", "ouro", "ph-mountains", "Realizador", "Completou 3 metas.", goalsDone, 3),
    badge("budget", "metas", "bronze", "ph-wallet", "Com limite", "Criou um orçamento.", budgets.length, 1),
    badge("budgets5", "metas", "prata", "ph-sliders", "Orçamento na mão", "5 orçamentos por categoria.", budgets.length, 5),
    badge("bills10", "metas", "prata", "ph-receipt", "Contas em dia", "Pagou 10 contas pelo app.", bills.filter((b) => b.paid).length, 10),
    badge("card", "metas", "bronze", "ph-credit-card", "Cartão sob controle", "Cadastrou um cartão.", cards.length, 1),
    badge("auto", "metas", "bronze", "ph-robot", "Piloto automático", "Criou uma recorrência.", recurrences.length, 1),
  ];
}

/** Nível do perfil pelo XP das medalhas: {level, title, xp, floor, next} (next null = nível máximo). */
export function profileLevel(list) {
  const xp = list.filter((a) => a.done).reduce((s, a) => s + TIERS[a.tier].xp, 0);
  const need = (n) => 20 * n * (n + 1); // 40, 120, 240, 400…
  let level = 0;
  while (level < LEVELS.length - 1 && xp >= need(level + 1)) level++;
  return { level: level + 1, title: LEVELS[level], xp, floor: need(level), next: level < LEVELS.length - 1 ? need(level + 1) : null };
}

/* ---------------- 2. Retrospectiva do mês ---------------- */
export function monthWrapped(transactions, month) {
  const list = inMonth(transactions, month);
  const t = totals(list);
  const prev = totals(inMonth(transactions, shiftMonth(month, -1)));
  const cats = Object.entries(byCategory(list)).sort((a, b) => b[1] - a[1]);
  const expenses = list.filter((x) => x.type === "expense");
  const perDay = expenses.reduce((acc, x) => ((acc[x.date] = cents((acc[x.date] || 0) + num(x.amount))), acc), {});
  const [bigDay, bigDayTotal] = Object.entries(perDay).sort((a, b) => b[1] - a[1])[0] || [];
  return {
    month,
    ...t,
    count: list.length,
    topCategories: cats.slice(0, 3).map(([name, total]) => ({ name, total, pct: t.expense ? total / t.expense : 0 })),
    topExpense: expenses.sort((a, b) => num(b.amount) - num(a.amount))[0] || null,
    bigDay: bigDay ? { date: bigDay, total: bigDayTotal } : null,
    vsPrev: prev.expense ? (t.expense - prev.expense) / prev.expense : null,
    score: monthlyScore(transactions, month),
  };
}

/** Notificação do dia 1º: resumo do mês que acabou (null se ele não teve lançamentos). */
export function monthlySummaryReminder(transactions, today) {
  const month = shiftMonth(today.slice(0, 7), -1);
  const w = monthWrapped(transactions, month);
  if (!w.count) return null;
  const brl = (v) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const name = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"][Number(month.slice(5)) - 1];
  const parts = [
    `Entrou ${brl(w.income)}, saiu ${brl(w.expense)}: ${w.net >= 0 ? "sobrou" : "faltou"} ${brl(Math.abs(w.net))}.`,
    w.topCategories[0] && `Mais em ${w.topCategories[0].name} (${Math.round(w.topCategories[0].pct * 100)}%).`,
    w.score && `Score ${w.score.score}.`,
  ];
  return { tag: `month-${month}`, title: `Seu ${name} em números`, body: parts.filter(Boolean).join(" "), view: "reports" };
}

/* ---------------- 12. Calendário financeiro ---------------- */
/**
 * Eventos do mês por dia: transações, contas a pagar, faturas, recorrências ainda não lançadas e proventos.
 * @returns {Object<string, Array<{kind:string,label:string,amount:number,type:"income"|"expense",done:boolean}>>}
 */
export function calendarEvents({ transactions = [], bills = [], recurrences = [], dividends = [], invoices = [] }, month) {
  const out = {};
  const add = (date, e) => String(date).slice(0, 7) === month && (out[date] ||= []).push({ ...e, amount: num(e.amount) });
  transactions.forEach((t) => add(t.date, { kind: "transaction", label: t.description, amount: t.amount, type: t.type, done: true }));
  bills.filter((b) => !b.paid).forEach((b) => add(b.dueDate, { kind: "bill", label: b.description, amount: b.amount, type: "expense", done: false }));
  invoices.filter((i) => !i.paid && i.total > 0).forEach((i) => add(i.dueDate, { kind: "invoice", label: i.label, amount: i.total, type: "expense", done: false }));
  recurrences
    .filter((r) => (r.lastGeneratedMonth || "") < month)
    .forEach((r) => {
      const [y, m] = month.split("-").map(Number);
      const day = Math.min(Number(r.dayOfMonth) || 1, new Date(y, m, 0).getDate());
      add(`${month}-${String(day).padStart(2, "0")}`, { kind: "recurrence", label: r.description, amount: r.amount, type: r.type, done: false });
    });
  dividends.forEach((d) => add(d.date || d.paymentDate, { kind: "dividend", label: `${d.ticker} · ${d.type || "Provento"}`, amount: d.amount ?? d.total, type: "income", done: !!d.date }));
  return out;
}

/* ---------------- 14. Importar extrato (OFX / CSV) ---------------- */
const toIso = (s) => {
  const v = String(s).trim();
  let m = v.match(/^(\d{4})-?(\d{2})-?(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) return `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
};
/** "1.234,56" | "1234.56" | "-50" → número. */
export const parseMoney = (s) => {
  let v = String(s).replace(/[R$\s]/g, "");
  if (/,\d{1,2}$/.test(v)) v = v.replace(/\./g, "").replace(",", ".");
  else v = v.replace(/,/g, "");
  return Number(v);
};
const row = (date, amount, description) => {
  const iso = toIso(date);
  const value = parseMoney(amount);
  const desc = String(description || "").trim().replace(/\s+/g, " ").slice(0, 200);
  if (!iso || !Number.isFinite(value) || value === 0 || !desc) return null;
  const type = value > 0 ? "income" : "expense";
  return { date: iso, amount: cents(Math.abs(value)), type, description: desc, category: guessCategory(desc, type) };
};

export function parseOfx(text) {
  return [...String(text).matchAll(/<STMTTRN>([\s\S]*?)(?:<\/STMTTRN>|(?=<STMTTRN>)|<\/BANKTRANLIST>)/gi)]
    .map(([, block]) => {
      const f = (tag) => block.match(new RegExp(`<${tag}>([^<\\r\\n]*)`, "i"))?.[1]?.trim() || "";
      return row(f("DTPOSTED"), f("TRNAMT"), f("MEMO") || f("NAME"));
    })
    .filter(Boolean);
}

const splitCsvLine = (line, sep) => {
  const out = [];
  let cur = "", quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (ch === sep && !quoted) (out.push(cur), (cur = ""));
    else cur += ch;
  }
  out.push(cur);
  return out.map((c) => c.trim());
};

/** CSV de banco (Nubank conta/cartão, Inter, genéricos): acha as colunas de data, valor e descrição pelo cabeçalho. */
export function parseCsvStatement(text) {
  const lines = String(text).replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const sep = (lines[0].match(/;/g) || []).length > (lines[0].match(/,/g) || []).length ? ";" : ",";
  const head = splitCsvLine(lines[0], sep).map(norm);
  const col = (...names) => head.findIndex((h) => names.some((n) => h.includes(n)));
  const iDate = col("data", "date"), iAmount = col("valor", "amount", "quantia"), iDesc = col("descri", "historico", "title", "memo", "estabelecimento", "lancamento");
  if (iDate < 0 || iAmount < 0 || iDesc < 0) return [];
  // Fatura do cartão do Nubank (date,title,amount): valor positivo é gasto.
  const invert = head.includes("title");
  return lines
    .slice(1)
    .map((l) => {
      const c = splitCsvLine(l, sep);
      const amount = parseMoney(c[iAmount]);
      return row(c[iDate], invert ? -amount : amount, c[iDesc]);
    })
    .filter(Boolean);
}

export const parseStatementFile = (name, text) => (/\.ofx$/i.test(name) || /<OFX>/i.test(text) ? parseOfx(text) : parseCsvStatement(text));

/** Tira o que já existe (mesma data, valor e descrição). */
export function dedupeImport(rows, existing) {
  const key = (t) => `${t.date}|${num(t.amount).toFixed(2)}|${norm(t.description)}`;
  const seen = new Set(existing.map(key));
  return rows.filter((r) => !seen.has(key(r)) && seen.add(key(r)));
}
