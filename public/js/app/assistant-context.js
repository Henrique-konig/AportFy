// =========================================================
// AportFy — app/assistant-context.js
// Resumo de TODOS os dados do espaço aberto (Pessoal ou Casal) em texto compacto,
// para a IA do assistente responder e agir sobre o app inteiro.
// =========================================================

import * as ui from "../ui.js";
import { calcBudgetSpent, splitBalance, unpaidInvoices } from "../calc.js";
import { monthlyScore } from "../insights.js";
import { session } from "./session.js";

const n = (v) => (Number(v) || 0).toFixed(2);
const today = () => new Date().toLocaleDateString("sv-SE");

/** Dados prontos (listas) para o assistente local e para montar o texto da IA. */
export function assistantData() {
  return {
    transactions: session.latestTransactions,
    investments: session.latestInvestments.filter((i) => (Number(i.quantity) || 0) > 0),
    dividends: session.latestDividends,
    goals: session.latestGoals,
    budgets: session.latestBudgets,
    bills: session.latestBills.filter((b) => !b.paid),
    cards: session.latestCards,
    invoices: unpaidInvoices(session.latestCards, session.latestPurchases, session.latestCardInvoices),
    recurrences: session.latestRecurrences,
    accounts: session.latestPortfolioSettings?.accounts || [],
    portfolioSettings: session.latestPortfolioSettings,
  };
}

export function assistantContext() {
  const d = assistantData();
  const t = today();
  const month = t.slice(0, 7);
  const sec = (title, header, rows) => `## ${title}${header ? ` (${header})` : ""}\n${rows.length ? rows.join("\n") : "(nenhum)"}`;

  const invRows = d.investments.map((i) => {
    const qty = Number(i.quantity) || 0, avg = Number(i.avgPrice) || 0, cur = Number(i.currentPrice) || avg;
    return `${i.ticker}|${i.category}|${qty}|${n(avg)}|${n(cur)}|${n(qty * cur)}|${avg ? (((cur - avg) / avg) * 100).toFixed(1) : "0"}%`;
  });
  const invested = d.investments.reduce((s, i) => s + (Number(i.quantity) || 0) * (Number(i.avgPrice) || 0), 0);
  const current = d.investments.reduce((s, i) => s + (Number(i.quantity) || 0) * (Number(i.currentPrice) || Number(i.avgPrice) || 0), 0);

  const lastYear = `${Number(t.slice(0, 4)) - 1}${t.slice(4)}`;
  const divRows = d.dividends.filter((x) => x.date >= lastYear).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 120).map((x) => `${x.date}|${x.ticker}|${x.type}|${n(x.amount)}`);
  const upcoming = (ui.getPendingUpcomingDividends?.() || []).map((x) => `${x.paymentDate}|${x.ticker}|${x.type}|${n(x.total)}`);
  const score = monthlyScore(d.transactions, month);
  const split = session.activeMode === "couple" ? splitBalance(d.transactions, session.activeUser?.uid) : null;

  return [
    `Espaço aberto: ${session.activeMode === "couple" ? "Casal" : "Pessoal"}`,
    sec("Transações recentes", "data|valor (+entrada/-saída)|categoria|descrição", d.transactions.slice(0, 300).map((x) => `${x.date}|${x.type === "income" ? "+" : "-"}${n(x.amount)}|${x.category || ""}|${String(x.description || "").slice(0, 60)}`)),
    sec("Carteira de investimentos", `ticker|categoria|quantidade|preço médio|cotação|valor atual|resultado · investido R$ ${n(invested)}, vale R$ ${n(current)}`, invRows),
    sec("Proventos recebidos (12 meses)", "data|ticker|tipo|valor", divRows),
    sec("Proventos a receber (anunciados)", "pagamento|ticker|tipo|valor", upcoming),
    sec("Metas", "nome|alvo|guardado|prazo", d.goals.map((g) => `${g.name}|${n(g.targetAmount)}|${n(g.currentAmount)}|${g.deadline || "-"}`)),
    sec("Orçamentos do mês", "categoria|limite|gasto no mês", d.budgets.map((b) => `${b.category}|${n(b.monthlyLimit)}|${n(calcBudgetSpent(b.category, d.transactions))}`)),
    sec("Contas a pagar (não pagas)", "vencimento|descrição|valor|categoria|mensal?", d.bills.sort((a, b) => a.dueDate.localeCompare(b.dueDate)).map((b) => `${b.dueDate}|${b.description}|${n(b.amount)}|${b.category}|${b.recurring ? "mensal" : "única"}`)),
    sec("Cartões", "nome|limite|fechamento|vencimento", d.cards.map((c) => `${c.name}|${n(c.limit)}|dia ${c.closingDay}|dia ${c.dueDay}`)),
    sec("Faturas em aberto", "cartão|mês|vencimento|total", d.invoices.map((i) => `${i.cardName}|${i.month}|${i.dueDate}|${n(i.total)}`)),
    sec("Recorrências", "descrição|valor|tipo|categoria|dia", d.recurrences.map((r) => `${r.description}|${n(r.amount)}|${r.type}|${r.category}|${r.dayOfMonth}`)),
    sec("Contas bancárias (patrimônio)", "nome|saldo", d.accounts.map((a) => `${a.name}|${n(a.balance)}`)),
    split ? `## Acerto do casal\nEu paguei R$ ${n(split.mine)}, o parceiro R$ ${n(split.theirs)}; ${split.owed > 0 ? `o parceiro me deve R$ ${n(split.owed)}` : split.owed < 0 ? `eu devo R$ ${n(-split.owed)}` : "está tudo acertado"}.` : "",
    score ? `## Score do mês: ${score.score}/100` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}
