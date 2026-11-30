import { describe, it, expect } from "vitest";
import { answerMarket, isMarketQuestion, tickersIn } from "../public/js/assistant-market.js";
import { answerQuestion } from "../public/js/assistant.js";

const TODAY = "2026-11-20";
const fmt = (v) => `R$ ${v.toFixed(2).replace(".", ",")}`;
const closes = Array.from({ length: 250 }, (_, i) => [`2025-${String(1 + Math.floor(i / 21)).padStart(2, "0")}-01`, 8 + i * 0.004]);
closes.push(["2026-11-19", 9]);
const fetchers = {
  asset: async (t) => (t === "VGIA11" ? { name: "Valora CRA", price: 9.09, closes } : null),
  fundamentals: async () => ({ fiis: [{ ticker: "VGIA11", dy: 14.2, pvp: 0.95, segmento: "Títulos e Val. Mob.", vacancia: null }], acoes: [] }),
  dividends: async () => ({ dividends: [{ rate: 0.11, paymentDate: "2026-11-14" }, { rate: 0.12, paymentDate: "2026-10-14" }, { rate: 0.11, paymentDate: "2026-12-15" }] }),
  crypto: async () => ({ prices: { BTC: 520000 } }),
  overview: async () => ({
    taxas: { selic: 15, cdi: 14.9, ipca: 4.7 },
    indices: { ibov: { price: 150000, prev: 148500 }, ifix: { price: 3500, prev: 3510 } },
    acoes: { up: [{ ticker: "AAAA3", change: 5.2 }], down: [{ ticker: "BBBB4", change: -3.1 }] },
    tesouro: [{ nome: "Tesouro IPCA+ 2035", tipo: "ipca", taxa: 7.1, minimo: 35 }],
  }),
};
const ctx = { today: TODAY, data: { investments: [{ ticker: "VGIA11", quantity: 100, avgPrice: 9 }] }, fmt, fetchers };

describe("assistente: perguntas de mercado", () => {
  it("separa pergunta de mercado de pedido para lançar", () => {
    expect(isMarketQuestion("você consegue me falar quanto está o preço da cota do VGIA11?")).toBe(true);
    expect(isMarketQuestion("qual a selic?")).toBe(true);
    expect(isMarketQuestion("comprei 10 VGIA11 a 9")).toBe(false);
    expect(isMarketQuestion("recebi 35 de dividendos de MXRF11")).toBe(false);
    expect(isMarketQuestion("quanto gastei no mercado hoje?")).toBe(false);
    expect(tickersIn("compare PETR4 e vale3 e bitcoin").map((x) => x.t)).toEqual(["PETR4", "VALE3", "BTC"]);
  });

  it("cotação completa do FII com indicadores, proventos e posição", async () => {
    const a = await answerMarket("quanto está o preço da cota do VGIA11?", ctx);
    expect(a).toContain("VGIA11 — Valora CRA");
    expect(a).toContain("Cotação: R$ 9,09 (+1,0% hoje)");
    expect(a).toContain("DY 12m: 14,2% · P/VP 0,95");
    expect(a).toContain("Último provento: R$ 0,11 por cota, pago em 14/11/2026");
    expect(a).toContain("Próximo: R$ 0,11 em 15/12/2026");
    expect(a).toContain("Na sua carteira: 100 cotas, preço médio R$ 9,00 → R$ 909,00 (+1,0%)");
  });

  it("cripto, taxas, Tesouro, mercado do dia e aviso de não recomendação", async () => {
    expect(await answerMarket("quanto está o bitcoin?", ctx)).toBe("BTC: R$ 520000,00");
    expect(await answerMarket("qual a selic e o ipca?", ctx)).toBe("Selic: 15,0% a.a. · CDI: 14,9% a.a. · IPCA 12 meses: 4,7%");
    expect(await answerMarket("taxas do tesouro", ctx)).toContain("Tesouro IPCA+ 2035: IPCA + 7,1% (mín. R$ 35,00)");
    const m = await answerMarket("como está o mercado hoje?", ctx);
    expect(m).toContain("Ibovespa: 150000 pts (+1,0%)");
    expect(m).toContain("Maiores altas (ações): AAAA3 +5,2%");
    expect(await answerMarket("vale a pena comprar VGIA11?", ctx)).toContain("Não faço recomendação");
  });

  it("falha na consulta vira aviso, não erro", async () => {
    expect(await answerMarket("cotação do XPTO11", ctx)).toContain("não consegui consultar");
  });

  it("pergunta que não é sobre gasto não responde 'você gastou'", () => {
    expect(answerQuestion("qual a capital da França?", { transactions: [] }, TODAY)).toBeNull();
    expect(answerQuestion("quanto gastei esse mês?", { transactions: [] }, TODAY)).toContain("Você gastou");
  });
});
