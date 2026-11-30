// Trava as otimizações de carregamento: se alguém desfizer uma delas sem querer, estes testes avisam.
// O <head> agora é o app/layout.js (Next.js) e o HTML das telas fica em app/shell.html.
import { readFileSync, readdirSync, mkdtempSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { appModules } from "../app/modules.js";

const head = readFileSync("app/layout.js", "utf8");
const shell = readFileSync("app/shell.html", "utf8");

const localModules = () =>
  [
    ...readdirSync("public/js").filter((n) => n.endsWith(".js")).map((n) => `/js/${n}`),
    ...readdirSync("public/js/ui").filter((n) => n.endsWith(".js")).map((n) => `/js/ui/${n}`),
    ...readdirSync("public/js/app").filter((n) => n.endsWith(".js")).map((n) => `/js/app/${n}`),
  ].sort();

describe("carregamento", () => {
  it("o Tailwind não roda mais no navegador (CSS pré-compilado)", () => {
    expect(head + shell).not.toContain("cdn.tailwindcss.com");
    expect(head).not.toMatch(/tailwind\.config\s*=/);
    expect(head).toContain('href="/css/tailwind.css"');
  });

  it("o tailwind.css vem depois do custom.css (mesma ordem de cascata de antes)", () => {
    expect(head.indexOf("/css/custom.css")).toBeGreaterThan(-1);
    expect(head.indexOf("/css/tailwind.css")).toBeGreaterThan(head.indexOf("/css/custom.css"));
  });

  it("o public/css/tailwind.css está em dia com as classes usadas (rode npm run build:css se falhar)", () => {
    const dir = mkdtempSync(join(tmpdir(), "aportfy-tw-"));
    const out = join(dir, "tailwind.css");
    try {
      execFileSync(process.execPath, ["node_modules/tailwindcss/lib/cli.js", "-c", "tailwind.config.js", "-i", "tools/tailwind.css", "-o", out, "--minify"], { stdio: "pipe" });
      expect(readFileSync(out, "utf8")).toBe(readFileSync("public/css/tailwind.css", "utf8"));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30000);

  it("só os pesos de ícone usados são carregados (bold, fill e thin)", () => {
    const code = shell + localModules().map((f) => readFileSync(`public${f}`, "utf8")).join("\n");
    const used = new Set([...code.matchAll(/\bph-(thin|light|bold|fill|duotone)\b/g)].map((m) => m[1]));
    const loaded = new Set([...head.matchAll(/phosphor-icons\/web@[\d.]+\/src\/(\w+)\/style\.css/g)].map((m) => m[1]));
    expect(loaded).toEqual(used);
    expect(head).not.toMatch(/<script[^>]+@phosphor-icons\/web@[\d.]+"/);
  });

  it("todos os módulos do app são pré-carregados em paralelo (e nenhum sobrando)", () => {
    expect(head).toMatch(/appModules\(\)\.map\([^)]*\)\s*=>\s*\(\s*<link[^>]*rel="modulepreload"/);
    expect(appModules()).toEqual(localModules());
  });

  it("o Chart.js não trava o carregamento e o Analytics só carrega depois de aberto", () => {
    expect(head).toMatch(/<script defer src="[^"]*chart\.js/);
    const config = readFileSync("public/js/firebase-config.js", "utf8");
    expect(config).not.toMatch(/^import[^\n]*firebase-analytics/m);
    expect(config).toMatch(/import\("https:\/\/www\.gstatic\.com\/firebasejs\/[\d.]+\/firebase-analytics\.js"\)/);
  });

  it("os cartões de vidro não usam desfoque de fundo (uma camada de GPU por cartão)", () => {
    const css = readFileSync("public/css/custom.css", "utf8");
    const glass = css.match(/\n\.glass-card \{[^}]*\}/)?.[0] ?? "";
    expect(glass).toContain("background");
    expect(glass).not.toContain("backdrop-filter");
    expect(css).not.toMatch(/\.glow-orb \{[^}]*filter:\s*blur/);
  });
});
