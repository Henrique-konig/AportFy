// =========================================================
// AportFy — app/assistant-actions.js
// Executa as ações confirmadas na prévia do assistente usando as mesmas regras das telas
// (contas parceladas, preço médio, venda, meta…). Cada ação devolve como desfazê-la.
// =========================================================

import { applyInvestmentSale, getInvestmentPurchases, getInvestmentSales, mergeInvestmentPurchase } from "../calc.js";
import {
  addDividend, addGoal, addInvestment, addRecurrence, addToCollection, addTransactions, addBills, deleteBudget, deleteDividend, deleteFromCollection,
  deleteGoal, deleteInvestment, deleteRecurrence, deleteTransaction, updateGoal, updateInvestment, upsertBudget,
} from "../db.js";
import { norm } from "../insights.js";
import { billHandlers, newBills } from "./bills-actions.js";
import { activeSpaceId, session } from "./session.js";

const sp = () => [session.activeMode, activeSpaceId()];
const findBy = (list, key, ref) => list.find((x) => norm(x[key]) === norm(ref)) || list.find((x) => norm(x[key]).includes(norm(ref)) || norm(ref).includes(norm(x[key])));
const payer = (t) => (session.activeMode === "couple" && t.type === "expense" ? { ...t, paidBy: session.activeUser.uid } : t);
const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));

const RUN = {
  async bill(a) {
    const ids = await addBills(...sp(), newBills({ description: a.description, amount: a.amount, category: a.category, dueDate: a.date, repeat: a.repeat, installments: a.installments }));
    return () => Promise.all(ids.map((id) => deleteFromCollection(...sp(), "bills", id)));
  },
  async bill_pay(a) {
    const bill = findBy(session.latestBills.filter((b) => !b.paid), "description", a.ref);
    if (!bill) throw new Error(`Conta "${a.ref}" não encontrada.`);
    await billHandlers.payBill(bill);
    return () => billHandlers.unpayBill({ ...bill, paid: true, ...(session.latestBills.find((b) => b.id === bill.id) || {}) });
  },
  async card(a) {
    const ref = await addToCollection(...sp(), "cards", { name: a.description, limit: a.amount || 0, closingDay: a.closingDay, dueDay: a.dueDay });
    return () => deleteFromCollection(...sp(), "cards", ref.id);
  },
  async card_purchase(a) {
    const card = findBy(session.latestCards, "name", a.ref);
    if (!card) throw new Error(`Cartão "${a.ref}" não encontrado.`);
    const ref = await addToCollection(...sp(), "cardPurchases", { cardId: card.id, description: a.description, amount: a.amount, category: a.category, installments: a.installments, purchaseDate: a.date });
    return () => deleteFromCollection(...sp(), "cardPurchases", ref.id);
  },
  async goal(a) {
    const ref = await addGoal(...sp(), { name: a.description, targetAmount: a.amount, currentAmount: 0, deadline: a.date || null });
    return () => deleteGoal(...sp(), ref.id);
  },
  async goal_deposit(a) {
    const goal = findBy(session.latestGoals, "name", a.ref);
    if (!goal) throw new Error(`Meta "${a.ref}" não encontrada.`);
    const before = Number(goal.currentAmount) || 0;
    await updateGoal(...sp(), goal.id, { currentAmount: Math.round((before + a.amount) * 100) / 100 });
    return () => updateGoal(...sp(), goal.id, { currentAmount: before });
  },
  async budget(a) {
    const prev = session.latestBudgets.find((b) => b.category === a.category);
    await upsertBudget(...sp(), a.category, a.amount);
    return () => (prev ? upsertBudget(...sp(), a.category, prev.monthlyLimit) : deleteBudget(...sp(), a.category));
  },
  async recurrence(a) {
    const ref = await addRecurrence(...sp(), pick(a, ["description", "amount", "type", "category", "dayOfMonth"]));
    return () => deleteRecurrence(...sp(), ref.id);
  },
  async investment_buy(a) {
    const existing = session.latestInvestments.find((i) => i.ticker.toUpperCase() === a.ticker);
    const purchase = { date: a.date, quantity: a.quantity, price: a.price };
    if (existing) {
      const before = pick(existing, ["quantity", "avgPrice", "purchaseDate", "category", "purchases"]);
      await updateInvestment(...sp(), existing.id, { ...mergeInvestmentPurchase(existing, { ...purchase, purchaseDate: a.date }), purchases: [...getInvestmentPurchases(existing), purchase] });
      return () => updateInvestment(...sp(), existing.id, before);
    }
    const ref = await addInvestment(...sp(), { ticker: a.ticker, category: a.category, quantity: a.quantity, avgPrice: a.price, currentPrice: a.price, purchaseDate: a.date, purchases: [purchase], lastQuoteAt: null, lastQuoteError: false });
    return () => deleteInvestment(...sp(), ref.id);
  },
  async investment_sell(a) {
    const inv = session.latestInvestments.find((i) => i.ticker.toUpperCase() === a.ticker);
    if (!inv) throw new Error(`${a.ticker} não está na carteira.`);
    const before = { quantity: inv.quantity, purchases: getInvestmentPurchases(inv), sales: getInvestmentSales(inv) };
    await updateInvestment(...sp(), inv.id, applyInvestmentSale(inv, a));
    return () => updateInvestment(...sp(), inv.id, before);
  },
  async dividend(a) {
    const ref = await addDividend(...sp(), { ticker: a.ticker, type: a.dividendType, amount: a.amount, date: a.date });
    return () => deleteDividend(...sp(), ref.id);
  },
};

/**
 * Grava as ações em ordem. Transações vão num lote só. Devolve o que deu certo, os erros e um "desfazer" geral.
 * @returns {Promise<{done:number, errors:string[], undo:() => Promise}>}
 */
export async function runAssistantActions(actions) {
  const undos = [];
  const errors = [];
  let done = 0;
  const txs = actions.filter((a) => a.kind === "transaction");
  if (txs.length) {
    try {
      const ids = await addTransactions(...sp(), txs.map((t) => payer(pick(t, ["description", "amount", "type", "category", "date"]))));
      undos.push(() => Promise.all(ids.map((id) => deleteTransaction(...sp(), id))));
      done += txs.length;
    } catch (err) {
      console.error(err);
      errors.push("Erro ao lançar as transações.");
    }
  }
  for (const a of actions.filter((x) => x.kind !== "transaction")) {
    try {
      undos.push(await RUN[a.kind](a));
      done++;
    } catch (err) {
      console.error(err);
      errors.push(err.message || "Erro ao salvar.");
    }
  }
  return { done, errors, undo: () => Promise.all(undos.reverse().map((u) => u())) };
}
