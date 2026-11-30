// =========================================================
// AportFy — ir.js
// Informe para a declaração do Imposto de Renda (sem DOM): bens e direitos em 31/12
// (custo de aquisição, como a Receita pede), proventos isentos e de tributação exclusiva
// e as vendas do ano. É um apoio: confira com o informe de rendimentos da corretora.
// =========================================================

import { getInvestmentPurchases, getInvestmentSales } from "./calc.js";

const cents = (v) => Math.round(v * 100) / 100;
const qtyFmt = (q) => String(Math.round(q * 1e8) / 1e8).replace(".", ",");
const brl = (v) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Grupo e código da ficha Bens e Direitos (programa IRPF). */
export const IR_GROUP = {
  "Ações": { group: "03", code: "01", label: "Ações (inclusive listadas em bolsa)", unit: "ações" },
  FIIs: { group: "07", code: "03", label: "Fundos de Investimento Imobiliário (FII)", unit: "cotas" },
  Criptomoedas: { group: "08", code: "01", label: "Criptoativo (Bitcoin; demais: código 02)", unit: "unidades" },
  Tesouro: { group: "04", code: "02", label: "Títulos públicos e privados", unit: "títulos" },
  "Renda Fixa": { group: "04", code: "02", label: "Títulos públicos e privados (CDB, LCI/LCA…)", unit: "títulos" },
};
const OTHER = { group: "99", code: "99", label: "Outros bens e direitos", unit: "unidades" };

/** Quantidade e custo de aquisição de uma posição ao fim de `date` (preço médio: compras somam, vendas só tiram cotas). */
export function positionAt(inv, date) {
  const events = [
    ...getInvestmentPurchases(inv).map((p) => ({ ...p, kind: "buy" })),
    ...getInvestmentSales(inv).map((s) => ({ ...s, kind: "sell" })),
  ]
    .filter((e) => String(e.date).slice(0, 10) <= date)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)) || (a.kind === "buy" ? -1 : 1));
  let qty = 0, cost = 0;
  events.forEach((e) => {
    const q = Number(e.quantity) || 0;
    if (e.kind === "buy") {
      qty += q;
      cost += q * (Number(e.price) || 0);
    } else if (qty > 0) {
      const sold = Math.min(q, qty);
      cost -= (cost / qty) * sold;
      qty -= sold;
    }
  });
  qty = Math.round(qty * 1e8) / 1e8;
  return { qty, cost: qty > 0 ? cents(cost) : 0, avg: qty > 0 ? cost / qty : 0 };
}

/**
 * @param {{investments:Array, dividends:Array, year:number|string}} params
 */
export function irReport({ investments = [], dividends = [], year }) {
  const y = Number(year);
  const end = `${y}-12-31`, prevEnd = `${y - 1}-12-31`;

  const assets = investments
    .map((inv) => {
      const before = positionAt(inv, prevEnd);
      const now = positionAt(inv, end);
      if (!before.qty && !now.qty) return null;
      const g = IR_GROUP[inv.category] || OTHER;
      const text = now.qty
        ? `${qtyFmt(now.qty)} ${g.unit} de ${inv.ticker}${inv.name ? ` (${inv.name})` : ""}, custo médio de R$ ${brl(now.avg)} por ${g.unit === "ações" ? "ação" : g.unit.replace(/s$/, "")}. Custo total R$ ${brl(now.cost)}.`
        : `${inv.ticker}: posição vendida em ${y}.`;
      return { ticker: inv.ticker, category: inv.category, ...g, qtyPrev: before.qty, costPrev: before.cost, qty: now.qty, cost: now.cost, text };
    })
    .filter(Boolean)
    .sort((a, b) => a.group.localeCompare(b.group) || a.ticker.localeCompare(b.ticker));

  // Proventos recebidos no ano, somados por ativo. JCP já vem líquido (15% retidos na fonte).
  const byTicker = (list) =>
    Object.values(
      list.reduce((acc, d) => {
        const k = `${d.ticker}|${d.type}`;
        acc[k] ||= { ticker: d.ticker, type: d.type, total: 0 };
        acc[k].total = cents(acc[k].total + (Number(d.amount) || 0));
        return acc;
      }, {})
    ).sort((a, b) => b.total - a.total);
  const inYear = dividends.filter((d) => String(d.date).startsWith(`${y}-`));
  const exempt = byTicker(inYear.filter((d) => d.type !== "JCP"));
  const exclusive = byTicker(inYear.filter((d) => d.type === "JCP"));

  const sales = investments
    .flatMap((inv) =>
      getInvestmentSales(inv)
        .filter((s) => String(s.date).startsWith(`${y}-`))
        .map((s) => {
          const q = Number(s.quantity) || 0;
          return { ticker: inv.ticker, category: inv.category, date: s.date, qty: q, total: cents(q * (Number(s.price) || 0)), result: cents(q * ((Number(s.price) || 0) - (Number(s.avgPrice) || 0))) };
        })
    )
    .sort((a, b) => a.date.localeCompare(b.date));

  const sum = (list, k) => cents(list.reduce((s, x) => s + x[k], 0));
  return {
    year: y,
    assets,
    exempt,
    exclusive,
    sales,
    totals: { costPrev: sum(assets, "costPrev"), cost: sum(assets, "cost"), exempt: sum(exempt, "total"), exclusive: sum(exclusive, "total"), sold: sum(sales, "total"), result: sum(sales, "result") },
  };
}

/** CSV (Excel em português: ponto e vírgula e vírgula decimal) com as três fichas. */
export function irToCsv(r) {
  const n = (v) => brl(v).replace(/\./g, "");
  const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
  const lines = [
    `Bens e Direitos em 31/12/${r.year}`,
    ["Grupo", "Código", "Ativo", "Discriminação", `Situação em 31/12/${r.year - 1}`, `Situação em 31/12/${r.year}`].join(";"),
    ...r.assets.map((a) => [a.group, a.code, a.ticker, q(a.text), n(a.costPrev), n(a.cost)].join(";")),
    "",
    "Rendimentos isentos e não tributáveis (dividendos e rendimentos de FII)",
    ["Ativo", "Tipo", "Valor"].join(";"),
    ...r.exempt.map((d) => [d.ticker, d.type, n(d.total)].join(";")),
    "",
    "Rendimentos sujeitos à tributação exclusiva (JCP líquido)",
    ["Ativo", "Tipo", "Valor"].join(";"),
    ...r.exclusive.map((d) => [d.ticker, d.type, n(d.total)].join(";")),
    "",
    "Vendas no ano",
    ["Data", "Ativo", "Quantidade", "Valor da venda", "Resultado"].join(";"),
    ...r.sales.map((s) => [s.date.split("-").reverse().join("/"), s.ticker, qtyFmt(s.qty), n(s.total), n(s.result)].join(";")),
  ];
  return "﻿" + lines.join("\r\n");
}
