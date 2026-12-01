import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { AI_EFFORTS, AI_MODELS, DEFAULT_AI, aiEffort, aiModel } from "../public/js/ai-models.js";
import { accentVars, inkFor, paletteVars } from "../public/js/palette.js";
import { WALL_CATEGORIES, WALLPAPERS, wallpaperById } from "../public/js/wallpapers.js";
import { LIVE_IDS } from "../public/js/live-wall.js";

describe("cores do tema", () => {
  it("o verde neon padrão mantém a escala original", () => {
    const v = accentVars("accent", "neon");
    expect(v["--accent-500"]).toBe("25 245 138");
    expect(v["--accent-600"]).toBe("0 214 111");
    expect(v["--accent-ink"]).toBe("3 12 8");
  });

  it("cor personalizada gera 50 (claro) a 950 (escuro) e texto que contrasta", () => {
    const v = paletteVars("accent", "#3b82f6");
    expect(v["--accent-500"]).toBe("59 130 246");
    const sum = (k) => v[k].split(" ").map(Number).reduce((a, b) => a + b, 0);
    expect(sum("--accent-50")).toBeGreaterThan(sum("--accent-500"));
    expect(sum("--accent-950")).toBeLessThan(sum("--accent-500"));
    expect(inkFor([59, 130, 246])).toBe("255 255 255");
    expect(inkFor([245, 158, 11])).toBe("3 12 8");
  });

  it("cor inválida não quebra nada", () => {
    expect(accentVars("accent", "xyz")).toEqual({});
  });
});

describe("papéis de parede", () => {
  it("mais de 50, ids únicos e todos numa categoria", () => {
    expect(WALLPAPERS.length).toBeGreaterThanOrEqual(50);
    expect(new Set(WALLPAPERS.map((x) => x.id)).size).toBe(WALLPAPERS.length);
    const cats = new Set(WALL_CATEGORIES.map((c) => c.id));
    WALLPAPERS.forEach((x) => {
      expect(cats.has(x.cat)).toBe(true);
      if (x.id !== "cor") expect(x.css).toMatch(/gradient|#/);
    });
    // Os ids antigos continuam valendo para quem já tinha escolhido um fundo.
    ["aurora", "galaxia", "sunset", "oceano", "floresta", "grafite", "cor"].forEach((id) => expect(wallpaperById(id)).not.toBeNull());
  });

  it("cada fundo animado tem um efeito no canvas, e os ids antigos levam ao mais parecido", () => {
    const fx = WALLPAPERS.filter((x) => x.cat === "animado");
    expect(fx.length).toBeGreaterThanOrEqual(12);
    expect(fx.map((x) => x.id).sort()).toEqual([...LIVE_IDS].sort());
    expect(wallpaperById("fx-lava").id).toBe("fx-aurora");
    expect(wallpaperById("fx-pulso").id).toBe("fx-ondulacao");
  });
});

describe("modelos e força do assistente", () => {
  it("aceita só o que está na lista e cai no padrão", () => {
    expect(aiModel("haiku").model).toBe("claude-haiku-5-5");
    expect(aiModel("gpt").id).toBe(DEFAULT_AI.model);
    expect(aiEffort("max").id).toBe("max");
    expect(aiEffort("turbo").id).toBe(DEFAULT_AI.effort);
    expect(AI_EFFORTS.map((e) => e.id)).toEqual(["low", "medium", "high", "xhigh", "max"]);
    expect(new Set(AI_MODELS.map((m) => m.model)).size).toBe(AI_MODELS.length);
  });
});
