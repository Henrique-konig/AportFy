// Aparência: cor do tema e papel de parede, salvos no aparelho e reaplicados ao abrir.
import { test, expect } from "@playwright/test";
import { openApp, UID } from "./helpers.js";

const SHOTS = process.env.E2E_SHOTS;
const seed = {
  [`users/${UID}/transactions/t1`]: { description: "Salário", amount: 5000, type: "income", category: "Salário", date: "2026-11-05" },
  [`users/${UID}/transactions/t2`]: { description: "Aluguel", amount: 1200, type: "expense", category: "Moradia", date: "2026-11-06" },
};
const cssVar = (page, name) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);

test("trocar a cor e o papel de parede vale na hora e continua ao recarregar", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openApp(page, { seed });
  await page.locator('.nav-item[data-view="settings"]').click();

  await page.locator('[data-look-accent="azul"]').click();
  expect(await cssVar(page, "--accent-500")).toBe("59 130 246");
  await expect(page.locator('[data-look-accent="azul"]')).toHaveAttribute("aria-pressed", "true");
  // Os botões do Tailwind (bg-blue-*) seguem a cor escolhida.
  const paint = await page.locator("#new-transaction-btn").evaluate((b) => getComputedStyle(b).backgroundImage + getComputedStyle(b).backgroundColor);
  expect(paint).toMatch(/59, 130, 246|51, 112, 212/);

  await page.locator("[data-wall-open]").first().click();
  await expect(page.locator("#wall-modal")).toBeVisible();
  expect(await page.locator("#wall-grid .wall-tile").count()).toBeGreaterThanOrEqual(52);
  await page.locator('#wall-grid [data-look-wall="aurora"]').click();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/wall-gallery.png` });
  await page.locator('#wall-cats [data-wall-cat="espaco"]').click();
  await page.locator('#wall-grid [data-look-wall="eclipse"]').click();
  await expect(page.locator("html")).toHaveAttribute("data-wallpaper", "eclipse");
  await page.locator('#wall-cats [data-wall-cat="all"]').click();
  await page.locator('#wall-grid [data-look-wall="aurora"]').click();
  await page.keyboard.press("Escape");
  await expect(page.locator("#wall-modal")).toBeHidden();
  await expect(page.locator("html")).toHaveAttribute("data-wallpaper", "aurora");
  await expect(page.locator("#look-glass")).toBeVisible();
  await page.locator("#look-blur").fill("20");
  await page.locator("#look-blur").dispatchEvent("change");
  expect(await cssVar(page, "--glass-blur")).toBe("20px");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/look-settings.png` });

  await page.reload();
  await page.waitForSelector("html[data-app-ready]");
  await expect(page.locator("html")).toHaveAttribute("data-wallpaper", "aurora");
  expect(await cssVar(page, "--accent-500")).toBe("59 130 246");
  expect(await cssVar(page, "--glass-blur")).toBe("20px");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/look-dashboard.png` });

  await page.locator('.nav-item[data-view="settings"]').click();
  await page.locator("#look-reset").click();
  await expect(page.locator("html")).not.toHaveAttribute("data-wallpaper", /.+/);
  expect(await cssVar(page, "--accent-500")).toBe("25 245 138");
});

test("imagem própria vira papel de parede", async ({ page }) => {
  await openApp(page, { seed });
  await page.locator('.nav-item[data-view="settings"]').click();
  // PNG 1x1.
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  await page.setInputFiles("#look-wall-file", { name: "fundo.png", mimeType: "image/png", buffer: png });
  await expect(page.locator("html")).toHaveAttribute("data-wallpaper", "custom");
  expect(await cssVar(page, "--wallpaper-img")).toContain("data:image/jpeg");
});
