import { afterEach, describe, expect, it, vi } from "vitest";
import { askFreeAI, freeAiConfigured, parseJsonReply } from "../lib/free-ai.js";

const reply = (status, body) => Promise.resolve({ ok: status < 400, status, json: async () => body });

describe("IA grátis", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.GEMINI_API_KEY;
    delete process.env.GROQ_API_KEY;
  });

  it("lê o JSON mesmo com crases ou texto em volta", () => {
    expect(parseJsonReply('```json\n{"answer":"Oi","actions":[]}\n```')).toEqual({ answer: "Oi", actions: [] });
    expect(parseJsonReply("Claro! {\"answer\":\"A Selic…\"}")).toEqual({ answer: "A Selic…", actions: [] });
    expect(parseJsonReply("só texto")).toEqual({ answer: "só texto", actions: [] });
  });

  it("usa o Gemini e, se o limite acabar, o Groq", async () => {
    process.env.GEMINI_API_KEY = "g";
    process.env.GROQ_API_KEY = "q";
    expect(freeAiConfigured()).toBe(true);
    const fetch = vi.fn((url) =>
      url.includes("generativelanguage")
        ? reply(429, { error: { message: "quota" } })
        : reply(200, { choices: [{ message: { content: '{"answer":"Brasília","actions":[]}' } }] })
    );
    vi.stubGlobal("fetch", fetch);
    const out = await askFreeAI({ system: "s", prompt: "capital do Brasil?" });
    expect(out).toEqual({ answer: "Brasília", actions: [], via: "Groq" });
    expect(fetch).toHaveBeenCalledTimes(4); // 3 modelos do Gemini, depois o Groq
  });

  it("responde pelo Gemini quando ele funciona", async () => {
    process.env.GEMINI_API_KEY = "g";
    vi.stubGlobal("fetch", vi.fn(() => reply(200, { candidates: [{ content: { parts: [{ text: '{"answer":"Oi","actions":[{"kind":"goal"}]}' }] } }] })));
    expect(await askFreeAI({ system: "s", prompt: "p" })).toEqual({ answer: "Oi", actions: [{ kind: "goal" }], via: "Gemini" });
  });

  it("se o modelo do Gemini está lotado ou não existe, tenta o próximo", async () => {
    process.env.GEMINI_API_KEY = "g";
    const fetch = vi.fn((url) => (url.includes("gemini-flash-latest") ? reply(503, { error: { message: "high demand" } }) : reply(200, { candidates: [{ content: { parts: [{ text: '{"answer":"ok"}' }] } }] })));
    vi.stubGlobal("fetch", fetch);
    expect((await askFreeAI({ system: "s", prompt: "p" })).answer).toBe("ok");
    expect(fetch.mock.calls[1][0]).toContain("gemini-2.5-flash");
  });

  it("sem chave, avisa que não está configurada", async () => {
    expect(freeAiConfigured()).toBe(false);
    await expect(askFreeAI({ system: "s", prompt: "p" })).rejects.toMatchObject({ status: 503 });
  });
});
