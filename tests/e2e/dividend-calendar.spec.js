// Calendário de proventos: o dia abre num pop-up.
import { test, expect } from "@playwright/test";
import { openApp, UID } from "./helpers.js";
test("calendário de proventos: clicar no dia abre o pop-up e fecha com Esc ou clique fora", async ({ page }) => {
  const m = new Date().toLocaleDateString("sv-SE").slice(0, 7);
  const seed = {
    [`users/${UID}/dividends/a`]: { ticker: "RZTR11", type: "Rendimento", amount: 11.9, date: `${m}-07`, rate: 1.19, shares: 10 },
    [`users/${UID}/dividends/b`]: { ticker: "ISAE4", type: "JCP", amount: 1.93, date: `${m}-07` },
  };
  await openApp(page, { seed });
  await page.locator('.nav-item[data-view="investments"]').click();
  await page.locator(`[data-cal-date="${m}-07"]`).scrollIntoViewIfNeeded();
  await page.locator(`[data-cal-date="${m}-07"]`).click();
  await expect(page.locator("#div-cal-dialog")).toBeVisible();
  await expect(page.locator("#div-cal-detail")).toContainText("RZTR11");
  await page.keyboard.press("Escape");
  await expect(page.locator("#div-cal-dialog")).toBeHidden();
  await page.locator(`[data-cal-date="${m}-07"]`).click();
  await page.mouse.click(10, 10);
  await expect(page.locator("#div-cal-dialog")).toBeHidden();
});
