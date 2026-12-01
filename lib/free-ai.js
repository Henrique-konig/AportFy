// =========================================================
// AportFy — lib/free-ai.js
// IA grátis do assistente: Google Gemini (plano gratuito) e, se ele falhar ou o limite
// acabar, Groq (plano gratuito) como reserva. Chaves na Vercel: GEMINI_API_KEY e GROQ_API_KEY.
// Modelos trocáveis por GEMINI_MODEL e GROQ_MODEL, sem mexer no código.
// =========================================================

const JSON_RULES = `

Responda SOMENTE com um objeto JSON válido, sem texto fora dele e sem crases:
{"answer": "texto para o usuário", "actions": [ { "kind": "...", ...campos da ação } ]}
Em cada ação, inclua só os campos que a ação usa. Em perguntas, "actions" é [].`;

/** Pega o JSON da resposta, mesmo com crases ou texto em volta. */
export function parseJsonReply(text) {
  const s = String(text || "").replace(/```(?:json)?/gi, "");
  const start = s.indexOf("{"), end = s.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try {
      const out = JSON.parse(s.slice(start, end + 1));
      if (out && typeof out === "object") return { answer: String(out.answer || ""), actions: Array.isArray(out.actions) ? out.actions : [] };
    } catch {}
  }
  return { answer: s.trim(), actions: [] };
}

class AiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function post(url, headers, body) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new AiError(res.status, data?.error?.message || `HTTP ${res.status}`);
  return data;
}

async function gemini({ system, prompt, image }) {
  const parts = [];
  if (image) parts.push({ inline_data: { mime_type: image.mime, data: image.data } });
  parts.push({ text: prompt });
  const body = {
    systemInstruction: { parts: [{ text: system + JSON_RULES }] },
    contents: [{ role: "user", parts }],
    generationConfig: { responseMimeType: "application/json", maxOutputTokens: 32768 },
  };
  // Modelo pedido; se não existir na conta, estiver lotado ou sem limite, tenta os próximos.
  const models = [...new Set([process.env.GEMINI_MODEL, "gemini-flash-latest", "gemini-2.5-flash", "gemini-flash-lite-latest"].filter(Boolean))];
  let last;
  for (const model of models) {
    try {
      const data = await post(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { "x-goog-api-key": process.env.GEMINI_API_KEY }, body);
      const cand = data.candidates?.[0];
      const text = cand?.content?.parts?.filter((p) => !p.thought).map((p) => p.text || "").join("");
      if (!text) throw new AiError(502, `Gemini sem resposta (${cand?.finishReason || data.promptFeedback?.blockReason || "vazio"}).`);
      return text;
    } catch (err) {
      last = err;
      if (![404, 429, 500, 502, 503, 504].includes(err.status)) throw err;
    }
  }
  throw last;
}

async function groq({ system, prompt, image }) {
  if (image) throw new AiError(400, "Groq não lê fotos.");
  const data = await post("https://api.groq.com/openai/v1/chat/completions", { Authorization: `Bearer ${process.env.GROQ_API_KEY}` }, {
    model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
    messages: [
      { role: "system", content: system + JSON_RULES },
      // Plano grátis do Groq tem poucos tokens por minuto: manda um resumo menor dos dados.
      { role: "user", content: prompt.length > 24000 ? `${prompt.slice(0, 12000)}\n…\n${prompt.slice(-12000)}` : prompt },
    ],
    response_format: { type: "json_object" },
    max_tokens: 4096,
  });
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new AiError(502, "Groq sem resposta.");
  return text;
}

const PROVIDERS = [
  { name: "Gemini", key: "GEMINI_API_KEY", run: gemini },
  { name: "Groq", key: "GROQ_API_KEY", run: groq },
];

/** Há alguma IA grátis configurada? */
export const freeAiConfigured = () => PROVIDERS.some((p) => process.env[p.key]);

/**
 * Pergunta à primeira IA grátis que responder (Gemini, depois Groq).
 * @returns {Promise<{answer:string, actions:Array, via:string}>}
 */
export async function askFreeAI({ system, prompt, image = null }) {
  let last = null;
  for (const p of PROVIDERS.filter((x) => process.env[x.key])) {
    try {
      return { ...parseJsonReply(await p.run({ system, prompt, image })), via: p.name };
    } catch (err) {
      last = err;
    }
  }
  throw last || new AiError(503, "IA não configurada.");
}
