// Assistente, extrato, calendário, conquistas, relatórios novos e retrospectiva.
import { test, expect } from "@playwright/test";
import { openApp, readCollection, iso, UID } from "./helpers.js";

const SHOTS = process.env.E2E_SHOTS; // pasta para prints (opcional, só para conferir o visual)
const shot = (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });

const month = (offset) => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const seed = {};
[-3, -2, -1, 0].forEach((m, i) => {
  seed[`users/${UID}/transactions/s${i}`] = { description: "Salário", amount: 5000, type: "income", category: "Salário", date: `${month(m)}-05` };
  seed[`users/${UID}/transactions/n${i}`] = { description: "Netflix", amount: 55.9, type: "expense", category: "Lazer", date: `${month(m)}-10` };
  seed[`users/${UID}/transactions/m${i}`] = { description: "Mercado", amount: m === 0 ? 1400 : 600, type: "expense", category: "Alimentação", date: `${month(m)}-02` };
});
seed[`users/${UID}/bills/b1`] = { description: "Conta de luz", amount: 180, category: "Moradia", dueDate: `${month(0)}-25`, paid: false, paidAt: null, recurring: false };

test.describe("assistente e relatórios novos", () => {
  test("assistente lança a compra do mercado com itens e o salário", async ({ page }) => {
    await openApp(page, { seed });
    await page.locator(".nav-item[data-view=\"assistant\"]").click();
    await expect(page.locator("#view-assistant")).toBeVisible();
    await page.fill("#assistant-input", "Fiz uma compra ontem no mercado de 50 reais, nela foi 20 reais em carne de gado e 30 reais em carne de frango");
    await page.keyboard.press("Enter");
    await expect(page.locator(".assistant-item")).toHaveCount(2);
    await shot(page, "assistant-preview");
    await page.locator('[data-act="confirm"]').click();
    await expect(page.locator("#assistant-log")).toContainText("2 ações feitas");

    await page.fill("#assistant-input", "hoje recebi meu salario de 1500 reais");
    await page.keyboard.press("Enter");
    await page.locator('[data-act="confirm"]').last().click();
    await expect(page.locator("#assistant-log")).toContainText("Feito");

    const saved = await readCollection(page, `users/${UID}/transactions`);
    expect(saved.filter((t) => t.description?.startsWith("Carne")).map((t) => [t.description, t.amount, t.category, t.date])).toEqual([
      ["Carne de gado (Mercado)", 20, "Alimentação", iso(-1)],
      ["Carne de frango (Mercado)", 30, "Alimentação", iso(-1)],
    ]);
    expect(saved.find((t) => t.amount === 1500)).toMatchObject({ type: "income", category: "Salário", date: iso(0) });

    // Os avisos do banco em rajada viram um redesenho só depois de 150 ms (js/gate.js).
    await page.waitForTimeout(400);
    await page.fill("#assistant-input", "quanto gastei com carne ontem?"); // "ontem": vale até no dia 1º do mês
    await page.keyboard.press("Enter");
    await expect(page.locator(".assistant-msg.is-bot").last()).toContainText("50,00");
    await shot(page, "assistant-done");

    // Desfazer remove o que acabou de entrar.
    await page.locator('[data-act="undo"]').first().click();
    await expect.poll(async () => (await readCollection(page, `users/${UID}/transactions`)).filter((t) => t.description?.startsWith("Carne")).length).toBe(0);
  });

  test("extrato, calendário, conquistas e relatórios mostram os dados", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await openApp(page, { seed });

    await page.locator('.nav-item[data-view="statement"]').click();
    await expect(page.locator("#statement-list .stmt-day").first()).toBeVisible();
    await expect(page.locator("#statement-list")).toContainText("Saldo do dia");
    await page.fill("#statement-search", "netflix");
    await expect(page.locator("#statement-list .stmt-row")).toHaveCount(4);
    await page.fill("#statement-search", "");
    await shot(page, "statement");

    await page.locator('.nav-item[data-view="calendar"]').click();
    await page.locator(`[data-cal-day="${month(0)}-25"]`).click();
    await expect(page.locator("#cal-dialog")).toBeVisible();
    await expect(page.locator("#cal-day-list")).toContainText("Conta de luz");
    await page.waitForTimeout(400);
    await shot(page, "calendar-dialog");
    await page.keyboard.press("Escape");
    await expect(page.locator("#cal-dialog")).toBeHidden();
    await shot(page, "calendar");

    await page.locator('.nav-item[data-view="achievements"]').click();
    await expect(page.locator("#ach-grid .ach-card.is-done").first()).toBeVisible();
    await expect(page.locator("#score-value")).not.toHaveText("—");
    await expect(page.locator("#profile-showcase .showcase-badge").first()).toBeVisible();
    await expect(page.locator("#profile-level-title")).toContainText("Nível");
    // Foto de perfil: aparece no cartão e na barra lateral e fica salva na conta.
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
    await page.setInputFiles("#profile-photo-input", { name: "eu.png", mimeType: "image/png", buffer: png });
    await expect(page.locator("#profile-photo img")).toBeVisible();
    await expect(page.locator("#profile-avatar img")).toHaveCount(1);
    await expect(page.locator("#settings-photo img")).toHaveCount(1);
    await expect.poll(async () => (await readCollection(page, `users/${UID}/settings`)).find((d) => d.photo)?.photo?.slice(0, 15)).toBe("data:image/jpeg");
    await shot(page, "achievements");

    await page.locator('.nav-item[data-view="reports"]').click();
    await expect(page.locator("#report-subscriptions")).toContainText("Netflix");
    await expect(page.locator("#report-anomalies")).toContainText("Alimentação");
    await expect(page.locator("#report-503020 .rule-bar")).toBeVisible();
    await expect(page.locator("#report-annual .heatmap")).toBeVisible();
    await shot(page, "reports");
    await page.locator("#report-annual").scrollIntoViewIfNeeded();
    await shot(page, "reports-annual");

    await page.locator("#reports-wrapped").click();
    await expect(page.locator("#wrapped")).toBeVisible();
    await expect(page.locator("#wrapped-slide")).toContainText("Retrospectiva");
    await page.locator("#wrapped-next").click();
    await expect(page.locator("#wrapped-slide")).toContainText("gastou");
    await shot(page, "wrapped");
    await page.keyboard.press("Escape");
    await expect(page.locator("#wrapped")).toBeHidden();
  });

  test("importa extrato CSV sem duplicar", async ({ page }) => {
    await openApp(page, { seed });
    await page.locator('.nav-item[data-view="statement"]').click();
    page.on("dialog", (d) => d.accept());
    const csv = `Data,Valor,Identificador,Descrição\n02/${month(0).slice(5)}/${month(0).slice(0, 4)},-1400.00,x,Mercado\n03/${month(0).slice(5)}/${month(0).slice(0, 4)},-32.50,y,Uber *Trip`;
    await page.setInputFiles("#statement-import-file", { name: "nubank.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
    await expect(page.locator("#statement-list")).toContainText("Uber *Trip");
    const saved = await readCollection(page, `users/${UID}/transactions`);
    expect(saved.filter((t) => t.description === "Uber *Trip")).toMatchObject([{ amount: 32.5, type: "expense", category: "Transporte" }]);
    expect(saved.filter((t) => t.description === "Mercado")).toHaveLength(4);
  });
});

test.describe("previsão, IR e celular", () => {
  test("Dashboard mostra o mês que vem e o Histórico o informe de IR", async ({ page }) => {
    await openApp(page, {
      seed: {
        ...seed,
        [`users/${UID}/investments/i1`]: { ticker: "MXRF11", category: "FIIs", quantity: 100, avgPrice: 10, purchases: [{ date: "2025-03-01", quantity: 100, price: 10 }] },
      },
    });
    await expect(page.locator("#proj-forecast")).toContainText("Mês que vem");
    await page.locator('.nav-item[data-view="history"]').click();
    await page.locator("#ir-year").selectOption("2025");
    await expect(page.locator("#ir-body")).toContainText("100 cotas de MXRF11");
  });

  test("no celular a barra inferior navega e abre o assistente", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openApp(page, { seed });
    await page.locator('#bottom-nav [data-view="transactions"]').click();
    await expect(page.locator("#view-transactions")).toBeVisible();
    await expect(page.locator('#bottom-nav [data-view="transactions"]')).toHaveClass(/is-active/);
    await page.locator("#bottom-assistant").click();
    await expect(page.locator("#view-assistant")).toBeVisible();
  });
});

test.describe("assistente com IA (simulada) em todo o app", () => {
  test("cria conta, meta, compra no cartão e compra de ativo; desfazer remove tudo", async ({ page }) => {
    let sent = null;
    await openApp(page, {
      seed: { ...seed, [`users/${UID}/cards/c1`]: { name: "Nubank", limit: 5000, closingDay: 1, dueDay: 8 } },
      routes: (p) =>
        p.route("**/api/assistente", async (route) => {
          sent = route.request().postDataJSON();
          await route.fulfill({
            contentType: "application/json",
            body: JSON.stringify({
              answer: "Vou criar isso para você.",
              actions: [
                { kind: "bill", description: "Internet", amount: 120, category: "Moradia", date: iso(10), repeat: "monthly", installments: 2 },
                { kind: "goal", description: "Viagem", amount: 5000, date: null },
                { kind: "card_purchase", ref: "Nubank", description: "Celular", amount: 2400, category: "Outros", date: iso(0), installments: 12 },
                { kind: "investment_buy", ticker: "MXRF11", category: "FIIs", quantity: 10, price: 10.5, date: iso(0) },
              ],
            }),
          });
        }),
    });
    await page.locator(".nav-item[data-view=\"assistant\"]").click();
    // Escolhe o modelo e a força: vão junto no pedido e ficam salvos.
    await page.locator('[data-ai-model="sonnet"]').click();
    await page.locator("#assistant-effort").fill("2");
    await expect(page.locator("#assistant-effort-out")).toHaveText("Forte");
    await expect(page.locator("#assistant-status")).toContainText("Sonnet 5.5");
    await shot(page, "assistant-tab");
    await page.fill("#assistant-input", "faz tudo isso");
    await page.keyboard.press("Enter");
    await expect(page.locator(".assistant-item")).toHaveCount(4);
    expect(sent).toMatchObject({ model: "sonnet", effort: "high" });
    // A IA recebeu o resumo de todo o app.
    expect(sent.context).toContain("## Cartões");
    expect(sent.context).toContain("Nubank");
    await page.locator('[data-act="confirm"]').click();
    await expect(page.locator("#assistant-log")).toContainText("4 ações feitas");

    const col = (name) => readCollection(page, `users/${UID}/${name}`);
    expect((await col("bills")).find((b) => b.description === "Internet")).toMatchObject({ amount: 120, recurring: true });
    expect((await col("goals")).find((g) => g.name === "Viagem")).toMatchObject({ targetAmount: 5000, currentAmount: 0 });
    expect((await col("cardPurchases")).find((x) => x.description === "Celular")).toMatchObject({ cardId: "c1", installments: 12 });
    expect((await col("investments")).find((i) => i.ticker === "MXRF11")).toMatchObject({ quantity: 10, avgPrice: 10.5 });

    await page.locator('[data-act="undo"]').click();
    await expect.poll(async () => (await col("goals")).length + (await col("bills")).filter((b) => b.description === "Internet").length + (await col("cardPurchases")).length + (await col("investments")).length).toBe(0);
  });

  test("com a IA grátis, esconde modelo e força do Claude e mostra o cartão da IA grátis", async ({ page }) => {
    await openApp(page, { seed, routes: (p) => p.route("**/api/assistente", (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify({ ai: "free" }) })) });
    await page.locator(".nav-item[data-view=\"assistant\"]").click();
    await expect(page.locator("#assistant-free")).toBeVisible();
    await expect(page.locator("#assistant-models")).toBeHidden();
    await expect(page.locator("#assistant-effort")).toBeHidden();
    await expect(page.locator("#assistant-status")).toContainText("IA grátis");
    await shot(page, "ia-gratis");
  });

  test("conversas ficam salvas na conta, reabrem e apagam; o assistente aceita PDF", async ({ page }) => {
    await openApp(page, { seed: { ...seed, [`users/${UID}/goals/g1`]: { name: "Viagem", targetAmount: 5000, currentAmount: 1200 } } });
    await page.locator(".nav-item[data-view=\"assistant\"]").click();
    await expect(page.locator("#assistant-photo")).toHaveAttribute("accept", /application\/pdf/);
    await page.fill("#assistant-input", "como estão minhas metas?");
    await page.keyboard.press("Enter");
    await expect(page.locator(".assistant-msg.is-bot").last()).toContainText("Viagem");
    const chats = () => readCollection(page, `users/${UID}/chats`);
    await expect.poll(async () => (await chats()).map((c) => c.title)).toEqual(["como estão minhas metas?"]);
    await expect(page.locator(".assistant-chat-item")).toHaveCount(1);

    await page.locator("#assistant-new").click();
    await expect(page.locator(".assistant-msg.is-user")).toHaveCount(0);
    await page.locator("[data-chat-open]").first().click();
    await expect(page.locator(".assistant-msg.is-bot").last()).toContainText("Viagem");

    page.once("dialog", (d) => d.accept());
    await page.locator("[data-chat-del]").first().click();
    await expect.poll(async () => (await chats()).length).toBe(0);
    await expect(page.locator(".assistant-chat-item")).toHaveCount(0);
  });

  test("sem IA, responde sobre metas e contas com os dados do app", async ({ page }) => {
    await openApp(page, { seed: { ...seed, [`users/${UID}/goals/g1`]: { name: "Viagem", targetAmount: 5000, currentAmount: 1200 } } });
    await page.locator(".nav-item[data-view=\"assistant\"]").click();
    await page.fill("#assistant-input", "como estão minhas metas?");
    await page.keyboard.press("Enter");
    await expect(page.locator(".assistant-msg.is-bot").last()).toContainText("Viagem");
    await page.fill("#assistant-input", "quais contas vencem?");
    await page.keyboard.press("Enter");
    await expect(page.locator(".assistant-msg.is-bot").last()).toContainText("Conta de luz");
  });

  test("sem IA, responde a cotação de um FII com dados do mercado", async ({ page }) => {
    await openApp(page, { seed });
    await page.route("**/api/ativo?**", (r) => r.fulfill({ json: { ticker: "VGIA11", name: "Valora CRA", price: 8.31, closes: [["2026-11-27", 8.2], ["2026-11-28", 8.25]] } }));
    await page.route("**/api/fundamentos", (r) => r.fulfill({ json: { fiis: [{ ticker: "VGIA11", dy: 0, pvp: 0.86, segmento: "Outros" }], acoes: [] } }));
    await page.route("**/api/proventos?**", (r) => r.fulfill({ json: { dividends: [{ label: "RENDIMENTO", rate: 0.12, paymentDate: "2026-01-19" }] } }));
    await page.locator('.nav-item[data-view="assistant"]').click();
    await page.fill("#assistant-input", "você consegue me falar quanto está o preço da cota do VGIA11?");
    await page.keyboard.press("Enter");
    const last = page.locator(".assistant-msg.is-bot").last();
    await expect(last).toContainText("VGIA11 — Valora CRA");
    await expect(last).toContainText("8,31");
    await expect(last).toContainText("P/VP 0,86");
    await expect(last).not.toContainText("Você gastou");
    await shot(page, "assistant-market");
  });

  test("sem IA, continua o assunto, calcula, lembra e busca na Wikipédia", async ({ page }) => {
    await openApp(page, { seed });
    await page.route("https://pt.wikipedia.org/**", (r) => r.fulfill({ json: { query: { pages: { 1: { title: "Santos Dumont", extract: "Alberto Santos-Dumont foi um inventor brasileiro.", fullurl: "https://pt.wikipedia.org/wiki/Santos_Dumont" } } } } }));
    await page.waitForTimeout(400);
    await page.locator('.nav-item[data-view="assistant"]').click();
    const ask = async (text) => (await page.fill("#assistant-input", text), await page.keyboard.press("Enter"));
    const last = () => page.locator(".assistant-msg.is-bot").last();
    await ask("quanto gastei com mercado esse mês?");
    await expect(last()).toContainText("1.400,00");
    await ask("e no mês passado?");
    await expect(last()).toContainText("600,00");
    await ask("quanto rende 1000 a 1% ao mês por 12 meses?");
    await expect(last()).toContainText("1.126,83");
    await ask("o que é CDI?");
    await expect(last()).toContainText("régua da renda fixa");
    await ask("lembre que o aluguel vence dia 5");
    await ask("quem foi Santos Dumont?");
    await expect(last()).toContainText("inventor brasileiro");
    await shot(page, "assistant-brain");

    // Depois de recarregar, a conversa e a memória continuam.
    await page.reload();
    await page.locator('.nav-item[data-view="assistant"]').click();
    await expect(page.locator("#assistant-log")).toContainText("inventor brasileiro");
    await ask("quando vence o aluguel?");
    await expect(last()).toContainText("o aluguel vence dia 5");
  });

  test("sem IA, cria conta mensal, guarda na meta e paga a conta de luz", async ({ page }) => {
    await openApp(page, { seed: { ...seed, [`users/${UID}/goals/g1`]: { name: "Viagem", targetAmount: 5000, currentAmount: 0, deadline: null } } });
    await page.waitForTimeout(400);
    await page.locator('.nav-item[data-view="assistant"]').click();
    await page.fill("#assistant-input", "conta de internet de 120 todo dia 10\ncoloca 200 na meta Viagem\npaguei a conta de luz");
    await page.keyboard.press("Enter");
    await expect(page.locator(".assistant-item")).toHaveCount(3);
    await shot(page, "assistant-offline-preview");
    await page.locator('[data-act="confirm"]').click();
    await expect(page.locator("#assistant-log")).toContainText("3 ações feitas");
    const col = (name) => readCollection(page, `users/${UID}/${name}`);
    expect((await col("bills")).find((b) => b.description === "Conta de internet")).toMatchObject({ amount: 120, recurring: true });
    expect((await col("goals")).find((g) => g.name === "Viagem")).toMatchObject({ currentAmount: 200 });
    expect((await col("bills")).find((b) => b.description === "Conta de luz")).toMatchObject({ paid: true });
  });
});
