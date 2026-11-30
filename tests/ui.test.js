// @vitest-environment jsdom
//
// Testes de tela: carregam o HTML real das telas (app/shell.html) em um DOM simulado (jsdom) e exercitam o
// ui.js como o app faz — filtros, modais, abas e totais. Pegam regressões como filtros
// "mortos", proventos duplicados ou ids que sumiram do HTML.
import { readFileSync, readdirSync } from "node:fs";
import { describe, it, expect, beforeAll, beforeEach, vi } from "vitest";

// O Node 26 tem um localStorage global experimental (indefinido sem --localstorage-file)
// que esconde o do jsdom; usa um armazenamento em memória nos testes.
if (!globalThis.localStorage) {
  const store = new Map();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
      clear: () => store.clear(),
    },
  });
}

const html = readFileSync("app/shell.html", "utf8");
// Código de toda a interface (fachada + módulos em js/ui/).
const uiSource = ["public/js/ui.js", ...readdirSync("public/js/ui").map((f) => `public/js/ui/${f}`)].map((f) => readFileSync(f, "utf8")).join("\n");

let ui;
const accountHandlers = { onResend: vi.fn(async () => {}), onCheck: vi.fn(async () => {}), onDelete: vi.fn() };
const billActions = { saveBill: vi.fn(), payBill: vi.fn(), unpayBill: vi.fn(), saveCard: vi.fn(), savePurchase: vi.fn(), payInvoice: vi.fn(), unpayInvoice: vi.fn() };
const privacyChanged = vi.fn();
const $ = (id) => document.getElementById(id);
const text = (id) => $(id).textContent.replace(/\s+/g, " ").trim();
const fire = (el, type) => el.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
const setValue = (id, value, type = "input") => {
  $(id).value = value;
  fire($(id), type);
};
const goTo = (view) => document.querySelector(`.nav-item[data-view="${view}"]`).click();

// Gráficos falsos: guardam os dados para conferir sem precisar de canvas de verdade.
class FakeChart {
  constructor() {
    this.data = { labels: [], datasets: [] };
  }
  update() {}
}

const inv = (id, ticker, category, quantity, avgPrice, currentPrice, purchaseDate, extra = {}) => ({
  id,
  ticker,
  category,
  quantity,
  avgPrice,
  currentPrice,
  purchaseDate,
  purchases: [{ date: purchaseDate, quantity, price: avgPrice }],
  ...extra,
});

const portfolio = () => [
  inv("1", "TVRI11", "FIIs", 85, 95, 98, "2026-03-10"),
  inv("2", "PETR4", "Ações", 20, 30, 36, "2026-05-02"),
  inv("3", "MXRF11", "FIIs", 22, 9.4, 9.5, "2026-10-02"),
  inv("4", "BTC", "Criptomoedas", 1, 300, 500, "2026-07-01"),
];

beforeAll(async () => {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  document.body.innerHTML = parsed.body.innerHTML;
  HTMLCanvasElement.prototype.getContext = () => ({ createLinearGradient: () => ({ addColorStop() {} }) });
  globalThis.Chart = FakeChart;
  globalThis.Chart.getChart = () => null;

  ui = await import("../public/js/ui.js");
  ui.initCharts?.();
  ui.initReportsCharts?.();
  ui.initInvestmentCharts();
  ui.initDividendsChart();
  ui.initHealthCharts();

  ui.bindDatePickers();
  ui.bindCustomDropdowns();
  ui.bindTransactionFilters();
  ui.bindDashboardFilters();
  ui.bindReportsFilters();
  ui.bindInvestmentFilters();
  ui.bindSellModal();
  ui.bindDividendCalendar();
  ui.bindFinancialIndependence();
  ui.bindAlerts();
  ui.bindTheme();
  ui.bindAccessibility();
  ui.bindOnboarding();
  ui.bindBills(billActions);
  ui.bindPlanning({ onSaveReserve: vi.fn() });
  ui.bindPrivacy(privacyChanged);
  ui.bindReportsExport();
  ui.bindPushSettings({ onEnable: vi.fn(), onDisable: vi.fn(), onTest: vi.fn() });
  ui.bindAccountSecurity({ onResend: accountHandlers.onResend, onCheck: accountHandlers.onCheck, onDelete: accountHandlers.onDelete });
  ui.bindHistory();
  ui.bindPortfolioHealth();
  ui.bindSettingsForms();
  ui.onNavChange((view) => ui.setActiveView(view)); // o app.js faz esta ligação no app real
});

beforeEach(() => {
  ui.renderInvestments(portfolio());
  ui.renderDividendsData([]);
  ui.renderUpcomingDividends([], { failed: [], hasEligible: true });
  for (const id of ["inv-search-input", "hist-search-input"]) $(id).value = "";
  for (const id of ["inv-category-filter", "inv-asset-filter", "hist-asset-filter", "hist-month-filter", "div-panel-month-filter"]) {
    $(id).value = "all";
    fire($(id), "change");
  }
});

/* ---------------------------------------------------------------
   Estrutura
--------------------------------------------------------------- */
describe("estrutura da página", () => {
  it("todos os ids que o ui.js busca existem no HTML das telas", () => {
    const ids = [...uiSource.matchAll(/getElementById\("([^"]+)"\)/g)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThan(200); // garante que o teste está lendo os módulos de verdade
    const missing = [...new Set(ids)].filter((id) => !$(id));
    expect(missing).toEqual([]);
  });

  it("cada item do menu tem a sua tela e o seu título", () => {
    const views = [...document.querySelectorAll(".nav-item[data-view]")].map((b) => b.dataset.view);
    expect(views).toEqual(expect.arrayContaining(["dashboard", "transactions", "investments", "history", "reports", "health", "settings"]));
    for (const view of views) {
      goTo(view);
      expect($(`view-${view}`), `view-${view}`).not.toBeNull();
      expect($(`view-${view}`).classList.contains("hidden")).toBe(false);
      expect(document.querySelectorAll(".view-section:not(.hidden)")).toHaveLength(1);
      expect(text("page-title").length).toBeGreaterThan(0);
    }
  });

  it("selects ocultos pelo dropdown customizado nunca recuperam largura (evita rolagem lateral)", () => {
    const css = readFileSync("public/css/custom.css", "utf8");
    expect(css).toMatch(/\.sr-only-select\s*{[^}]*width:\s*1px\s*!important/);
  });
});

/* ---------------------------------------------------------------
   Investimentos: filtros valem para tabela, KPIs e aportes
--------------------------------------------------------------- */
describe("filtros de Investimentos", () => {
  const rows = () => [...document.querySelectorAll("#investments-tbody tr")].map((r) => r.querySelector("td p").textContent.trim());

  it("categoria, busca e ordenação mudam a tabela", () => {
    expect(rows().sort()).toEqual(["BTC", "MXRF11", "PETR4", "TVRI11"]);

    setValue("inv-category-filter", "FIIs", "change");
    expect(rows().sort()).toEqual(["MXRF11", "TVRI11"]);

    setValue("inv-search-input", "mxrf");
    expect(rows()).toEqual(["MXRF11"]);

    setValue("inv-search-input", "");
    setValue("inv-category-filter", "all", "change");
    setValue("inv-sort-select", "balance", "change");
    expect(rows()[0]).toBe("TVRI11"); // maior saldo (85 × 98)
  });

  it("o filtro também recalcula KPIs, alocação e aportes (não só a tabela)", () => {
    const totalAll = text("inv-kpi-total");
    const contribAll = text("inv-contrib-total");

    setValue("inv-category-filter", "Ações", "change");
    expect(text("inv-kpi-total")).not.toBe(totalAll);
    expect(text("inv-kpi-total")).toBe("R$ 720,00"); // 20 × 36
    expect(text("inv-contrib-total")).not.toBe(contribAll);
    expect(text("inv-contrib-total")).toBe("R$ 600,00"); // 20 × 30
    expect(text("inv-allocation-legend")).toContain("Ações 100%");
  });

  it("filtro sem resultado zera tudo sem quebrar", () => {
    setValue("inv-category-filter", "Imóveis", "change");
    expect(rows()).toEqual([]);
    expect(text("inv-kpi-total")).toBe("R$ 0,00");
    expect($("investments-empty").classList.contains("hidden")).toBe(false);
  });
});

/* ---------------------------------------------------------------
   Vendas
--------------------------------------------------------------- */
describe("registrar venda", () => {
  const openSell = (id) => document.querySelector(`.sell-investment-btn[data-id="${id}"]`).click();

  it("mostra a posição, calcula lucro/prejuízo e envia os dados", () => {
    const handler = vi.fn();
    ui.onSellSubmit(handler);

    openSell("1");
    expect($("sell-modal").classList.contains("hidden")).toBe(false);
    expect(text("sell-ticker")).toBe("TVRI11");
    expect(text("sell-position")).toContain("85");

    setValue("sell-quantity", "30");
    setValue("sell-price", "100");
    expect(text("sell-total")).toBe("R$ 3.000,00");
    expect(text("sell-result-label")).toBe("Lucro estimado");
    expect(text("sell-result")).toBe("R$ 150,00");

    setValue("sell-price", "90");
    expect(text("sell-result-label")).toBe("Prejuízo estimado");

    $("sell-date").value = "2026-10-10";
    fire($("sell-form"), "submit");
    expect(handler).toHaveBeenCalledWith({ id: "1", quantity: 30, price: 90, date: "2026-10-10" });
  });

  it("não deixa vender mais do que tem e oferece 'vender tudo'", () => {
    const handler = vi.fn();
    ui.onSellSubmit(handler);

    openSell("2");
    setValue("sell-quantity", "999");
    setValue("sell-price", "36");
    $("sell-date").value = "2026-10-10";
    fire($("sell-form"), "submit");
    expect(handler).not.toHaveBeenCalled();

    $("sell-all-btn").click();
    expect($("sell-quantity").value).toBe("20");
    fire($("sell-form"), "submit");
    expect(handler).toHaveBeenCalledWith({ id: "2", quantity: 20, price: 36, date: "2026-10-10" });
    ui.closeSellModal();
  });

  it("posição vendida por completo sai da carteira, mas segue no histórico e nos aportes", () => {
    const contribBefore = text("inv-contrib-total");
    const sold = { quantity: 0, sales: [{ date: "2026-10-12", quantity: 20, price: 36, avgPrice: 30 }] };
    ui.renderInvestments(portfolio().map((i) => (i.id === "2" ? { ...i, ...sold } : i)));

    const rows = [...document.querySelectorAll("#investments-tbody tr")].map((r) => r.querySelector("td p").textContent.trim());
    expect(rows).not.toContain("PETR4");
    expect(text("inv-contrib-total")).toBe(contribBefore); // a compra de PETR4 continua contando como aporte
    goTo("history");
    expect(text("hist-list")).toContain("Venda · PETR4");
    expect(text("hist-total-result")).toBe("R$ 120,00");
  });
});

/* ---------------------------------------------------------------
   Proventos: recebidos x a receber
--------------------------------------------------------------- */
describe("painel de proventos", () => {
  const received = [
    { id: "d1", ticker: "MXRF11", type: "Rendimento", amount: 2.2, date: "2026-10-15", rate: 0.1, shares: 22, exDate: "2026-09-30" },
    { id: "d2", ticker: "TVRI11", type: "Rendimento", amount: 89.25, date: "2026-09-15" },
  ];
  const upcoming = [
    { ticker: "VGIR11", type: "Rendimento", rate: 0.13, exDate: "2026-10-13", paymentDate: "2026-10-20", shares: 50, total: 6.5 },
    // já lançado como recebido: nunca pode aparecer também como "a receber"
    { ticker: "MXRF11", type: "Rendimento", rate: 0.1, exDate: "2026-09-30", paymentDate: "2026-10-15", shares: 22, total: 2.2 },
  ];
  const panelRows = () => [...document.querySelectorAll("#div-upcoming-tbody tr")].map((r) => `${r.children[0].textContent.trim()}|${r.children[7].textContent.trim()}`);

  beforeEach(() => {
    ui.renderDividendsData(received);
    ui.renderUpcomingDividends(upcoming, { failed: [], hasEligible: true });
  });

  it("não duplica um provento que já foi lançado como recebido", () => {
    expect(panelRows().sort()).toEqual(["MXRF11|Recebido", "TVRI11|Recebido", "VGIR11|A receber"]);
    expect(text("div-upcoming-total")).toBe("R$ 6,50");
    expect(text("div-panel-received-total")).toBe("R$ 91,45");
  });

  it("abas e filtro de mês", () => {
    document.querySelector('[data-div-tab="upcoming"]').click();
    expect(panelRows()).toEqual(["VGIR11|A receber"]);
    document.querySelector('[data-div-tab="received"]').click();
    expect(panelRows()).toHaveLength(2);

    document.querySelector('[data-div-tab="all"]').click();
    setValue("div-panel-month-filter", "2026-09", "change");
    expect(panelRows()).toEqual(["TVRI11|Recebido"]);
    expect(text("div-panel-received-total")).toBe("R$ 89,25");
  });

  it("filtro de ativo da aba vale para o painel", () => {
    setValue("inv-asset-filter", "MXRF11", "change");
    expect(panelRows()).toEqual(["MXRF11|Recebido"]);
  });

  it("mostra aviso quando algum ativo não respondeu", () => {
    ui.renderUpcomingDividends([], { failed: ["ISAE4"], hasEligible: true });
    expect(text("div-upcoming-status")).toContain("ISAE4");
  });
});

/* ---------------------------------------------------------------
   Histórico
--------------------------------------------------------------- */
describe("aba Histórico", () => {
  beforeEach(() => {
    const withSale = portfolio().map((i) => (i.id === "1" ? { ...i, quantity: 55, sales: [{ date: "2026-10-10", quantity: 30, price: 100, avgPrice: 95 }] } : i));
    ui.renderInvestments(withSale);
    ui.renderDividendsData([
      { id: "d1", ticker: "TVRI11", type: "Rendimento", amount: 89.25, date: "2026-10-15", rate: 1.05, shares: 85 },
      { id: "d2", ticker: "PETR4", type: "JCP", amount: 12.5, date: "2026-08-20" },
    ]);
  });

  const items = () => [...document.querySelectorAll("#hist-list [data-hist-row]")].map((r) => r.textContent.replace(/\s+/g, " ").trim());

  it("junta compras, vendas e proventos do mais recente para o mais antigo, agrupados por mês", () => {
    const list = items();
    expect(list[0]).toContain("Provento · TVRI11");
    expect(list[1]).toContain("Venda · TVRI11");
    expect(list[1]).toContain("Lucro de R$ 150,00");
    expect(list.some((l) => l.includes("Compra · MXRF11"))).toBe(true);
    const months = [...document.querySelectorAll("#hist-list p.uppercase")].map((p) => p.textContent).filter((t) => t.includes("de 20"));
    expect(months[0]).toBe("outubro de 2026");
  });

  it("totais e filtros por tipo, ativo e busca", () => {
    expect(text("hist-total-sell")).toBe("R$ 3.000,00");
    expect(text("hist-total-result")).toBe("R$ 150,00");
    expect(text("hist-total-dividend")).toBe("R$ 101,75");

    document.querySelector('[data-hist-kind="sell"]').click();
    expect(items()).toHaveLength(1);

    document.querySelector('[data-hist-kind="all"]').click();
    setValue("hist-asset-filter", "PETR4", "change");
    expect(items().every((l) => l.includes("PETR4"))).toBe(true);

    setValue("hist-asset-filter", "all", "change");
    setValue("hist-search-input", "btc");
    expect(items()).toHaveLength(1);
  });

  it("mostra estado vazio quando o filtro não encontra nada", () => {
    setValue("hist-search-input", "ZZZZ");
    expect($("hist-empty").classList.contains("hidden")).toBe(false);
  });
});

/* ---------------------------------------------------------------
   Dashboard, Transações e Relatórios
--------------------------------------------------------------- */
describe("filtros de período", () => {
  const transactions = [
    { id: "1", date: "2026-09-05", type: "income", amount: 1000, category: "Salário", description: "a" },
    { id: "2", date: "2026-09-10", type: "expense", amount: 300, category: "Alimentação", description: "b" },
    { id: "3", date: "2026-08-05", type: "income", amount: 800, category: "Salário", description: "c" },
    { id: "4", date: "2026-08-10", type: "expense", amount: 200, category: "Transporte", description: "d" },
  ];

  it("Dashboard: o mês escolhido define receitas, despesas e saldo; 'Todos os meses' acumula", () => {
    ui.updateKPIs(transactions, []);
    setValue("dashboard-period-filter", "2026-09", "change");
    expect(text("kpi-income")).toBe("R$ 1.000,00");
    expect(text("kpi-expense")).toBe("R$ 300,00");
    expect(text("kpi-balance")).toBe("R$ 700,00");
    expect(text("kpi-balance-label")).toBe("Saldo do Mês");

    setValue("dashboard-period-filter", "2026-08", "change");
    expect(text("kpi-balance")).toBe("R$ 600,00");

    setValue("dashboard-period-filter", "all", "change");
    expect(text("kpi-income")).toBe("R$ 1.800,00");
    expect(text("kpi-expense")).toBe("R$ 500,00");
    expect(text("kpi-balance-label")).toBe("Saldo Atual");
    expect($("kpi-income-change-row").classList.contains("hidden")).toBe(true);
  });

  it("Transações: o filtro de mês limita a lista e mostra o total gasto", () => {
    ui.renderFullTransactionsTable(transactions);
    expect(text("txn-full-count")).toBe("4 registros");
    setValue("txn-month-filter", "2026-09", "change");
    expect(text("txn-full-count")).toBe("2 registros");
    expect(text("txn-full-total")).toBe("Gasto: R$ 300,00");
  });

  it("Relatórios: totais seguem o período escolhido", () => {
    ui.renderReports(transactions);
    setValue("reports-period-filter", "2026-08", "change");
    expect(text("report-total-income")).toBe("R$ 800,00");
    expect(text("report-total-expense")).toBe("R$ 200,00");
    expect(text("report-net")).toBe("R$ 600,00");
    setValue("reports-period-filter", "all", "change");
    expect(text("report-total-income")).toBe("R$ 1.800,00");
  });
});

/* ---------------------------------------------------------------
   Saúde da Carteira
--------------------------------------------------------------- */
describe("aba Saúde da Carteira", () => {
  it("calcula a nota e mostra os alertas da carteira", () => {
    goTo("health");
    expect($("health-content").classList.contains("hidden")).toBe(false);
    expect(Number(text("health-score"))).toBeGreaterThan(0);
    expect(text("health-alerts")).toMatch(/Excesso em FIIs|representa/);
    expect(text("health-components")).toContain("Concentração por ativo");
  });

  it("sem investimentos, mostra o estado vazio", () => {
    ui.renderInvestments([]);
    expect($("health-empty").classList.contains("hidden")).toBe(false);
    expect($("health-content").classList.contains("hidden")).toBe(true);
  });

  it("modal de metas: exige soma 100% e vira 'Personalizado' ao editar", () => {
    const handler = vi.fn();
    ui.onPortfolioSettingsSubmit(handler);
    ui.renderInvestments(portfolio());

    ui.openPortfolioSettingsModal();
    setValue("health-preset", "arrojado", "change");
    expect(text("health-target-sum")).toBe("Total: 100%");

    const first = document.querySelector("#health-targets-grid input");
    first.value = Number(first.value) + 7;
    fire(first, "input");
    expect($("health-preset").value).toBe("personalizado");
    expect(text("health-target-sum")).toContain("precisa somar 100%");

    fire($("health-settings-form"), "submit");
    expect(handler).not.toHaveBeenCalled();

    first.value = Number(first.value) - 7;
    fire(first, "input");
    fire($("health-settings-form"), "submit");
    expect(handler).toHaveBeenCalledTimes(1);
    expect(Object.values(handler.mock.calls[0][0].targets).reduce((a, b) => a + b, 0)).toBe(100);
    ui.closePortfolioSettingsModal();
  });

  it("projeção e sugestão de aporte reagem aos campos", () => {
    ui.renderInvestments(portfolio());
    setValue("health-contribution-input", "1000");
    const cards = document.querySelectorAll("#health-suggestion > div");
    expect(cards.length).toBeGreaterThan(0);

    setValue("proj-contribution", "0");
    setValue("proj-appreciation", "0");
    setValue("proj-yield", "0");
    setValue("proj-years", "5", "change");
    expect(text("proj-final")).toBe(text("proj-contributed")); // sem aporte nem rendimento, nada muda
  });
});

/* ---------------------------------------------------------------
   Convite ao espaço de casal
--------------------------------------------------------------- */
describe("convite ao espaço de casal", () => {
  it("o dono vê os pedidos e decide; quem pediu vê o status pendente", () => {
    const decide = vi.fn();
    const cancel = vi.fn();
    ui.onJoinRequestDecision(decide);
    ui.onCancelJoinRequest(cancel);

    expect($("settings-join-requests").classList.contains("hidden")).toBe(true);
    ui.renderJoinRequests([{ id: "uid1", displayName: "Maria", email: "maria@x.com" }]);
    expect($("settings-join-requests").classList.contains("hidden")).toBe(false);
    expect(text("settings-join-requests-list")).toContain("maria@x.com");

    document.querySelector('[data-join-decision="approve"]').click();
    expect(decide).toHaveBeenCalledWith("uid1", "approve");
    document.querySelector('[data-join-decision="reject"]').click();
    expect(decide).toHaveBeenCalledWith("uid1", "reject");

    ui.renderJoinRequests([]);
    expect($("settings-join-requests").classList.contains("hidden")).toBe(true);

    ui.renderJoinStatus({ coupleId: "abcdefghijklmnopqrstuvwxyz12" });
    expect($("settings-join-status").classList.contains("hidden")).toBe(false);
    document.querySelector("[data-join-cancel]").click();
    expect(cancel).toHaveBeenCalled();
    ui.renderJoinStatus(null);
    expect($("settings-join-status").classList.contains("hidden")).toBe(true);
  });

  it("o formulário de entrada envia só o código preenchido", () => {
    const join = vi.fn();
    ui.onJoinCouple(join);
    setValue("settings-join-input", "   ");
    fire($("settings-join-form"), "submit");
    expect(join).not.toHaveBeenCalled();
    setValue("settings-join-input", " abcdefghijklmnopqrstuvwxyz12 ");
    fire($("settings-join-form"), "submit");
    expect(join).toHaveBeenCalledWith("abcdefghijklmnopqrstuvwxyz12");
  });
});

/* ---------------------------------------------------------------
   Calendário de proventos e independência financeira
--------------------------------------------------------------- */
describe("calendário de proventos", () => {
  const thisMonth = new Date().toLocaleDateString("sv-SE").slice(0, 7);
  const day = (d) => `${thisMonth}-${String(d).padStart(2, "0")}`;

  beforeEach(() => {
    ui.renderDividendsData([{ id: "d1", ticker: "MXRF11", type: "Rendimento", amount: 22, date: day(15) }]);
    ui.renderUpcomingDividends([{ ticker: "VGIR11", type: "Rendimento", rate: 0.13, exDate: day(13), paymentDate: day(28), shares: 100, total: 13 }], { failed: [], hasEligible: true });
    $("div-cal-today").click(); // volta ao mês atual
  });

  it("mostra os totais do mês e marca os dias com proventos", () => {
    expect(text("div-cal-received")).toBe("R$ 22,00");
    expect(text("div-cal-upcoming")).toBe("R$ 13,00");
    expect(document.querySelector(`[data-cal-date="${day(15)}"]`).getAttribute("aria-label")).toContain("1 provento");
    expect(document.querySelector(`[data-cal-date="${day(28)}"]`).getAttribute("aria-label")).toContain("a receber");
  });

  it("clicar no dia lista os proventos dele", () => {
    document.querySelector(`[data-cal-date="${day(15)}"]`).click();
    expect(text("div-cal-detail")).toContain("MXRF11");
    expect(text("div-cal-detail")).toContain("recebido");
  });

  it("navega para o mês seguinte e volta", () => {
    const current = text("div-cal-month");
    $("div-cal-next").click();
    expect(text("div-cal-month")).not.toBe(current);
    expect(text("div-cal-received")).toBe("R$ 0,00");
    $("div-cal-prev").click();
    expect(text("div-cal-month")).toBe(current);
  });
});

describe("independência financeira", () => {
  beforeEach(() => {
    ui.renderInvestments(portfolio());
    goTo("health");
    setValue("proj-contribution", "1000");
    setValue("proj-appreciation", "0");
    setValue("proj-yield", "12");
  });

  it("calcula patrimônio necessário e previsão a partir da meta", () => {
    setValue("fi-target-input", "2000");
    expect(text("fi-required")).toBe("R$ 200.000,00"); // 2.000 × 12 / 12%
    expect(text("fi-eta")).not.toBe("—");
    expect(text("fi-eta-note")).toMatch(/^Em /);
    expect($("fi-progress").getAttribute("aria-valuenow")).toMatch(/^\d+$/);
  });

  it("salva a meta ao terminar de editar e trata meta vazia", () => {
    const save = vi.fn();
    ui.onFinancialIndependenceTargetChange(save);
    setValue("fi-target-input", "3500", "change");
    expect(save).toHaveBeenCalledWith(3500);

    setValue("fi-target-input", "");
    expect(text("fi-required")).toBe("—");
  });
});

/* ---------------------------------------------------------------
   Central de alertas
--------------------------------------------------------------- */
describe("central de alertas", () => {
  const today = new Date().toLocaleDateString("sv-SE");
  const flush = () => new Promise((r) => setTimeout(r, 5));

  beforeEach(() => {
    localStorage.clear();
  });

  it("conta os não lidos, abre o painel e leva para a tela do alerta", async () => {
    ui.renderBudgets([{ category: "Lazer", monthlyLimit: 100 }], [{ id: "t", type: "expense", category: "Lazer", amount: 150, date: today, description: "x" }]);
    ui.renderDividendsData([{ id: "d1", ticker: "MXRF11", type: "Rendimento", amount: 22, date: today }]);
    await flush();

    expect($("notif-dot").classList.contains("hidden")).toBe(false);
    expect(Number(text("notif-count"))).toBeGreaterThanOrEqual(2);
    expect($("notif-btn").getAttribute("aria-label")).toMatch(/não lido/);

    $("notif-btn").click();
    expect($("notif-panel").classList.contains("hidden")).toBe(false);
    expect(text("notif-list")).toContain("Orçamento de Lazer estourado");
    expect(text("notif-list")).toContain("em proventos hoje");

    document.querySelector('#notif-list [data-alert-view="budget"]').click();
    expect($("notif-panel").classList.contains("hidden")).toBe(true);
    expect($("view-budget").classList.contains("hidden")).toBe(false);
  });

  it("marcar como lidos zera o contador, mas mantém os alertas na lista", async () => {
    ui.renderDividendsData([{ id: "d1", ticker: "MXRF11", type: "Rendimento", amount: 22, date: today }]);
    await flush();
    $("notif-btn").click();
    $("notif-mark-read").click();
    expect($("notif-dot").classList.contains("hidden")).toBe(true);
    expect(text("notif-list")).toContain("em proventos hoje");
    fire(document, "keydown");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect($("notif-panel").classList.contains("hidden")).toBe(true);
  });

  it("sem alertas, mostra a mensagem vazia e esconde o contador", async () => {
    ui.renderBudgets([], []);
    ui.renderDividendsData([]);
    ui.renderInvestments([]);
    ui.renderJoinRequests([]);
    await flush();
    expect($("notif-dot").classList.contains("hidden")).toBe(true);
    expect(text("notif-list")).toContain("Nenhum alerta");
  });
});

/* ---------------------------------------------------------------
   Tema, primeiros passos e acessibilidade
--------------------------------------------------------------- */
describe("tema claro/escuro", () => {
  it("o botão do cabeçalho alterna e lembra a escolha", () => {
    ui.setThemePreference("dark");
    expect(document.documentElement.classList.contains("theme-light")).toBe(false);
    $("theme-toggle").click();
    expect(document.documentElement.classList.contains("theme-light")).toBe(true);
    expect(localStorage.getItem("aportfy_theme")).toBe("light");
    expect($("theme-toggle").getAttribute("aria-label")).toBe("Ativar tema escuro");
    $("theme-toggle").click();
    expect(document.documentElement.classList.contains("theme-light")).toBe(false);
  });

  it("as opções de Configurações marcam a escolhida", () => {
    document.querySelector('[data-theme-option="system"]').click();
    expect(localStorage.getItem("aportfy_theme")).toBe("system");
    const pressed = [...document.querySelectorAll("[data-theme-option]")].filter((b) => b.getAttribute("aria-pressed") === "true");
    expect(pressed.map((b) => b.dataset.themeOption)).toEqual(["system"]);
    ui.setThemePreference("dark");
  });
});

describe("primeiros passos", () => {
  it("aparece só depois que os dados chegam e conta o que já foi feito", () => {
    ui.renderBudgets([], []);
    ui.updateOnboarding({ uid: "u1", ready: false });
    expect($("onboarding-card").classList.contains("hidden")).toBe(true);
    ui.updateOnboarding({ uid: "u1", ready: true });
    expect($("onboarding-card").classList.contains("hidden")).toBe(false);
    // a carteira de teste já tem investimentos
    expect(text("onboarding-progress")).toBe("1 de 4 concluídos");
    expect(document.querySelector('[data-onboarding-step="investment"]').disabled).toBe(true);
  });

  it("dispensar esconde e é lembrado por usuário", () => {
    ui.updateOnboarding({ uid: "u1", ready: true });
    $("onboarding-dismiss").click();
    expect($("onboarding-card").classList.contains("hidden")).toBe(true);
    ui.updateOnboarding({ uid: "u1", ready: true });
    expect($("onboarding-card").classList.contains("hidden")).toBe(true);
    ui.updateOnboarding({ uid: "u2", ready: true });
    expect($("onboarding-card").classList.contains("hidden")).toBe(false);
    ui.updateOnboarding({ uid: null, ready: false });
  });
});

describe("acessibilidade", () => {
  it("modais viram diálogos com título", () => {
    const modal = $("transaction-modal");
    expect(modal.getAttribute("role")).toBe("dialog");
    expect(modal.getAttribute("aria-modal")).toBe("true");
    expect(document.getElementById(modal.getAttribute("aria-labelledby"))).not.toBeNull();
  });

  it("Esc fecha o modal aberto pelo botão de fechar", () => {
    const modal = $("transaction-modal");
    const close = vi.fn(() => modal.classList.add("hidden"));
    $("modal-close-btn").addEventListener("click", close, { once: true });
    modal.classList.remove("hidden");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(close).toHaveBeenCalledOnce();
    expect(modal.classList.contains("hidden")).toBe(true);
  });

  it("navegação marca a página atual e ícones são decorativos", async () => {
    goTo("investments");
    // a marcação dos ícones é feita em lote, no quadro seguinte ao redesenho
    await new Promise((r) => requestAnimationFrame(() => r()));
    expect(document.querySelector('.nav-item[data-view="investments"]').getAttribute("aria-current")).toBe("page");
    expect(document.querySelector('.nav-item[data-view="dashboard"]').hasAttribute("aria-current")).toBe(false);
    const icons = [...document.querySelectorAll('i[class*="ph-"]')];
    expect(icons.every((i) => i.getAttribute("aria-hidden") === "true")).toBe(true);
    goTo("dashboard");
  });

  it("selects customizados funcionam pelo teclado", () => {
    const select = $("inv-category-filter");
    const trigger = select.nextElementSibling;
    expect(trigger.getAttribute("aria-haspopup")).toBe("listbox");
    trigger.click();
    const popup = document.getElementById("dropdown-popup");
    expect(popup.classList.contains("hidden")).toBe(false);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    const key = (k) => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
    key("End");
    const options = [...popup.querySelectorAll('[role="option"]')];
    expect(document.activeElement).toBe(options[options.length - 1]);
    key("Escape");
    expect(popup.classList.contains("hidden")).toBe(true);
    expect(document.activeElement).toBe(trigger);
  });
});

/* ---------------------------------------------------------------
   Segurança da conta
--------------------------------------------------------------- */
describe("segurança da conta", () => {
  it("avisa quando o e-mail não foi confirmado e some quando é confirmado", () => {
    ui.renderAccountSecurity({ email: "ana@exemplo.com", emailVerified: false });
    expect($("verify-banner").classList.contains("hidden")).toBe(false);
    expect(text("verify-email")).toBe("ana@exemplo.com");
    expect(text("settings-email-status")).toContain("ainda não confirmado");

    ui.renderAccountSecurity({ email: "ana@exemplo.com", emailVerified: true });
    expect($("verify-banner").classList.contains("hidden")).toBe(true);
    expect(text("settings-email-status")).toContain("E-mail confirmado");

    ui.renderAccountSecurity(null);
    expect($("verify-banner").classList.contains("hidden")).toBe(true);
  });

  it("os botões do aviso chamam reenviar e conferir", async () => {
    $("verify-check-btn").click();
    expect(accountHandlers.onCheck).toHaveBeenCalledOnce();
    $("verify-resend-btn").click();
    expect(accountHandlers.onResend).toHaveBeenCalledOnce();
    expect($("verify-resend-btn").disabled).toBe(true); // evita vários envios seguidos
  });

  it("excluir conta exige a senha antes de chamar a exclusão", () => {
    ui.openDeleteAccountModal();
    expect($("delete-account-modal").classList.contains("hidden")).toBe(false);

    $("delete-account-form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    expect(accountHandlers.onDelete).not.toHaveBeenCalled();
    expect($("delete-account-error").classList.contains("hidden")).toBe(false);

    $("delete-account-password").value = "minhaSenha123";
    $("delete-account-form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    expect(accountHandlers.onDelete).toHaveBeenCalledWith("minhaSenha123");
  });

  it("cancelar fecha o modal e limpa a senha digitada", () => {
    ui.openDeleteAccountModal();
    $("delete-account-password").value = "segredo123";
    $("delete-account-cancel-btn").click();
    expect($("delete-account-modal").classList.contains("hidden")).toBe(true);
    expect($("delete-account-password").value).toBe("");
  });

  it("o modo cadastro mostra a regra da senha; o login não", () => {
    expect($("password-hint").classList.contains("hidden")).toBe(true);
    ui.toggleAuthMode();
    expect($("password-hint").classList.contains("hidden")).toBe(false);
    expect($("login-password").getAttribute("autocomplete")).toBe("new-password");
    ui.toggleAuthMode();
    expect($("password-hint").classList.contains("hidden")).toBe(true);
    expect($("login-password").getAttribute("autocomplete")).toBe("current-password");
  });
});

/* ---------------------------------------------------------------
   Carteira x Mercado
--------------------------------------------------------------- */
describe("Carteira x Mercado", () => {
  const days = (from, n) => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 2, 1 + i)).toISOString().slice(0, 10)).filter((d) => d >= from);
  const sample = () => ({
    from: "2026-03-01",
    cdi: days("2026-03-01", 300).map((date) => ({ date, rate: 0.05 })),
    ibov: days("2026-03-01", 300).map((date, i) => [date, 100000 + i * 100]),
    ifix: days("2026-03-01", 300).map((date, i) => [date, 3000 + i]),
  });
  const cardsText = () => text("market-cards");

  it("com os índices carregados, os cartões mostram valores e o gráfico aparece", () => {
    ui.setMarketIndices(sample(), "ready");
    expect(cardsText()).toContain("CDI");
    expect(cardsText()).not.toMatch(/CDI R\$\s?0,00/);
    expect($("market-chart-wrap").classList.contains("hidden")).toBe(false);
  });

  it("sem índices (estado inicial) o gráfico some em vez de mostrar um desenho antigo", () => {
    ui.setMarketIndices(sample(), "ready");
    ui.setMarketIndices(null, "idle");
    expect($("market-chart-wrap").classList.contains("hidden")).toBe(true);
  });

  it("reenviar os índices depois de perdê-los recupera os cartões (troca de modo)", () => {
    const data = sample();
    ui.setMarketIndices(data, "ready");
    const before = cardsText();
    ui.setMarketIndices(null, "idle"); // ex.: o modo Casal não tem investimentos
    ui.setMarketIndices(data, "ready"); // o app reenvia ao voltar
    expect(cardsText()).toBe(before);
    expect($("market-chart-wrap").classList.contains("hidden")).toBe(false);
  });
});

/* ---------------------------------------------------------------
   Contas e Cartões
--------------------------------------------------------------- */
describe("contas e cartões", () => {
  const today = new Date().toLocaleDateString("sv-SE");
  const shift = (days) => {
    const d = new Date(`${today}T00:00:00`);
    d.setDate(d.getDate() + days);
    return d.toLocaleDateString("sv-SE");
  };
  const bills = () => [
    { id: "b1", description: "Luz", amount: 200, dueDate: shift(-2), category: "Moradia", paid: false },
    { id: "b2", description: "Água", amount: 80, dueDate: shift(1), category: "Moradia", paid: false },
    { id: "b3", description: "Internet", amount: 120, dueDate: shift(-10), category: "Moradia", paid: true, paidAt: today },
  ];
  const card = { id: "c1", name: "Nubank", closingDay: 10, dueDay: 17, limit: 5000 };

  beforeEach(() => {
    billActions.payBill.mockClear();
    billActions.saveBill.mockClear();
    billActions.savePurchase.mockClear();
    ui.renderBillsData({ bills: bills(), cards: [card], purchases: [], invoices: [], filter: "pending" });
  });

  it("lista as contas a pagar com a vencida primeiro e os totais", () => {
    const rows = [...$("bills-list").children].map((r) => r.textContent.replace(/\s+/g, " "));
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain("Luz");
    expect(rows[0]).toContain("Venceu em");
    expect(rows[1]).toContain("Vence amanhã");
    expect(text("bills-kpi-overdue").replace(/\s/g, " ")).toBe("R$ 200,00");
    expect(text("bills-kpi-overdue-count")).toBe("1 conta");
  });

  it("filtro de pagas e botão de pagar", () => {
    document.querySelector('[data-bill-filter="paid"]').click();
    expect([...$("bills-list").children]).toHaveLength(1);
    expect(text("bills-list")).toContain("Internet");
    document.querySelector('[data-bill-filter="pending"]').click();
    document.querySelector('[data-bill-pay="b1"]').click();
    expect(billActions.payBill).toHaveBeenCalledWith(expect.objectContaining({ id: "b1" }));
  });

  it("nova conta parcelada envia o número de parcelas", () => {
    $("new-bill-btn").click();
    setValue("bill-description", "Notebook");
    setValue("bill-amount", "3000");
    $("bill-repeat").value = "installments";
    fire($("bill-repeat"), "change");
    expect($("bill-installments-wrap").classList.contains("hidden")).toBe(false);
    setValue("bill-installments", "10");
    $("bill-form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    expect(billActions.saveBill).toHaveBeenCalledWith(expect.objectContaining({ description: "Notebook", amount: 3000, repeat: "installments", installments: 10, dueDate: today }), null);
  });

  it("cartão mostra a fatura atual, o limite e abre a fatura com as parcelas", () => {
    const purchaseDate = shift(-1);
    ui.renderBillsData({ purchases: [{ id: "p1", cardId: "c1", description: "TV", category: "Outros", amount: 1200, installments: 3, purchaseDate }] });
    expect(text("cards-list")).toContain("Nubank");
    expect(text("cards-list").replace(/\s/g, " ")).toContain("Limite usado R$ 1.200,00 de R$ 5.000,00");

    document.querySelector('[data-card-open="c1"]').click();
    expect($("invoice-modal").classList.contains("hidden")).toBe(false);
    expect(text("invoice-items")).toContain("TV (1/3)");
    expect(text("invoice-total").replace(/\s/g, " ")).toBe("R$ 400,00");
    $("invoice-next").click();
    expect(text("invoice-items")).toContain("(2/3)");
    $("invoice-modal-close-btn").click();
    expect($("invoice-modal").classList.contains("hidden")).toBe(true);
  });

  it("compra no cartão: mostra o parcelamento e envia os dados", () => {
    document.querySelector('[data-card-purchase="c1"]').click();
    setValue("purchase-description", "Geladeira");
    setValue("purchase-amount", "1000");
    setValue("purchase-installments", "4");
    expect(text("purchase-installment-hint")).toMatch(/^4x de R\$\s250,00/);
    $("purchase-form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    expect(billActions.savePurchase).toHaveBeenCalledWith(expect.objectContaining({ cardId: "c1", description: "Geladeira", amount: 1000, installments: 4 }), null);
  });

  it("contas vencidas aparecem no sino", async () => {
    await new Promise((r) => setTimeout(r, 5));
    const titles = ui.getCurrentAlerts().map((a) => a.title);
    expect(titles).toContain("Conta vencida: Luz");
    expect(titles).toContain("Água vence amanhã");
  });
});

/* ---------------------------------------------------------------
   Dashboard: saldo projetado e reserva
--------------------------------------------------------------- */
describe("saldo projetado e reserva de emergência", () => {
  it("o saldo projetado considera as contas a vencer", () => {
    const today = new Date().toLocaleDateString("sv-SE");
    ui.updateKPIs([{ id: "t1", date: today, type: "income", amount: 3000, description: "Salário", category: "Salário" }], []);
    ui.renderBillsData({ bills: [{ id: "x", description: "Aluguel", amount: 1000, dueDate: today, paid: false }], cards: [], purchases: [], invoices: [] });
    ui.setPlanningData({ recurrences: [] });
    expect(text("proj-value").replace(/\s/g, " ")).toBe("R$ 2.000,00");
    expect(text("proj-upcoming")).toContain("Aluguel");
  });

  it("a reserva mostra quantos meses cobre", () => {
    const today = new Date().toLocaleDateString("sv-SE");
    const [y, m] = today.split("-").map(Number);
    const lastMonth = new Date(y, m - 2, 10).toLocaleDateString("sv-SE");
    ui.updateKPIs([{ id: "t2", date: lastMonth, type: "expense", amount: 2000, description: "Gastos", category: "Outros" }], [{ id: "g1", name: "Reserva", currentAmount: 8000, targetAmount: 12000 }]);
    ui.setPlanningData({ reserve: { sources: ["goal:g1"], extra: 0, targetMonths: 6 } });
    expect(text("reserve-months")).toBe("4,0 meses");
    expect(text("reserve-note").replace(/\s/g, " ")).toContain("Faltam R$ 4.000,00 para 6 meses");
  });
});

/* ---------------------------------------------------------------
   Modo privacidade
--------------------------------------------------------------- */
describe("modo privacidade", () => {
  it("esconde os valores e o botão avisa o estado", () => {
    ui.setPrivacy(false);
    $("privacy-toggle").click();
    expect(document.documentElement.classList.contains("privacy-on")).toBe(true);
    expect(privacyChanged).toHaveBeenCalled();
    expect(ui.formatCurrency(1234.5)).toBe("R$ •••••");
    expect(ui.maskMoneyText("Caíram R$ 58,00 hoje")).toBe("Caíram R$ ••••• hoje");
    expect($("privacy-toggle").getAttribute("aria-pressed")).toBe("true");
    expect(localStorage.getItem("aportfy_privacy")).toBe("1");

    $("privacy-toggle").click();
    expect(ui.formatCurrency(10).replace(/\s/g, " ")).toBe("R$ 10,00");
    expect($("privacy-toggle").getAttribute("aria-label")).toBe("Esconder valores");
  });
});

/* ---------------------------------------------------------------
   Exportar relatórios
--------------------------------------------------------------- */
describe("exportar relatórios", () => {
  it("CSV baixa as transações do período", async () => {
    const created = [];
    URL.createObjectURL = vi.fn((blob) => {
      created.push(blob);
      return "blob:x";
    });
    URL.revokeObjectURL = vi.fn();
    const clicked = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    ui.renderReports([
      { id: "r1", date: "2026-10-02", type: "expense", amount: 50, description: "Pizza", category: "Lazer" },
      { id: "r2", date: "2026-09-02", type: "expense", amount: 70, description: "Antiga", category: "Lazer" },
    ]);
    $("reports-period-filter").value = "all";
    fire($("reports-period-filter"), "change");
    $("reports-export-csv").click();
    expect(clicked).toHaveBeenCalled();
    const content = await created[0].text();
    expect(content).toContain("Pizza");
    expect(content).toContain("Antiga");
    clicked.mockRestore();
  });

  it("PDF usa a impressão do navegador só com a aba Relatórios", () => {
    window.print = vi.fn(() => expect(document.body.classList.contains("printing-reports")).toBe(true));
    $("reports-export-pdf").click();
    expect(window.print).toHaveBeenCalled();
    expect(text("reports-print-period")).toContain("Período:");
  });
});

/* ---------------------------------------------------------------
   Notificações e login com Google
--------------------------------------------------------------- */
describe("notificações e conta Google", () => {
  it("status das notificações controla os botões", () => {
    ui.renderPushStatus({ supported: true, enabled: false, permission: "default" });
    expect($("push-enable-btn").classList.contains("hidden")).toBe(false);
    expect($("push-disable-btn").classList.contains("hidden")).toBe(true);
    ui.renderPushStatus({ supported: true, enabled: true, permission: "granted" });
    expect(text("push-status")).toBe("Ativadas neste aparelho.");
    expect($("push-test-btn").classList.contains("hidden")).toBe(false);
    ui.renderPushStatus({ supported: false, enabled: false, permission: "unsupported" });
    expect($("push-enable-btn").classList.contains("hidden")).toBe(true);
  });

  it("quem entrou com Google confirma a exclusão sem senha", () => {
    accountHandlers.onDelete.mockClear();
    ui.renderAccountSecurity({ email: "a@gmail.com", emailVerified: true, providerData: [{ providerId: "google.com" }] });
    ui.openDeleteAccountModal();
    expect($("delete-account-password-wrap").classList.contains("hidden")).toBe(true);
    $("delete-account-form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    expect(accountHandlers.onDelete).toHaveBeenCalledWith(null);
    ui.closeDeleteAccountModal();
    ui.renderAccountSecurity({ email: "a@b.com", emailVerified: true, providerData: [{ providerId: "password" }] });
    expect($("delete-account-password-wrap").classList.contains("hidden")).toBe(false);
  });

  it("a tela de login tem o botão do Google", () => {
    expect($("google-login-btn").textContent).toContain("Continuar com Google");
  });
});

/* ---------------------------------------------------------------
   Um único ouvinte de clique por lista (delegação)
--------------------------------------------------------------- */
describe("cliques nas listas", () => {
  it("excluir um ativo confirma e chama a exclusão uma vez só, mesmo depois de vários redesenhos", () => {
    const onDelete = vi.fn();
    ui.onDeleteConfirm(onDelete);
    ui.bindDeleteModal(); // o modal de exclusão não é ligado no beforeAll dos outros testes
    goTo("investments");
    for (let i = 0; i < 5; i++) ui.renderInvestments(portfolio());
    document.querySelector(".delete-investment-btn").click();
    expect($("delete-modal").classList.contains("hidden")).toBe(false);
    $("delete-confirm-btn").click();
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onDelete).toHaveBeenCalledWith(expect.any(String), "investment");
    goTo("dashboard");
  });

  it("o botão certo é o que age (o dado vem da lista mais recente)", () => {
    const handler = vi.fn();
    ui.onEditInvestment?.(handler);
    goTo("investments");
    ui.renderInvestments([inv("1", "TVRI11", "FIIs", 85, 95, 98, "2026-03-10")]);
    ui.renderInvestments([inv("2", "PETR4", "Ações", 20, 30, 36, "2026-05-02")]);
    const buttons = document.querySelectorAll(".edit-investment-btn");
    expect(buttons).toHaveLength(1);
    buttons[0].click();
    if (ui.onEditInvestment) expect(handler).toHaveBeenCalledWith(expect.objectContaining({ ticker: "PETR4" }));
    goTo("dashboard");
  });

  it("transações: editar e excluir funcionam depois de redesenhar a tabela", () => {
    const handler = vi.fn();
    ui.onEditTransaction(handler);
    const txs = [{ id: "x1", type: "expense", description: "Pizza", amount: 40, category: "Lazer", date: "2026-10-02" }];
    ui.renderTransactionsTable(txs);
    ui.renderTransactionsTable(txs);
    const edit = $("transactions-tbody").querySelector(".edit-row-btn");
    edit.click();
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(expect.objectContaining({ id: "x1" }));
  });
});

describe("listas não piscam a cada atualização", () => {
  it("o fade de entrada só acontece na primeira vez que a lista aparece", () => {
    const txs = [{ id: "f1", type: "expense", description: "Pizza", amount: 40, category: "Lazer", date: "2026-10-02" }];
    $("transactions-tbody").innerHTML = "";
    ui.renderTransactionsTable(txs);
    expect($("transactions-tbody").querySelector("tr").classList.contains("animate-fade-in")).toBe(true);
    // chegou um dado novo em tempo real: a lista é redesenhada, mas as linhas já estão na tela
    ui.renderTransactionsTable([...txs, { id: "f2", type: "income", description: "Extra", amount: 90, category: "Outros", date: "2026-10-03" }]);
    const rows = [...$("transactions-tbody").querySelectorAll("tr")];
    expect(rows).toHaveLength(2);
    expect(rows.some((r) => r.classList.contains("animate-fade-in"))).toBe(false);
  });
});

describe("tabela de proventos paginada", () => {
  it("mostra 100 por vez e carrega mais sob demanda", () => {
    goTo("investments");
    const many = Array.from({ length: 250 }, (_, i) => ({ id: `p${i}`, ticker: "TVRI11", type: "Rendimento", amount: 1, date: `2026-0${(i % 9) + 1}-10` }));
    ui.renderDividendsData(many);
    $("div-month-filter").value = "all";
    fire($("div-month-filter"), "change");
    expect($("dividends-tbody").children).toHaveLength(100);
    expect($("div-more-wrap").classList.contains("hidden")).toBe(false);
    expect(text("div-more-remaining")).toBe("(150)");
    $("div-more-btn").click();
    expect($("dividends-tbody").children).toHaveLength(200);
    $("div-more-btn").click();
    expect($("dividends-tbody").children).toHaveLength(250);
    expect($("div-more-wrap").classList.contains("hidden")).toBe(true);
    ui.renderDividendsData([]);
    goTo("dashboard");
  });
});

describe("radar do mercado (tela)", () => {
  const overview = () => ({
    updatedAt: "2026-11-03T15:00:00Z",
    acoes: { up: [{ ticker: "AAAA3", name: "Boa SA", price: 10.5, change: 5.25 }], down: [{ ticker: "DDDD4", name: "Cai SA", price: 20, change: -7.1 }] },
    fiis: { up: [], down: [{ ticker: "MXRF11", name: "FII MAXI", price: 9.5, change: -3.49 }] },
    tesouro: [{ nome: "Tesouro Selic 2031", tipo: "selic", taxa: 0.1, vencimento: "2031-03-01" }],
    taxas: { selic: 13.75, cdi: 13.65, ipca: 4.58 },
  });
  const indices = () => ({ ibov: [["2025-10-30", 100000], ["2026-10-29", 120000], ["2026-10-30", 126000]], ifix: [["2026-10-30", 3500]] });

  it("mostra índices, altas e baixas, renda fixa e o aviso quando não há FII em alta", () => {
    ui.renderRadar({ overview: overview(), indices: indices() });
    expect(text("radar-indices")).toContain("Ibovespa");
    expect(text("radar-indices")).toContain("126.000");
    expect(text("radar-indices")).toContain("+5,00%"); // dia
    expect(text("radar-movers")).toContain("AAAA3");
    expect(text("radar-movers")).toContain("+5,25%");
    expect(text("radar-movers")).toContain("-7,10%");
    expect(text("radar-movers")).toContain("Nenhuma em alta entre as mais negociadas.");
    expect(text("radar-fixed")).toContain("Tesouro Selic 2031");
    expect(text("radar-fixed")).toContain("109,1% do CDI");
    expect(text("radar-status")).toContain("Atualizado às");
  });

  it("se uma parte falha, mostra 'indisponível' só nela", () => {
    ui.renderRadar({ overview: { ...overview(), acoes: null }, indices: null });
    expect(text("radar-indices")).toContain("Indisponível");
    expect(text("radar-movers")).toContain("Indisponível");
    expect(text("radar-movers")).toContain("MXRF11"); // FIIs seguem
    expect(text("radar-fixed")).toContain("Selic");
  });

  it("a aba se chama Radar", () => {
    expect(document.querySelector('.nav-item[data-view="news"] .sidebar-label').textContent).toBe("Radar");
    goTo("news");
    expect(text("page-title")).toBe("Radar do Mercado");
    goTo("dashboard");
  });
});

describe("radar: carregamento por partes", () => {
  it("parte ainda carregando mostra 'Carregando…'; só falha mostra 'Indisponível'", () => {
    ui.renderRadar({ overview: undefined, indices: undefined });
    expect(text("radar-indices")).toContain("Carregando");
    expect(text("radar-movers")).toContain("Carregando");
    expect(text("radar-fixed")).toContain("Carregando");
    expect(text("radar-indices")).not.toContain("Indisponível");

    ui.renderRadar({ overview: undefined, indices: { ibov: [["2026-10-29", 100], ["2026-10-30", 101]], ifix: [["2026-10-30", 3500]] } });
    expect(text("radar-indices")).toContain("Ibovespa"); // índices já apareceram
    expect(text("radar-movers")).toContain("Carregando"); // altas/baixas ainda não

    ui.renderRadar({ overview: null, indices: null });
    expect(text("radar-indices")).toContain("Indisponível");
    expect(text("radar-fixed")).toContain("Indisponível");
  });
});

describe("análise de ativos (tela)", () => {
  const data = {
    updatedAt: "2026-11-03T15:00:00Z",
    fiis: [
      { ticker: "AAAA11", segmento: "Papel", preco: 10, dy: 12, pvp: 0.9, vacancia: null, capRate: null, liquidez: 900000 },
      { ticker: "BBBB11", segmento: "Logística", preco: 100, dy: 8, pvp: 1.1, vacancia: 3, capRate: 8, liquidez: 800000 },
    ],
    acoes: [{ ticker: "CCCC3", preco: 20, pl: 5, pvp: 1, dy: 6, roe: 15, roic: 12, mLiquida: 10, dividaPl: 0.5, cresc5a: 8, liquidez: 5000000 }],
  };
  beforeAll(() => ui.bindAnalysis());
  const rows = () => [...document.querySelectorAll("#analysis-table tbody tr")].map((r) => r.firstElementChild.textContent.trim());

  it("lista FIIs, filtra por segmento e ordena pelo cabeçalho", () => {
    ui.setAnalysisData(data);
    expect(rows()).toEqual(["AAAA11", "BBBB11"]); // DY maior primeiro
    document.querySelector("[data-analysis-sort='pvp']").click();
    expect(rows()).toEqual(["AAAA11", "BBBB11"]); // P/VP menor primeiro
    const seg = document.querySelector("[data-analysis-segment]");
    seg.value = "Logística";
    seg.dispatchEvent(new Event("input", { bubbles: true }));
    expect(rows()).toEqual(["BBBB11"]);
    expect(text("analysis-count")).toBe("1 de 2");
  });

  it("troca para ações e mostra indisponível quando a lista falha", () => {
    ui.setAnalysisData(data);
    document.querySelector("[data-analysis-tab='acoes']").click();
    expect(rows()).toEqual(["CCCC3"]);
    ui.setAnalysisData({ ...data, acoes: null });
    expect(text("analysis-table")).toContain("Indisponível");
    document.querySelector("[data-analysis-tab='fiis']").click();
  });
});

describe("ficha do ativo (tela)", () => {
  const row = { ticker: "AAAA11", segmento: "Papel", preco: 10, dy: 12, pvp: 0.9, vacancia: null, capRate: null, mercado: 1e9, liquidez: 900000 };

  it("abre com os indicadores, mostra proventos e ignora resposta de outro ativo", () => {
    ui.bindAssetSheet();
    ui.openAssetSheet({ ticker: "AAAA11", kind: "fiis", row, owned: true });
    expect($("asset-modal").classList.contains("hidden")).toBe(false);
    expect(text("asset-title")).toBe("AAAA11");
    expect(text("asset-indicators")).toContain("Papel");
    expect(text("asset-dividends")).toContain("Carregando");

    ui.setAssetDividends("OUTRO11", { ok: true, dividends: [] }, 10);
    expect(text("asset-dividends")).toContain("Carregando");

    const today = new Date().toLocaleDateString("sv-SE");
    ui.setAssetDividends("AAAA11", { ok: true, dividends: [{ type: "Rendimento", rate: 0.1, paymentDate: today }] }, 10);
    expect(text("asset-dividends")).toContain("Rendimento");
    ui.setAssetHistory("AAAA11", { ok: false });
    expect(text("asset-stats")).toContain("indisponível");

    $("asset-close-btn").click();
    expect($("asset-modal").classList.contains("hidden")).toBe(true);
  });

  it("clicar no ticker da Análise chama onOpen com a linha", () => {
    const onOpen = vi.fn();
    ui.bindAnalysis({ onOpen });
    const seg = document.querySelector("[data-analysis-segment]");
    seg.value = ""; // o teste da Análise deixou "Logística" escolhido
    seg.dispatchEvent(new Event("input", { bubbles: true }));
    ui.setAnalysisData({ updatedAt: "2026-11-03T15:00:00Z", fiis: [row], acoes: [] });
    document.querySelector("[data-analysis-open='AAAA11']").click();
    expect(onOpen).toHaveBeenCalledWith("AAAA11", "fiis", row, false);
  });
});

describe("indicadores da carteira (tela)", () => {
  const own = (ticker, category, quantity, currentPrice) => ({ ticker, category, quantity, avgPrice: currentPrice, currentPrice });
  const fund = { fiis: [{ ticker: "AAAA11", dy: 12, pvp: 0.9, vacancia: null }], acoes: [] };

  it("some sem FIIs/ações, mostra carregando, depois médias e a ficha ao clicar", () => {
    const onOpen = vi.fn();
    ui.bindPortfolioIndicators({ onOpen });
    ui.setPortfolioFundamentals(undefined);
    ui.renderInvestments([own("BTC", "Criptomoedas", 1, 10)]);
    expect($("inv-indicators").classList.contains("hidden")).toBe(true);

    ui.renderInvestments([own("AAAA11", "FIIs", 10, 10), own("ZZZZ11", "FIIs", 1, 10)]);
    expect(text("inv-ind-table")).toContain("Carregando");

    ui.setPortfolioFundamentals(fund);
    expect(text("inv-ind-kpis")).toContain("DY médio · FIIs");
    expect(ui.portfolioNeedsEtfs()).toBe(true); // ZZZZ11 pode ser um ETF
    expect(text("inv-ind-note")).not.toContain("ZZZZ11");
    ui.setPortfolioEtfs([]);
    expect(ui.portfolioNeedsEtfs()).toBe(false);
    expect(text("inv-ind-note")).toContain("ZZZZ11");
    document.querySelector("[data-ind-open='AAAA11']").click();
    expect(onOpen).toHaveBeenCalledWith("AAAA11", "fiis", fund.fiis[0], true);

    ui.setPortfolioFundamentals(null);
    expect(text("inv-ind-table")).toContain("indisponíveis");
    ui.renderInvestments([]);
  });
});

describe("ETFs na Análise (tela)", () => {
  const etfs = [
    { ticker: "BOVA11", nome: "ISHARES IBOVESPA", segmento: "Ações Brasil", preco: 100, liquidez: 9e6, r1m: 1, r6m: 5, r12m: 10, vol: 25, drawdown: -20 },
    { ticker: "IVVB11", nome: "ISHARES S&P 500", segmento: "Exterior", preco: 300, liquidez: 8e6, r1m: -1, r6m: 6, r12m: 14, vol: 15, drawdown: -13 },
  ];
  const rows = () => [...document.querySelectorAll("#analysis-table tbody tr")].map((r) => r.firstElementChild.textContent.trim());

  it("mostra carregando, lista por retorno 12m e filtra por classe", () => {
    const onTab = vi.fn();
    ui.bindAnalysis({ onTab });
    ui.setEtfData(undefined);
    document.querySelector("[data-analysis-tab='etfs']").click();
    expect(onTab).toHaveBeenCalledWith("etfs");
    expect(text("analysis-table")).toContain("Carregando");

    ui.setEtfData({ updatedAt: "2026-11-03T15:00:00Z", etfs });
    expect(rows()).toEqual(["IVVB11", "BOVA11"]); // maior retorno em 12 meses primeiro
    expect(text("analysis-status")).toContain("Yahoo");
    const seg = document.querySelector("[data-analysis-segment]");
    seg.value = "Exterior";
    seg.dispatchEvent(new Event("input", { bubbles: true }));
    expect(rows()).toEqual(["IVVB11"]);
    seg.value = "";
    seg.dispatchEvent(new Event("input", { bubbles: true }));

    ui.setEtfData(null);
    expect(text("analysis-table")).toContain("Indisponível");
    document.querySelector("[data-analysis-tab='fiis']").click();
  });
});

describe("favoritos e alertas (tela)", () => {
  const row = { ticker: "AAAA11", segmento: "Papel", preco: 10, dy: 12, pvp: 0.9, vacancia: null, capRate: null, mercado: 1e9, liquidez: 900000 };
  const handlers = { onToggle: vi.fn(), onSaveAlerts: vi.fn() };

  it("a estrela pede para favoritar e a aba Favoritos mostra o ativo com seus alertas", () => {
    ui.bindWatchlist(handlers);
    ui.bindAnalysis({});
    ui.setAnalysisData({ updatedAt: "2026-11-03T15:00:00Z", fiis: [row], acoes: [] });
    document.querySelector("[data-analysis-tab='fiis']").click();
    const seg = document.querySelector("[data-analysis-segment]");
    seg.value = "";
    seg.dispatchEvent(new Event("input", { bubbles: true }));
    document.querySelector("[data-analysis-watch='AAAA11']").click();
    expect(handlers.onToggle).toHaveBeenCalledWith("AAAA11", "fiis", false);

    document.querySelector("[data-analysis-tab='favoritos']").click();
    expect(text("analysis-table")).toContain("Nenhum favorito");
    ui.setWatchlist([{ ticker: "AAAA11", kind: "fiis", alerts: [{ metric: "pvp", op: "lt", value: 0.9, on: false }] }]);
    expect([...document.querySelectorAll("#analysis-table tbody tr")].map((r) => r.firstElementChild.textContent.trim())).toEqual(["AAAA11"]);
    expect(text("analysis-table")).toContain("FII");
    document.querySelector("[data-analysis-watch='AAAA11']").click();
    expect(handlers.onToggle).toHaveBeenLastCalledWith("AAAA11", "fiis", true);
    document.querySelector("[data-analysis-tab='fiis']").click();
  });

  it("na ficha: cria e remove alertas, também para ETFs", () => {
    ui.bindAssetSheet();
    ui.setWatchlist([{ ticker: "AAAA11", kind: "fiis", alerts: [{ metric: "pvp", op: "lt", value: 0.9, on: false }] }]);
    ui.openAssetSheet({ ticker: "AAAA11", kind: "fiis", row, owned: false });
    expect($("asset-alerts").classList.contains("hidden")).toBe(false);
    expect(text("asset-alerts-list")).toContain("P/VP abaixo de 0,9");
    expect($("asset-watch-btn").getAttribute("aria-pressed")).toBe("true");

    $("asset-alert-metric").value = "dy";
    $("asset-alert-op").value = "gt";
    $("asset-alert-value").value = "13";
    $("asset-alert-add-btn").click();
    expect(handlers.onSaveAlerts).toHaveBeenLastCalledWith("AAAA11", "fiis", [
      { metric: "pvp", op: "lt", value: 0.9, on: false },
      { metric: "dy", op: "gt", value: 13, on: false },
    ]);
    document.querySelector("[data-alert-remove='0']").click();
    expect(handlers.onSaveAlerts).toHaveBeenLastCalledWith("AAAA11", "fiis", []);

    $("asset-alert-value").value = "";
    const calls = handlers.onSaveAlerts.mock.calls.length;
    $("asset-alert-add-btn").click(); // sem valor: não cria
    expect(handlers.onSaveAlerts.mock.calls.length).toBe(calls);

    $("asset-close-btn").click();
    ui.openAssetSheet({ ticker: "BOVA11", kind: "etfs", row: { ticker: "BOVA11", preco: 100 }, owned: false });
    expect($("asset-alerts").classList.contains("hidden")).toBe(false);
    expect($("asset-alert-metric").textContent).toContain("Retorno 12m");
    $("asset-close-btn").click();
    ui.setWatchlist([]);
  });
});

describe("comparar ativos (tela)", () => {
  const fii = (ticker, dy, pvp) => ({ ticker, segmento: "Papel", preco: 10, dy, pvp, vacancia: null, capRate: null, mercado: 1e9, liquidez: 900000 });
  const list = ["AAAA11", "BBBB11", "CCCC11", "DDDD11", "EEEE11"].map((t, i) => fii(t, 8 + i, 1 + i / 10));
  const box = (t) => document.querySelector(`[data-analysis-compare='${t}']`);
  const tick = (t) => {
    box(t).checked = !box(t).checked;
    box(t).dispatchEvent(new Event("change", { bubbles: true }));
  };

  it("marca até 4, abre a comparação e destaca o melhor de cada linha", () => {
    const onCompare = vi.fn();
    ui.bindAnalysis({ onCompare });
    ui.bindCompareSheet();
    ui.setAnalysisData({ updatedAt: "2026-11-03T15:00:00Z", fiis: list, acoes: [] });
    document.querySelector("[data-analysis-tab='fiis']").click();
    expect($("analysis-compare-bar").classList.contains("hidden")).toBe(true);

    tick("AAAA11");
    expect($("analysis-compare-btn").disabled).toBe(true);
    tick("BBBB11");
    expect($("analysis-compare-btn").disabled).toBe(false);
    tick("CCCC11");
    tick("DDDD11");
    tick("EEEE11"); // o 5º é recusado
    expect(box("EEEE11").checked).toBe(false);

    $("analysis-compare-btn").click();
    const items = onCompare.mock.calls[0][0];
    expect(items.map((i) => i.ticker)).toEqual(["AAAA11", "BBBB11", "CCCC11", "DDDD11"]);

    ui.openCompareSheet(items);
    expect($("compare-modal").classList.contains("hidden")).toBe(false);
    expect(text("compare-table")).toContain("P/VP");
    expect(text("compare-table")).not.toContain("Vacância"); // linha sem nenhum valor some
    const dyCells = [...document.querySelectorAll("#compare-table tbody tr")].find((r) => r.firstElementChild.textContent === "Dividend yield").querySelectorAll("td.text-emerald-400");
    expect(dyCells).toHaveLength(1); // só o maior DY
    ui.setCompareHistory(["OUTRO"], []); // resposta de outra comparação: ignorada
    expect(text("compare-status")).toContain("Carregando");
    ui.setCompareHistory(items.map((i) => i.ticker), []);
    expect(text("compare-status")).toContain("indisponível");
    $("compare-close-btn").click();
    expect($("compare-modal").classList.contains("hidden")).toBe(true);

    $("analysis-compare-clear").click();
    expect($("analysis-compare-bar").classList.contains("hidden")).toBe(true);
  });
});

describe("radar: dia só de queda", () => {
  it("sem nenhuma em alta, mostra as que menos caíram em vez de uma lista vazia", () => {
    const down = [{ ticker: "AAAA11", name: "FII A", price: 10, change: -1 }];
    ui.renderRadar({
      overview: { updatedAt: "2026-11-03T15:00:00Z", acoes: { up: [], down: [] }, fiis: { up: [], down, mildUp: down }, tesouro: [], taxas: {} },
      indices: null,
    });
    expect(text("radar-movers")).toContain("Menores quedas (nenhuma em alta hoje)");
    expect(text("radar-movers")).toContain("AAAA11");
  });
});
