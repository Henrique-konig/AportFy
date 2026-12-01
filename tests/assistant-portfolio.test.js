import { describe, expect, it } from "vitest";
import { answerPortfolio, portfolioIntent } from "../public/js/assistant-portfolio.js";
import { answerQuestion, answerTopic, fold } from "../public/js/assistant.js";

const fmt = (v) => `R$ ${v.toFixed(2).replace(".", ",")}`;
const today = "2026-12-01";
const data = {
  investments: [
    { ticker: "KNCR11", category: "FIIs", quantity: 80, avgPrice: 100, currentPrice: 95, purchases: [{ date: "2026-10-05", quantity: 80, price: 100 }] },
    { ticker: "TVRI11", category: "FIIs", quantity: 80, avgPrice: 100, currentPrice: 93 },
    { ticker: "FLCR11", category: "FIIs", quantity: 30, avgPrice: 100, currentPrice: 111 },
  ],
  dividends: [{ ticker: "KNCR11", amount: 80, date: "2026-11-10" }, { ticker: "TVRI11", amount: 70, date: "2026-10-10" }],
};
const ask = (q) => answerPortfolio(fold(q), data, today, fmt);

describe("assistente: carteira", () => {
  it("entende a intenção", () => {
    expect(portfolioIntent(fold("me ajuda ai na minha carteira, da recomendações"))).toBe("advice");
    expect(portfolioIntent(fold("onde aportar 1000 na carteira?"))).toBe("contribute");
    expect(portfolioIntent(fold("qual ativo está no prejuízo?"))).toBe("worst");
    expect(portfolioIntent(fold("quanto gastei no mercado?"))).toBeNull();
  });

  it("dá recomendações com nota, alertas e aporte", () => {
    const a = answerTopic("me ajuda ai na minha carteira, da recomendações", data, today, fmt);
    expect(a).toContain("nota");
    expect(a).toContain("Recomendações:");
    expect(a).toContain("Não há renda fixa");
    expect(a).toContain("Próximo aporte sugerido");
  });

  it("divide um aporte pelas metas", () => {
    const a = ask("onde aportar 2.000 na carteira?");
    expect(a).toContain("aporte de R$ 2000,00");
    expect(a).toMatch(/Renda Fixa: R\$/);
  });

  it("lista piores, melhores, renda e alocação", () => {
    expect(ask("quais investimentos estão no prejuízo?")).toContain("TVRI11: -7,0%");
    expect(ask("qual meu melhor ativo?")).toContain("FLCR11: +11,0%");
    expect(ask("qual minha renda passiva?")).toContain("R$ 150,00 em 12 meses");
    expect(ask("como está a alocação da carteira?")).toContain("FIIs: 100,0%");
  });

  it("resumo segue funcionando", () => {
    expect(answerQuestion("quanto rendeu minha carteira?", data, today, fmt)).toContain("Carteira:");
  });
});
