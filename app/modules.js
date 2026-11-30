// Lista dos módulos do app (public/js), para o <head> pré-carregar todos em paralelo.
// Gerada a cada build: um módulo novo entra sozinho, sem lista para manter à mão.
import { readdirSync } from "node:fs";
import { join } from "node:path";

export function appModules() {
  const root = join(process.cwd(), "public", "js");
  const walk = (dir) =>
    readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith(".js") ? [join(dir, e.name)] : []
    );
  return walk("")
    .map((f) => `/js/${f.replaceAll("\\", "/")}`)
    .sort();
}
