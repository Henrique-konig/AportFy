// =========================================================
// AportFy — assistant-portfolio.js
// Perguntas sobre a carteira no modo grátis: recomendações, onde aportar, melhores e
// piores ativos, alocação, renda passiva, risco e rentabilidade. Tudo calculado no aparelho,
// com base nas metas que o próprio usuário definiu (educativo, não indica ativos).
// =========================================================

import { analyzePortfolioHealth, getInvestmentPurchases, shiftMonth, suggestContribution, DEFAULT_PORTFOLIO_SETTINGS } from "./calc.js";

const num = (v) => Number(v) || 0;
const cents = (v) => Math.round(v * 100) / 100;
const pct = (v) => `${v >= 0 && v !== 0 ? "+" : ""}${v.toFixed(1).replace(".", ",")}%`;
const p1 = (v) => `${v.toFixed(1).replace(".", ",")}%`;
const NOTE = "\n\n(Análise educativa com base nas suas metas da aba Saúde da Carteira, não é recomendação de compra ou venda.)";

/** Posições com cotação (sem cotação usa o preço médio) e resultado. */
const positions = (list) =>
  list.map((i) => {
    const qty = num(i.quantity), avg = num(i.avgPrice), cur = num(i.currentPrice) || avg;
    return { ...i, currentPrice: cur, value: qty * cur, cost: qty * avg, result: avg ? ((cur - avg) / avg) * 100 : 0 };
  });

const INTENTS = [
  ["best", /\b(melhor(es)?|mais (rendeu|rende|lucro|valorizou|subiu)|maior(es)? (lucro|alta|ganho)|lucrando|no lucro|ganhando)\b/],
  ["worst", /\b(pior(es)?|menos rendeu|prejuizo|perdendo|caindo|no vermelho|desvaloriz\w*|maior(es)? (queda|perda))\b/],
  ["contribute", /\b(onde|em que|no que|qual|quais)\b.*\b(aport\w*|investir|colocar|botar|comprar)\b|\baport(ar|e)\b|\bdividir\b.*\b(aporte|dinheiro)\b/],
  ["income", /\b(renda passiva|dividend yield|\bdy\b|yield|quanto recebo|quanto rende por mes|rende por mes|proventos? por mes|renda mensal)\b/],
  ["allocation", /\b(aloca\w*|distribui\w*|diversifica\w*|divisao|categorias?|balancea\w*|rebalance\w*|equilibr\w*|proporcao)\b/],
  ["risk", /\b(risco|arriscad\w*|concentra\w*|segura|seguranca|exposi\w*)\b/],
  ["health", /\b(saude|nota|score|diagnostico|avali\w*|analis\w*|como (esta|ta|vai)|o que acha)\b/],
  ["advice", /\b(recomend\w*|dica\w*|sugest\w*|sugir\w*|conselh\w*|melhorar|ajuda|ajude|ajudar|otimiz\w*|o que (devo|fazer|faço|faco))\b/],
  ["return", /\b(rend(eu|imento|endo)|rentabilidade|resultado|lucro|valoriz\w*|quanto (tenho|vale|ganhei|perdi))\b/],
];

/** Intenção da pergunta (texto já sem acento e minúsculo), ou null. */
export function portfolioIntent(s) {
  if (!/\b(carteira|investiment\w*|invest\w*|ativos?|acoes|fiis?|patrimonio|aport\w*|posic\w*|renda passiva|dividend yield|rebalance\w*)\b/.test(s)) return null;
  return INTENTS.find(([, re]) => re.test(s))?.[0] || "summary";
}

/** Valor citado ("aportar 1000", "R$ 1.500,50"), ou 0. */
function amountIn(s) {
  const m = s.match(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?\s*(mil|k)?\b/);
  if (!m) return 0;
  const v = Number(`${m[1].replace(/\./g, "")}.${m[2] || 0}`);
  return m[3] ? v * 1000 : v;
}

/** Aporte médio dos últimos 6 meses (compras registradas), para sugerir sem valor informado. */
function avgContribution(list, today) {
  const since = `${shiftMonth(today.slice(0, 7), -6)}-01`;
  const total = list.flatMap(getInvestmentPurchases).filter((p) => p.date >= since && p.date <= today).reduce((a, p) => a + num(p.quantity) * num(p.price), 0);
  return cents(total / 6);
}

/**
 * Responde perguntas sobre a carteira. `s` = texto sem acento e minúsculo.
 * @returns {string|null}
 */
export function answerPortfolio(s, data, today, fmt) {
  const intent = portfolioIntent(s);
  if (!intent || !data.investments) return null;
  const list = positions(data.investments.filter((i) => num(i.quantity) > 0));
  if (!list.length) return "Você ainda não tem investimentos cadastrados. Cadastre em Investimentos (ou diga \"comprei 10 PETR4 a 38\") e eu analiso.";
  const settings = { ...DEFAULT_PORTFOLIO_SETTINGS, ...(data.portfolioSettings?.targets ? data.portfolioSettings : {}) };
  const own = Boolean(data.portfolioSettings?.targets);
  const h = analyzePortfolioHealth(list, data.dividends || [], settings, today);
  const total = list.reduce((a, i) => a + i.value, 0);
  const cost = list.reduce((a, i) => a + i.cost, 0);
  const byResult = [...list].sort((a, b) => b.result - a.result);
  const line = (i) => `• ${i.ticker}: ${pct(i.result)} (${fmt(cents(i.value - i.cost))})`;
  const targetsNote = own ? "" : "\n(Usei o perfil Moderado como referência. Defina suas metas em Saúde da Carteira para eu ajustar.)";

  const contribute = (amount) => {
    const plan = suggestContribution(h, settings.targets, amount);
    if (!plan.length) return null;
    const heavy = new Set(h.byAsset.filter((a) => a.pct > settings.maxAssetPct).map((a) => a.ticker));
    const pick = (cat) => list.filter((i) => (i.category || "Outros") === cat && !heavy.has(i.ticker)).sort((a, b) => a.value - b.value).slice(0, 2).map((i) => i.ticker);
    return plan.map((p) => {
      const t = pick(p.category);
      return `• ${p.category}: ${fmt(p.amount)}${t.length ? ` (você já tem ${t.join(", ")})` : ""}`;
    });
  };

  if (intent === "contribute") {
    const amount = amountIn(s) || avgContribution(list, today) || 1000;
    const rows = contribute(amount);
    if (!rows) return "Defina suas metas de alocação em Saúde da Carteira para eu sugerir como dividir o aporte.";
    const heavy = h.byAsset.filter((a) => a.pct > settings.maxAssetPct).map((a) => a.ticker);
    return `Para aproximar a carteira das metas, um aporte de ${fmt(amount)} ficaria assim:\n${rows.join("\n")}${heavy.length ? `\nEvite reforçar ${heavy.join(", ")}: já passam de ${settings.maxAssetPct}% da carteira.` : ""}${targetsNote}${NOTE}`;
  }
  if (intent === "best") return `Seus ativos que mais renderam:\n${byResult.slice(0, 5).filter((i) => i.result > 0).map(line).join("\n") || "Nenhum ativo no lucro agora."}`;
  if (intent === "worst") {
    const red = byResult.filter((i) => i.result < 0).reverse();
    return red.length
      ? `No vermelho (${red.length} de ${list.length}):\n${red.slice(0, 6).map(line).join("\n")}\nQueda de preço não é prejuízo realizado: vale rever se o motivo de ter comprado ainda vale (resultados, proventos), não só a cotação.${NOTE}`
      : "Nenhum ativo no prejuízo agora. Boa!";
  }
  if (intent === "income") {
    if (!h.income12m) return "Ainda não há proventos registrados nos últimos 12 meses. Eles entram sozinhos em Proventos para Ações e FIIs.";
    const monthly = (h.income12m * (12 / h.incomeMonths)) / 12;
    const payers = Object.entries((data.dividends || []).filter((d) => d.date > `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`).reduce((a, d) => ((a[d.ticker] = (a[d.ticker] || 0) + num(d.amount)), a), {})).sort((a, b) => b[1] - a[1]).slice(0, 3);
    return `Renda passiva: ${fmt(cents(h.income12m))} em 12 meses, ~${fmt(cents(monthly))} por mês.\nDividend yield da carteira: ${p1(h.dividendYield12m)} ao ano.\nQuem mais pagou: ${payers.map(([t, v]) => `${t} (${fmt(cents(v))})`).join(", ")}.`;
  }
  if (intent === "allocation") {
    const rows = h.byCategory.map((c) => `• ${c.category}: ${p1(c.pct)} (meta ${c.target}%)${Math.abs(c.diff) > 5 ? (c.diff > 0 ? " ↑ acima" : " ↓ abaixo") : " ✓"}`);
    return `Distribuição da carteira:\n${rows.join("\n")}\n${list.length} ativos, equivalente a ${h.effectiveAssets.toFixed(1).replace(".", ",")} ativos de mesmo peso.${targetsNote}`;
  }
  if (intent === "risk") {
    const top = h.byAsset.slice(0, 3).map((a) => `${a.ticker} ${p1(a.pct)}`);
    const conc = h.components.find((c) => c.key === "concentration");
    const risky = h.alerts.filter((a) => a.level !== "info").map((a) => `• ${a.title}`);
    return `Concentração: ${conc ? `${Math.round(conc.score)}/100` : "-"}. Maiores pesos: ${top.join(", ")} (limite: ${settings.maxAssetPct}% por ativo).\n${risky.length ? `Pontos de atenção:\n${risky.join("\n")}` : "Nenhum ativo passa do seu limite. Risco bem distribuído."}`;
  }
  if (intent === "health" || intent === "advice") {
    const status = { healthy: "saudável", attention: "pede atenção", critical: "precisa de ajustes" }[h.status];
    const tips = h.alerts.slice(0, 4).map((a) => `• ${a.title}. ${a.detail}`);
    const losers = byResult.filter((i) => i.result < -15).slice(-2).map((i) => i.ticker);
    if (losers.length) tips.push(`• ${losers.join(" e ")} caem mais de 15%: reveja os fundamentos antes de aumentar a posição.`);
    if (h.income12m && h.dividendYield12m < 4 && list.some((i) => i.category === "FIIs")) tips.push(`• Yield de ${p1(h.dividendYield12m)} ao ano está baixo para quem tem FIIs (média do mercado ~10%).`);
    if (!list.some((i) => /renda fixa|tesouro/i.test(i.category || ""))) tips.push("• Não há renda fixa nem Tesouro: uma parte segura ajuda na reserva e nas quedas da bolsa.");
    const plan = contribute(avgContribution(list, today) || 1000);
    return `Sua carteira tem nota ${h.score}/100 (${status}).\nValor ${fmt(cents(total))}, resultado ${pct(cost ? ((total - cost) / cost) * 100 : 0)}.\n\n${tips.length ? `Recomendações:\n${tips.join("\n")}` : "Tudo dentro das suas metas. Continue aportando com regularidade."}${plan ? `\n\nPróximo aporte sugerido:\n${plan.join("\n")}` : ""}${targetsNote}${NOTE}`;
  }
  const top = [...list].sort((a, b) => b.value - a.value).slice(0, 3).map((i) => `${i.ticker}: ${fmt(cents(i.value))}`);
  return `Carteira: ${fmt(cents(total))} (investido ${fmt(cents(cost))}, resultado ${fmt(cents(total - cost))}, ${pct(cost ? ((total - cost) / cost) * 100 : 0)}).\nMaiores posições: ${top.join(", ")}.\nMelhor: ${byResult[0].ticker} (${pct(byResult[0].result)}) · Pior: ${byResult.at(-1).ticker} (${pct(byResult.at(-1).result)}).\nPergunte "me dê recomendações", "onde aportar 1000?" ou "qual minha renda passiva?".`;
}
