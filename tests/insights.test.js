import { describe, it, expect } from "vitest";
import {
  TIERS, achievements, profileLevel, buildStatement, calendarEvents, dedupeImport, detectSubscriptions, guessCategory, monthCompare, monthlyScore,
  parseCsvStatement, parseOfx, rule503020, spendingAnomalies, yearReport,
} from "../public/js/insights.js";
import { answerQuestion, isQuestion, parseEntries } from "../public/js/assistant.js";

const tx = (date, amount, type, category, description = category) => ({ date, amount, type, category, description });
const TODAY = "2026-11-30"; // segunda-feira

describe("assistente: texto → transações", () => {
  it("compra no mercado com itens que somam o total vira um lançamento por item", () => {
    expect(parseEntries("Fiz uma compra ontem no mercado de 50 reais, nela foi 20 reais em carne de gado e 30 reais em carne de frango", TODAY)).toEqual([
      { description: "Carne de gado (Mercado)", amount: 20, type: "expense", category: "Alimentação", date: "2026-11-29" },
      { description: "Carne de frango (Mercado)", amount: 30, type: "expense", category: "Alimentação", date: "2026-11-29" },
    ]);
  });

  it("salário recebido hoje vira receita na categoria Salário", () => {
    expect(parseEntries("hoje recebi meu salario de 1500 reais", TODAY)).toEqual([{ description: "Salário", amount: 1500, type: "income", category: "Salário", date: TODAY }]);
  });

  it("itens que não fecham o total ganham o resto como 'outros itens'", () => {
    const r = parseEntries("mercado 100, sendo 40 de carne", TODAY);
    expect(r.map((t) => [t.description, t.amount])).toEqual([["Carne (Mercado)", 40], ["Mercado (outros itens)", 60]]);
  });

  it("entende valores e datas variadas", () => {
    expect(parseEntries("gastei 20 com uber e 15 com lanche na sexta", TODAY).map((t) => [t.description, t.amount, t.category, t.date])).toEqual([
      ["Uber", 20, "Transporte", "2026-11-27"],
      ["Lanche", 15, "Alimentação", "2026-11-27"],
    ]);
    expect(parseEntries("fui na farmácia dia 12 e gastei R$ 1.234,56", TODAY)[0]).toMatchObject({ amount: 1234.56, category: "Saúde", date: "2026-11-12" });
    expect(parseEntries("recebi 2 mil de freela", TODAY)[0]).toMatchObject({ amount: 2000, type: "income", category: "Freelance" });
    expect(parseEntries("paguei a conta de luz de 180 em 05/11", TODAY)[0]).toMatchObject({ description: "Conta de luz", category: "Moradia", date: "2026-11-05" });
  });

  it("número que não é dinheiro (quantidade, dia, parcelas) é ignorado", () => {
    expect(parseEntries("comprei 3 pães por 6 reais", TODAY).map((t) => t.amount)).toEqual([6]);
    expect(parseEntries("oi tudo bem", TODAY)).toEqual([]);
  });

  it("responde perguntas com os dados do app", () => {
    const list = [tx("2026-11-30", 100, "expense", "Alimentação", "Mercado"), tx("2026-11-29", 20, "expense", "Transporte", "Uber"), tx("2026-11-05", 3000, "income", "Salário")];
    const fmt = (v) => v.toFixed(2);
    expect(isQuestion("quanto gastei esse mês?")).toBe(true);
    expect(answerQuestion("quanto gastei esse mês?", list, TODAY, fmt)).toContain("120.00");
    expect(answerQuestion("quanto gastei com mercado?", list, TODAY, fmt)).toContain("100.00");
    expect(answerQuestion("qual meu saldo?", list, TODAY, fmt)).toContain("Sobrou 2880.00");
  });
});

describe("extrato e relatórios", () => {
  const list = [
    tx("2026-10-01", 3000, "income", "Salário"),
    tx("2026-10-02", 500, "expense", "Alimentação"),
    tx("2026-11-01", 3000, "income", "Salário"),
    tx("2026-11-03", 900, "expense", "Alimentação"),
    tx("2026-11-03", 100, "expense", "Lazer"),
  ];

  it("extrato agrupa por dia com o saldo acumulado", () => {
    const s = buildStatement(list);
    expect(s.days[0]).toMatchObject({ date: "2026-11-03", net: -1000, balance: 4500 });
    expect(s.days.at(-1)).toMatchObject({ date: "2026-10-01", balance: 3000 });
    expect(buildStatement(list, { q: "lazer" }).count).toBe(1);
  });

  it("comparativo mostra a variação por categoria", () => {
    const c = monthCompare(list, "2026-11");
    expect(c.rows[0]).toMatchObject({ category: "Alimentação", cur: 900, prev: 500, diff: 400 });
    expect(c.rows.find((r) => r.category === "Lazer").pct).toBeNull();
  });

  it("50/30/20 separa necessidades, desejos e o que sobrou", () => {
    expect(rule503020(list, "2026-11")).toMatchObject({ income: 3000, needs: 900, wants: 100, savings: 2000 });
  });

  it("relatório anual soma meses e monta o mapa de calor", () => {
    const r = yearReport(list, "2026");
    expect(r).toMatchObject({ income: 6000, expense: 1500, activeMonths: 2 });
    expect(r.heat["Alimentação"][10]).toBe(900);
    expect(r.best.month).toBe("2026-10");
  });

  it("gasto fora do padrão precisa de histórico e passar 30% da média", () => {
    const hist = [8, 9, 10].map((m) => tx(`2026-${String(m).padStart(2, "0")}-05`, 300, "expense", "Alimentação"));
    expect(spendingAnomalies([...hist, tx("2026-11-05", 600, "expense", "Alimentação")], "2026-11")[0]).toMatchObject({ category: "Alimentação", avg: 300 });
    expect(spendingAnomalies([...hist, tx("2026-11-05", 350, "expense", "Alimentação")], "2026-11")).toEqual([]);
  });

  it("assinaturas: mesma descrição em 3 meses com valor parecido", () => {
    const subs = detectSubscriptions(["08", "09", "10", "11"].map((m) => tx(`2026-${m}-10`, 55.9, "expense", "Lazer", "Netflix")), TODAY);
    expect(subs[0]).toMatchObject({ name: "Netflix", months: 4, avg: 55.9, stopped: false });
    expect(detectSubscriptions([tx("2026-11-10", 50, "expense", "Lazer", "Cinema")], TODAY)).toEqual([]);
  });

  it("score e conquistas", () => {
    const s = monthlyScore(list, "2026-11");
    expect(s.score).toBeGreaterThan(80);
    const a = achievements(list, TODAY);
    expect(a.find((x) => x.id === "first").done).toBe(true);
    expect(a.find((x) => x.id === "saver").done).toBe(true);
    expect(a.find((x) => x.id === "year").done).toBe(false);
    expect(a.length).toBeGreaterThanOrEqual(40);
    expect(new Set(a.map((x) => x.id)).size).toBe(a.length);
  });

  it("conquistas usam o app inteiro e somam XP para o nível", () => {
    const extra = {
      investments: [
        { ticker: "MXRF11", category: "FIIs", quantity: 1000, avgPrice: 10, currentPrice: 10.5 },
        { ticker: "BTC", category: "Criptomoedas", quantity: 0.01, avgPrice: 500000, currentPrice: 520000 },
      ],
      dividends: [{ ticker: "MXRF11", amount: 1200, date: "2026-10-15" }],
      goals: [{ name: "Viagem", targetAmount: 1000, currentAmount: 1000 }],
      budgets: [{ category: "Lazer", monthlyLimit: 300 }],
    };
    const a = achievements(list, TODAY, extra);
    const done = (id) => a.find((x) => x.id === id).done;
    expect(["invest1", "crypto", "p10k", "div1", "div1k", "goal1", "goaldone", "budget"].every(done)).toBe(true);
    expect(done("p100k")).toBe(false);
    const lv = profileLevel(a);
    expect(lv.xp).toBe(a.filter((x) => x.done).reduce((s, x) => s + TIERS[x.tier].xp, 0));
    expect(lv.level).toBeGreaterThan(1);
    expect(profileLevel([])).toMatchObject({ level: 1, title: "Iniciante", xp: 0, next: 40 });
  });

  it("calendário junta transações, contas, recorrências e proventos", () => {
    const ev = calendarEvents(
      {
        transactions: [tx("2026-12-01", 10, "expense", "Lazer")],
        bills: [{ description: "Luz", amount: 150, dueDate: "2026-12-10", paid: false }],
        recurrences: [{ description: "Aluguel", amount: 1200, type: "expense", dayOfMonth: 31, lastGeneratedMonth: "2026-11" }],
        dividends: [{ ticker: "MXRF11", type: "Rendimento", amount: 12, date: "2026-12-15" }],
      },
      "2026-12"
    );
    expect(Object.keys(ev).sort()).toEqual(["2026-12-01", "2026-12-10", "2026-12-15", "2026-12-31"]);
    expect(ev["2026-12-31"][0]).toMatchObject({ kind: "recurrence", done: false });
  });
});

describe("importar extrato", () => {
  it("OFX", () => {
    const ofx = `<OFX><BANKTRANLIST><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261105120000[-3:BRT]<TRNAMT>-45.90<MEMO>IFOOD *RESTAURANTE</STMTTRN><STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261101<TRNAMT>3000.00<MEMO>SALARIO EMPRESA</STMTTRN></BANKTRANLIST></OFX>`;
    expect(parseOfx(ofx)).toEqual([
      { date: "2026-11-05", amount: 45.9, type: "expense", description: "IFOOD *RESTAURANTE", category: "Alimentação" },
      { date: "2026-11-01", amount: 3000, type: "income", description: "SALARIO EMPRESA", category: "Salário" },
    ]);
  });

  it("CSV do Nubank (conta e cartão) e sem duplicar o que já existe", () => {
    const conta = parseCsvStatement("Data,Valor,Identificador,Descrição\n05/11/2026,-25.50,abc,Uber *Trip\n06/11/2026,1500.00,def,Transferência recebida");
    expect(conta.map((r) => [r.date, r.amount, r.type, r.category])).toEqual([["2026-11-05", 25.5, "expense", "Transporte"], ["2026-11-06", 1500, "income", "Outros"]]);
    const cartao = parseCsvStatement("date,title,amount\n2026-11-07,Netflix,55.90");
    expect(cartao[0]).toMatchObject({ type: "expense", amount: 55.9, category: "Lazer" });
    expect(dedupeImport(conta, [{ date: "2026-11-05", amount: 25.5, description: "uber *trip" }])).toHaveLength(1);
    expect(parseCsvStatement("Data;Valor;Histórico\n05/11/2026;-1.234,56;Aluguel")[0]).toMatchObject({ amount: 1234.56, category: "Moradia" });
  });

  it("categoria pela descrição", () => {
    expect(guessCategory("Posto Shell gasolina")).toBe("Transporte");
    expect(guessCategory("Dividendos MXRF11", "income")).toBe("Investimentos");
    expect(guessCategory("abc")).toBe("Outros");
  });
});
