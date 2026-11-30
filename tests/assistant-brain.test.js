import { describe, it, expect } from "vitest";
import { askWikipedia, calculate, followUp, glossary, memoryCommand, recall, wikiTopic } from "../public/js/assistant-brain.js";

const fmt = (v) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const rates = async () => ({ selic: 15, cdi: 14.9 });

describe("assistente: glossário", () => {
  it("explica termos e não confunde termos parecidos", () => {
    expect(glossary("o que é CDI?")).toMatch(/^CDI é a taxa/);
    expect(glossary("como funciona o Tesouro IPCA+?")).toMatch(/^Tesouro IPCA\+ paga/);
    const both = glossary("qual a diferença entre CDB e LCI?");
    expect(both).toMatch(/^CDB é/);
    expect(both).toContain("LCI e LCA são");
    expect(glossary("o que é dividend yield")).toMatch(/^Dividend yield/);
    expect(glossary("qual a selic?")).toBeNull(); // pergunta de valor fica com o mercado
    expect(glossary("como funciona o app?")).toBeNull();
  });
});

describe("assistente: calculadora", () => {
  it("porcentagem e aritmética", async () => {
    expect(await calculate("quanto é 15% de 2400?", { fmt })).toBe("15% de 2.400 = 360");
    expect(await calculate("1.500,50 + 20 x 2", { fmt })).toBe("1.500,50 + 20 x 2 = 1.540,5");
    expect(await calculate("gastei 50 no mercado", { fmt })).toBeNull();
  });

  it("juros compostos com taxa dada, aportes e prazo", async () => {
    const a = await calculate("quanto rende 1000 a 1% ao mês por 12 meses?", { fmt });
    expect(a).toContain("Total: R$ 1.126,83");
    const b = await calculate("se eu investir 500 por mês durante 10 anos a 10% ao ano", { fmt });
    expect(b).toMatch(/^R\$ 500,00 por mês por 10 anos/);
    expect(b).toContain("você coloca R$ 60.000,00");
  });

  it("compara poupança, CDB, Tesouro e LCI com a taxa do dia", async () => {
    const a = await calculate("quanto rende 10 mil em 2 anos?", { fmt, rates });
    expect(a).toContain("Poupança:");
    expect(a).toContain("CDB 100% do CDI:");
    expect(a).toContain("IR de 17,5%");
    expect(await calculate("quanto rende 10 mil a 110% do cdi", { fmt, rates })).toContain("CDB 110% do CDI");
    expect(await calculate("quanto rende 10 mil?", { fmt, rates: async () => null })).toContain("não consegui");
  });

  it("quanto guardar por mês para uma meta", async () => {
    const a = await calculate("quanto preciso guardar por mês para juntar 12 mil em 1 ano?", { fmt, rates });
    expect(a).toContain("Sem render nada: R$ 1.000,00 por mês");
    expect(a).toMatch(/100% do CDI \(já sem IR\): R\$ 9\d\d,\d\d por mês/);
  });
});

describe("assistente: continuação e memória", () => {
  it("troca período, assunto ou prazo da pergunta anterior", () => {
    expect(followUp("Quanto gastei com mercado esse mês?", "e no mês passado?")).toBe("quanto gastei com mercado no mes passado?");
    expect(followUp("quanto gastei com mercado esse mês?", "e com uber?")).toBe("quanto gastei com uber esse mes?");
    expect(followUp("quanto rende 10 mil em 2 anos?", "e em 5 anos?")).toBe("quanto rende 10 mil em 5 anos?");
    expect(followUp("quanto gastei?", "gastei 50 hoje")).toBeNull();
  });

  it("nome, anotações e lembrança", () => {
    expect(memoryCommand("meu nome é ana paula")).toEqual({ type: "name", value: "Ana Paula" });
    expect(memoryCommand("Lembre que o aluguel vence dia 5")).toEqual({ type: "note", value: "o aluguel vence dia 5" });
    expect(memoryCommand("anota 50 de gasolina")).toBeNull(); // isso é lançamento
    expect(memoryCommand("lembra do que eu disse?")).toBeNull();
    expect(memoryCommand("o que você lembra de mim?")).toEqual({ type: "list" });
    expect(memoryCommand("esquece tudo")).toEqual({ type: "forget" });
    expect(recall("quando vence o aluguel?", ["o aluguel vence dia 5", "senha do wifi na geladeira"])).toEqual(["o aluguel vence dia 5"]);
  });
});

describe("assistente: Wikipédia", () => {
  it("extrai o assunto e resume", async () => {
    expect(wikiTopic("Quem foi Santos Dumont?")).toBe("Santos Dumont");
    expect(wikiTopic("o que é a fotossíntese")).toBe("fotossíntese");
    expect(wikiTopic("gastei 50")).toBeNull();
    const fake = async (url) => ({ ok: true, json: async () => ({ query: { pages: { 1: { title: "Santos Dumont", extract: "Alberto Santos-Dumont foi um aeronauta.", fullurl: "https://pt.wikipedia.org/wiki/Santos_Dumont", url } } } }) });
    expect(await askWikipedia("Santos Dumont", fake)).toEqual({ title: "Santos Dumont", extract: "Alberto Santos-Dumont foi um aeronauta.", url: "https://pt.wikipedia.org/wiki/Santos_Dumont" });
  });
});
