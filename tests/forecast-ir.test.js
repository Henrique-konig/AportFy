import { describe, it, expect } from "vitest";
import { forecastLowPoint, projectMonthBalance, projectNextMonth } from "../public/js/calc.js";
import { irReport, irToCsv, positionAt } from "../public/js/ir.js";
import { monthlySummaryReminder } from "../public/js/insights.js";
import assistente from "../pages/api/assistente.js";

const tx = (date, amount, type, category = "Outros", description = category) => ({ date, amount, type, category, description });

describe("previsão de saldo", () => {
  const today = "2026-11-10";
  it("acha o dia em que o saldo do mês fica negativo e o ponto mais baixo", () => {
    const proj = projectMonthBalance({
      today,
      transactions: [tx("2026-11-05", 3000, "income"), tx("2026-11-06", 1000, "expense")],
      recurrences: [{ description: "Aluguel", amount: 2500, type: "expense", dayOfMonth: 20 }, { description: "Freela", amount: 800, type: "income", dayOfMonth: 25 }],
      bills: [{ description: "Luz", amount: 200, dueDate: "2026-11-15", paid: false }],
    });
    const f = forecastLowPoint(proj, today);
    expect(f.negative).toEqual({ date: "2026-11-20", balance: -700 });
    expect(f.low).toEqual({ date: "2026-11-20", balance: -700 });
  });

  it("mês que vem: receita (recorrente ou média), fixas, cartões e variáveis", () => {
    const list = [["08", 4000, 2500], ["09", 4000, 2700], ["10", 4000, 2600]].flatMap(([m, inc, exp]) => [tx(`2026-${m}-05`, inc, "income"), tx(`2026-${m}-10`, exp, "expense")]);
    const r = projectNextMonth({
      today,
      transactions: list,
      recurrences: [{ amount: 1200, type: "expense", dayOfMonth: 5 }],
      bills: [{ amount: 150, dueDate: "2026-12-10", paid: false }],
      invoices: [{ total: 400, dueDate: "2026-12-08", paid: false }],
    });
    expect(r).toMatchObject({ month: "2026-12", income: 4000, fixed: 1350, cards: 400, variable: 850, expense: 2600, projected: 1400 });
  });
});

describe("informe de IR", () => {
  const inv = {
    ticker: "MXRF11",
    category: "FIIs",
    purchases: [{ date: "2024-03-01", quantity: 100, price: 10 }, { date: "2025-06-01", quantity: 100, price: 11 }],
    sales: [{ date: "2025-09-01", quantity: 50, price: 12, avgPrice: 10.5 }],
  };

  it("custo de aquisição pelo preço médio; venda tira cotas sem mudar o médio", () => {
    expect(positionAt(inv, "2024-12-31")).toMatchObject({ qty: 100, cost: 1000 });
    expect(positionAt(inv, "2025-12-31")).toMatchObject({ qty: 150, cost: 1575 });
  });

  it("monta bens e direitos, isentos, JCP e vendas do ano", () => {
    const r = irReport({
      investments: [inv],
      dividends: [{ ticker: "MXRF11", type: "Rendimento", amount: 15.5, date: "2025-02-14" }, { ticker: "ITSA4", type: "JCP", amount: 8.5, date: "2025-05-02" }, { ticker: "MXRF11", type: "Rendimento", amount: 9, date: "2024-12-14" }],
      year: 2025,
    });
    expect(r.assets[0]).toMatchObject({ group: "07", code: "03", costPrev: 1000, cost: 1575 });
    expect(r.assets[0].text).toContain("150 cotas de MXRF11");
    expect(r.totals).toMatchObject({ exempt: 15.5, exclusive: 8.5, sold: 600, result: 75 });
    expect(irToCsv(r)).toContain("07;03;MXRF11");
  });
});

describe("resumo mensal (notificação do dia 1º)", () => {
  it("resume o mês que acabou", () => {
    const r = monthlySummaryReminder([tx("2026-10-05", 3000, "income", "Salário"), tx("2026-10-08", 1000, "expense", "Alimentação")], "2026-11-01");
    expect(r).toMatchObject({ tag: "month-2026-10", title: "Seu outubro em números", view: "reports" });
    expect(r.body).toContain("sobrou R$ 2.000,00");
    expect(r.body).toContain("Alimentação (100%)");
    expect(monthlySummaryReminder([], "2026-11-01")).toBeNull();
  });
});

describe("api/assistente", () => {
  const call = async (req) => {
    const res = { code: 0, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
    await assistente(req, res);
    return res;
  };
  it("GET diz qual IA está ligada; sem nenhuma chave, POST responde 503 (o app usa o modo local)", async () => {
    expect((await call({ method: "PUT", headers: {} })).code).toBe(405);
    const keys = ["GEMINI_API_KEY", "GROQ_API_KEY"].map((k) => [k, process.env[k]]);
    keys.forEach(([k]) => delete process.env[k]);
    const prevA = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    expect((await call({ method: "GET", headers: {} })).body).toEqual({ ai: null });
    process.env.GROQ_API_KEY = "teste";
    expect((await call({ method: "GET", headers: {} })).body).toEqual({ ai: "free" });
    delete process.env.GROQ_API_KEY;
    if (prevA) process.env.ANTHROPIC_API_KEY = prevA;
    keys.forEach(([k, v]) => v && (process.env[k] = v));
    const prev = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    expect((await call({ method: "POST", headers: {}, body: { text: "oi" } })).code).toBe(503);
    if (prev) process.env.ANTHROPIC_API_KEY = prev;
  });
  it("com a chave, exige login", async () => {
    process.env.ANTHROPIC_API_KEY = "teste";
    process.env.FIREBASE_SERVICE_ACCOUNT ||= "";
    const res = await call({ method: "POST", headers: { authorization: "Bearer invalido" }, body: { text: "oi" } });
    delete process.env.ANTHROPIC_API_KEY;
    expect(res.code).toBe(401);
  });
});

describe("assistente: ações da IA", async () => {
  const { cleanActions } = await import("../pages/api/assistente.js");
  it("mantém só ações completas e normaliza categoria, valores e ticker", () => {
    const out = cleanActions(
      [
        { kind: "bill", description: "Internet", amount: 120, category: "Moradia", date: "2026-12-10", repeat: "monthly" },
        { kind: "card_purchase", ref: "Nubank", description: "Celular", amount: 2400, category: "Xyz", date: "2026-11-30", installments: 12 },
        { kind: "investment_buy", ticker: "mxrf11", category: "FIIs", quantity: 10, price: 10.5, date: "2026-11-30" },
        { kind: "goal_deposit", ref: "Viagem", amount: 200 },
        { kind: "transaction", description: "", amount: 10, date: "2026-11-30" },
        { kind: "hack" },
      ],
      ["Moradia", "Outros"]
    );
    expect(out.map((a) => a.kind)).toEqual(["bill", "card_purchase", "investment_buy", "goal_deposit"]);
    expect(out[1]).toMatchObject({ category: "Outros", installments: 12 });
    expect(out[2].ticker).toBe("MXRF11");
  });
});
