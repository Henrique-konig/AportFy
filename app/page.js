// Página única do app: o HTML das telas (app/shell.html) e o carregador dos módulos em public/js.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import Boot from "./boot.js";

export const dynamic = "force-static";

const shell = readFileSync(join(process.cwd(), "app", "shell.html"), "utf8");

export default function Home() {
  return (
    <>
      {/* display: contents — o invólucro não muda o layout (os filhos se comportam como filhos do <body>). */}
      <div id="aportfy-root" style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: shell }} />
      <Boot />
    </>
  );
}
