import { describe, it, expect } from "vitest";
import { parseLocal } from "../public/js/assistant-commands.js";
import { answerQuestion, answerTopic } from "../public/js/assistant.js";

const TODAY = "2026-11-20";
const CATS = ["Salário", "Freelance", "Investimentos", "Alimentação", "Transporte", "Moradia", "Lazer", "Saúde", "Educação", "Outros"];
const DATA = {
  transactions: [],
  goals: [{ id: "g1", name: "Viagem", targetAmount: 5000, currentAmount: 1000 }],
  cards: [{ id: "c1", name: "Nubank" }],
  bills: [{ id: "b1", description: "Conta de luz", amount: 180, dueDate: "2026-11-25", paid: false }],
  investments: [{ ticker: "PETR4", category: "Ações", quantity: 10 }],
};
const run = (text) => parseLocal(text, TODAY, DATA, CATS);

describe("assistente grátis: comandos para o app inteiro", () => {
  it("conta mensal, parcelada e boleto único", () => {
    expect(run("conta de internet de 120 todo dia 10")).toEqual([
      { kind: "bill", description: "Conta de internet", amount: 120, category: "Moradia", date: "2026-12-10", repeat: "monthly", installments: 2 },
    ]);
    expect(run("boleto do IPVA de 900 vence dia 28")[0]).toMatchObject({ kind: "bill", amount: 900, date: "2026-11-28", repeat: "once" });
    expect(run("preciso pagar o dentista 1200 parcelado em 4x dia 5")[0]).toMatchObject({ kind: "bill", amount: 1200, repeat: "installments", installments: 4, date: "2026-12-05" });
  });

  it("pagar uma conta que já existe", () => {
    expect(run("paguei a conta de luz")).toEqual([{ kind: "bill_pay", ref: "Conta de luz", amount: null }]);
    expect(run("paguei a luz")[0]).toMatchObject({ kind: "bill_pay", ref: "Conta de luz" });
  });

  it("compra no cartão, parcelada ou à vista", () => {
    expect(run("comprei um celular de 2400 em 12x no Nubank")).toEqual([
      { kind: "card_purchase", ref: "Nubank", description: "Celular", amount: 2400, category: "Moradia", date: TODAY, installments: 12 },
    ]);
    expect(run("gastei 80 no cinema ontem no cartão")[0]).toMatchObject({ kind: "card_purchase", ref: "Nubank", amount: 80, installments: 1, date: "2026-11-19", category: "Lazer" });
  });

  it("novo cartão", () => {
    expect(run("novo cartão Inter limite 3000 fecha dia 3 vence dia 10")).toEqual([{ kind: "card", description: "Inter", amount: 3000, closingDay: 3, dueDay: 10 }]);
  });

  it("criar meta e guardar dinheiro nela", () => {
    expect(run("criar meta Carro novo de 30 mil até dezembro de 2027")).toEqual([{ kind: "goal", description: "Carro novo", amount: 30000, date: "2027-12-31" }]);
    expect(run("quero uma meta de 5000 para reserva de emergência")[0]).toMatchObject({ kind: "goal", amount: 5000, description: "Reserva de emergência", date: null });
    expect(run("coloca 200 reais na meta Viagem")).toEqual([{ kind: "goal_deposit", ref: "Viagem", amount: 200 }]);
    expect(run("guardei 150 pra viagem hoje")[0]).toMatchObject({ kind: "goal_deposit", ref: "Viagem", amount: 150 });
  });

  it("orçamento e recorrência", () => {
    expect(run("orçamento de 800 para mercado")).toEqual([{ kind: "budget", category: "Alimentação", amount: 800 }]);
    expect(run("limite de 300 em lazer")[0]).toMatchObject({ kind: "budget", category: "Lazer", amount: 300 });
    expect(run("recebo salário de 3000 todo dia 5")[0]).toMatchObject({ kind: "recurrence", type: "income", amount: 3000, category: "Salário", dayOfMonth: 5 });
    expect(run("assinatura da netflix de 55,90 todo dia 12")[0]).toMatchObject({ kind: "recurrence", type: "expense", amount: 55.9, dayOfMonth: 12 });
  });

  it("compra, venda e proventos de ativos", () => {
    expect(run("comprei 10 cotas de MXRF11 a 10,50 hoje")).toEqual([{ kind: "investment_buy", ticker: "MXRF11", category: "FIIs", quantity: 10, price: 10.5, date: TODAY }]);
    expect(run("vendi 5 PETR4 a 40 ontem")[0]).toMatchObject({ kind: "investment_sell", ticker: "PETR4", quantity: 5, price: 40, date: "2026-11-19" });
    expect(run("comprei 1000 reais de MXRF11 a 10")[0]).toMatchObject({ kind: "investment_buy", quantity: 100, price: 10 });
    expect(run("recebi 35,20 de dividendos de MXRF11")).toEqual([{ kind: "dividend", ticker: "MXRF11", dividendType: "Dividendo", amount: 35.2, date: TODAY }]);
    expect(run("caiu 12 de JCP do ITUB4 ontem")[0]).toMatchObject({ kind: "dividend", dividendType: "JCP", amount: 12, ticker: "ITUB4" });
  });

  it("o resto continua virando transação, e várias frases viram várias ações", () => {
    expect(run("gastei 35,90 no uber hoje")).toEqual([{ kind: "transaction", description: "Uber", amount: 35.9, type: "expense", category: "Transporte", date: TODAY }]);
    expect(run("hoje recebi meu salario de 1500 reais")[0]).toMatchObject({ kind: "transaction", type: "income", amount: 1500 });
    expect(run("paguei 50 no mercado").map((a) => a.kind)).toEqual(["transaction"]);
    expect(run("coloca 100 na meta Viagem. comprei 2 PETR4 a 38").map((a) => a.kind)).toEqual(["goal_deposit", "investment_buy"]);
  });
});

describe("assistente grátis: respostas novas", () => {
  const tx = [
    { type: "income", amount: 5000, category: "Salário", description: "Salário", date: "2026-11-05" },
    { type: "expense", amount: 2000, category: "Moradia", description: "Aluguel", date: "2026-11-06" },
    ...["2026-08", "2026-09", "2026-10", "2026-11"].map((m) => ({ type: "expense", amount: 39.9, category: "Lazer", description: "Spotify", date: `${m}-10` })),
  ];
  const data = { ...DATA, transactions: tx, recurrences: [], invoices: [] };
  it("score, assinaturas, previsão, dicas e quanto falta na meta", () => {
    expect(answerTopic("qual meu score", data, TODAY)).toMatch(/\/100/);
    expect(answerTopic("minhas assinaturas", data, TODAY)).toContain("Spotify");
    expect(answerQuestion("qual a previsão do mês que vem?", data, TODAY)).toMatch(/Previsão para dezembro/);
    expect(answerTopic("me dá dicas para economizar", data, TODAY)).toMatch(/Spotify|padrão/);
    expect(answerQuestion("como estão minhas metas?", data, TODAY)).toContain("faltam R$ 4000,00");
    expect(answerTopic("blablabla", data, TODAY)).toBeNull();
  });
});
