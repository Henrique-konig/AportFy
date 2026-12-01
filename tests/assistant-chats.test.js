// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { cleanChatHtml } from "../public/js/ui/assistant.js";

describe("conversas salvas: limpeza do HTML", () => {
  it("tira scripts, eventos e links javascript, mantendo o texto e a formatação", () => {
    const out = cleanChatHtml('<div class="assistant-msg is-bot" onclick="alert(1)"><b>Oi</b><script>alert(2)</script><img src=x onerror="alert(3)"><a href="javascript:alert(4)">x</a><a href="https://pt.wikipedia.org">fonte</a></div>');
    expect(out).not.toMatch(/script|onclick|onerror|javascript:/i);
    expect(out).toContain("<b>Oi</b>");
    expect(out).toContain('href="https://pt.wikipedia.org"');
  });
});
