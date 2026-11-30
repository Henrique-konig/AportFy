import { describe, it, expect } from "vitest";
import { accentVars, inkFor, paletteVars } from "../public/js/palette.js";
import { WALL_CATEGORIES, WALLPAPERS, wallpaperById } from "../public/js/wallpapers.js";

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
});
