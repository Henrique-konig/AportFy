// =========================================================
// AportFy — pages/api/assistente.js
// Assistente com IA (Claude). Recebe o texto (e, se houver, a foto de uma nota) e devolve
// lançamentos prontos para a prévia ou uma resposta sobre as finanças do usuário.
// - Só para quem está logado (token do Firebase) e com limite diário por usuário.
// - Sem ANTHROPIC_API_KEY na Vercel responde 503 e o app usa o assistente local (js/assistant.js).
// =========================================================

import Anthropic from "@anthropic-ai/sdk";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { adminApp } from "../../lib/firebase-admin.js";

export const config = { maxDuration: 60, api: { bodyParser: { sizeLimit: "4mb" } } };

const MODEL = "claude-opus-5-5";
const DAILY_LIMIT = Number(process.env.ASSISTANT_DAILY_LIMIT) || 60;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["kind", "entries", "answer"],
  properties: {
    kind: { type: "string", enum: ["entries", "answer"] },
    entries: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["description", "amount", "type", "category", "date"],
        properties: {
          description: { type: "string" },
          amount: { type: "number" },
          type: { type: "string", enum: ["income", "expense"] },
          category: { type: "string" },
          date: { type: "string", description: "AAAA-MM-DD" },
        },
      },
    },
    answer: { type: "string" },
  },
};

const SYSTEM = `Você é o assistente do AportFy, um app brasileiro de controle financeiro pessoal e de casal. Responda sempre em português do Brasil.

Há dois tipos de pedido:
1. O usuário conta algo que entrou ou saiu (texto ou foto de nota fiscal/recibo). Responda kind "entries" com um lançamento por item. Se ele detalhar os itens de uma compra (ex.: "50 no mercado, 20 de carne e 30 de frango"), lance cada item separado e, se os itens não somarem o total, lance a diferença como "<lugar> (outros itens)". Na descrição use o item e, entre parênteses, o lugar: "Carne de gado (Mercado)". Datas relativas (hoje, ontem, sexta, dia 12) usam a data de hoje informada. Valores sempre positivos; "type" diz se é entrada (income) ou saída (expense). Use só as categorias da lista; na dúvida, "Outros". Numa nota fiscal, agrupe os itens por categoria (um lançamento por categoria, descrição com o nome do estabelecimento) em vez de dezenas de linhas.
2. Pergunta, pedido de análise ou de dicas. Responda kind "answer" com um texto curto e direto (no máximo uns 8 linhas), usando os números das transações enviadas. Valores no formato R$ 1.234,56. Não invente dados que não estão nas transações; se faltar informação, diga.

Nunca dê recomendação de investimento personalizada (comprar/vender ativo específico); dicas de organização e economia são bem-vindas.
Deixe "entries" vazio quando kind for "answer" e "answer" vazio quando kind for "entries".`;

/** Transações recentes em texto compacto (uma por linha) para o modelo responder perguntas. */
const contextOf = (transactions = []) =>
  transactions
    .slice(0, 300)
    .map((t) => `${t.date}|${t.type === "income" ? "+" : "-"}${Number(t.amount).toFixed(2)}|${String(t.category || "").slice(0, 30)}|${String(t.description || "").slice(0, 60)}`)
    .join("\n");

async function withinLimit(uid) {
  const db = getFirestore(adminApp());
  const ref = db.doc(`aiUsage/${uid}`);
  const day = new Date().toISOString().slice(0, 10);
  return db.runTransaction(async (tx) => {
    const cur = (await tx.get(ref)).data();
    const count = cur?.day === day ? cur.count : 0;
    if (count >= DAILY_LIMIT) return false;
    tx.set(ref, { day, count: count + 1, updatedAt: FieldValue.serverTimestamp() });
    return true;
  });
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST." });
  if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ error: "IA não configurada." });

  let uid;
  try {
    const token = String(req.headers?.authorization || "").replace(/^Bearer /, "");
    uid = (await getAuth(adminApp()).verifyIdToken(token)).uid;
  } catch {
    return res.status(401).json({ error: "Faça login de novo." });
  }

  const { text = "", image = null, today, categories = [], transactions = [] } = req.body || {};
  if (!String(text).trim() && !image) return res.status(400).json({ error: "Mensagem vazia." });
  if (!(await withinLimit(uid))) return res.status(429).json({ error: `Limite de ${DAILY_LIMIT} mensagens por dia atingido.` });

  const content = [];
  const img = typeof image === "string" && image.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (img) content.push({ type: "image", source: { type: "base64", media_type: img[1], data: img[2] } });
  content.push({
    type: "text",
    text: `Hoje: ${today}\nCategorias permitidas: ${categories.join(", ")}\nTransações recentes (data|valor|categoria|descrição):\n${contextOf(transactions)}\n\nMensagem do usuário:\n${String(text).slice(0, 2000) || "(veja a imagem)"}`,
  });

  try {
    const client = new Anthropic();
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      messages: [{ role: "user", content }],
    });
    if (response.stop_reason === "refusal") return res.status(200).json({ kind: "answer", entries: [], answer: "Não posso ajudar com esse pedido." });
    const textBlock = response.content.find((b) => b.type === "text");
    const out = JSON.parse(textBlock?.text || "{}");
    const allowed = new Set(categories);
    out.entries = (out.entries || [])
      .filter((e) => e.amount > 0 && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && String(e.description).trim())
      .map((e) => ({ ...e, amount: Math.round(e.amount * 100) / 100, category: allowed.has(e.category) ? e.category : "Outros", description: String(e.description).slice(0, 200) }));
    return res.status(200).json(out);
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return res.status(429).json({ error: "A IA está ocupada, tente em instantes." });
    if (err instanceof Anthropic.APIError) return res.status(502).json({ error: `Erro da IA (${err.status}).` });
    return res.status(500).json({ error: "Erro ao falar com a IA." });
  }
}
