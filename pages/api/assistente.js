// =========================================================
// AportFy — pages/api/assistente.js
// Assistente com IA (Claude), ligado a todo o app: recebe a mensagem (e, se houver, a foto de
// uma nota) mais um resumo de todos os dados do usuário (transações, carteira, proventos, metas,
// orçamentos, contas, cartões, recorrências, patrimônio, casal) e devolve uma resposta e/ou
// ações (lançar, criar conta, comprar ativo, depositar em meta…) para o app mostrar na prévia.
// - Só para quem está logado (token do Firebase) e com limite diário por usuário.
// - Com ANTHROPIC_API_KEY usa o Claude; sem ela, usa a IA grátis (GEMINI_API_KEY, com GROQ_API_KEY de reserva).
// - Sem nenhuma chave responde 503 e o app usa o assistente local (js/assistant.js).
// =========================================================

import Anthropic from "@anthropic-ai/sdk";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { adminApp } from "../../lib/firebase-admin.js";
import { askFreeAI, freeAiConfigured } from "../../lib/free-ai.js";
import { aiEffort, aiModel } from "../../public/js/ai-models.js";

// Força alta/máxima pode levar minutos: dá tempo à função.
export const config = { maxDuration: 300, api: { bodyParser: { sizeLimit: "4mb" } } };

// Mais força = mais raciocínio = mais tokens de saída.
const MAX_TOKENS = { low: 16000, medium: 16000, high: 32000, xhigh: 64000, max: 64000 };
const DAILY_LIMIT = Number(process.env.ASSISTANT_DAILY_LIMIT) || 60;

export const ACTION_KINDS = ["transaction", "bill", "bill_pay", "card", "card_purchase", "goal", "goal_deposit", "budget", "recurrence", "investment_buy", "investment_sell", "dividend"];
const str = { type: ["string", "null"] };
const num = { type: ["number", "null"] };
const int = { type: ["integer", "null"] };

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["answer", "actions"],
  properties: {
    answer: { type: "string" },
    actions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "description", "amount", "type", "category", "date", "repeat", "installments", "ref", "ticker", "quantity", "price", "dividendType", "dayOfMonth", "closingDay", "dueDay"],
        properties: {
          kind: { type: "string", enum: ACTION_KINDS },
          description: str,
          amount: num,
          type: str, // "income" | "expense"
          category: str,
          date: str,
          repeat: str, // "once" | "monthly" | "installments"
          installments: int,
          ref: str,
          ticker: str,
          quantity: num,
          price: num,
          dividendType: str, // "Dividendo" | "JCP" | "Rendimento" | "Outro"
          dayOfMonth: int,
          closingDay: int,
          dueDay: int,
        },
      },
    },
  },
};

const SYSTEM = `Você é o assistente do AportFy, um app brasileiro de controle financeiro pessoal e de casal. Responda sempre em português do Brasil.

Você recebe a data de hoje, as categorias permitidas e um RESUMO DE TODOS OS DADOS do usuário: transações, carteira de investimentos, proventos, metas, orçamentos, contas a pagar, cartões e faturas, recorrências, patrimônio, acerto do casal e score. Use esses dados para responder e para montar ações.

Saída:
- "answer": texto curto e direto para o usuário (no máximo ~10 linhas). Quando houver ações, diga em uma frase o que vai ser feito. Valores no formato R$ 1.234,56. Não invente números que não estão nos dados; se faltar informação, diga o que falta.
- "actions": o que deve ser gravado no app (o usuário confere numa prévia antes de salvar). Deixe vazio em perguntas e análises.

Ações (preencha só os campos indicados; os outros ficam null). Datas sempre AAAA-MM-DD; datas relativas (hoje, ontem, sexta, dia 12, mês que vem) partem da data de hoje. Valores sempre positivos.
- transaction: receita ou despesa já acontecida. description, amount, type ("income"/"expense"), category, date. Itens de uma compra detalhada viram um lançamento por item ("Carne de gado (Mercado)"); se os itens não somarem o total, lance a diferença como "<lugar> (outros itens)". Numa foto de nota fiscal, agrupe por categoria (um lançamento por categoria, com o nome do estabelecimento).
- bill: conta a pagar no futuro (boleto, aluguel a vencer). description, amount, category, date (vencimento), repeat ("once", "monthly" ou "installments"), installments (só com "installments", 2 a 72).
- bill_pay: pagar uma conta que já existe na lista de contas a pagar. ref = descrição exata da conta.
- card: novo cartão de crédito. description (nome do cartão), amount (limite), closingDay, dueDay.
- card_purchase: compra no cartão de crédito. ref = nome exato de um cartão existente, description, amount (valor total), category, date (da compra), installments (1 se à vista).
- goal: nova meta. description (nome), amount (valor alvo), date (prazo, ou null).
- goal_deposit: guardar dinheiro numa meta existente. ref = nome exato da meta, amount.
- budget: limite mensal de gasto de uma categoria. category, amount.
- recurrence: lançamento que se repete todo mês. description, amount, type, category, dayOfMonth.
- investment_buy: compra de ativo. ticker (maiúsculo, ex. MXRF11, PETR4, BTC), category ("Ações", "FIIs", "Criptomoedas", "Renda Fixa", "Tesouro", "Imóveis" ou "Outros"), quantity, price (por unidade), date.
- investment_sell: venda de ativo que está na carteira. ticker, quantity, price, date.
- dividend: provento recebido. ticker, dividendType, amount (total recebido), date.

Regras:
- Compra no cartão vai como card_purchase (não como transaction); conta futura como bill; pagamento de conta existente como bill_pay.
- Se o usuário pedir algo que precisa de um item que não existe (cartão, meta, ativo para vender), não invente: explique em "answer" e sugira criar.
- Nunca recomende comprar ou vender um ativo específico; análises, organização e dicas de economia são bem-vindas.
- Você também responde QUALQUER pergunta, de qualquer assunto (conhecimento geral, explicações, contas, ideias, textos), com o seu conhecimento, de forma clara e correta. Se não souber ou a informação puder estar desatualizada, diga isso.`;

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

const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ""));
const pos = (v) => typeof v === "number" && v > 0;

/** Tira ações incompletas e normaliza o que o app espera (ex.: categoria fora da lista vira "Outros"). */
export function cleanActions(actions, categories) {
  const allowed = new Set(categories);
  const cat = (c) => (allowed.has(c) ? c : "Outros");
  const text = (s, n = 200) => String(s || "").trim().slice(0, n);
  return (actions || [])
    .map((a) => {
      const base = { kind: a.kind };
      switch (a.kind) {
        case "transaction":
          return pos(a.amount) && isDate(a.date) && text(a.description) && { ...base, description: text(a.description), amount: a.amount, type: a.type === "income" ? "income" : "expense", category: cat(a.category), date: a.date };
        case "bill":
          return pos(a.amount) && isDate(a.date) && text(a.description) && { ...base, description: text(a.description), amount: a.amount, category: cat(a.category), date: a.date, repeat: ["monthly", "installments"].includes(a.repeat) ? a.repeat : "once", installments: Math.min(72, Math.max(2, a.installments || 2)) };
        case "bill_pay":
        case "goal_deposit":
          return text(a.ref) && (a.kind === "bill_pay" || pos(a.amount)) && { ...base, ref: text(a.ref), amount: a.amount || null };
        case "card":
          return text(a.description, 60) && { ...base, description: text(a.description, 60), amount: Math.max(0, a.amount || 0), closingDay: Math.min(31, Math.max(1, a.closingDay || 1)), dueDay: Math.min(31, Math.max(1, a.dueDay || 10)) };
        case "card_purchase":
          return text(a.ref) && pos(a.amount) && isDate(a.date) && text(a.description) && { ...base, ref: text(a.ref), description: text(a.description), amount: a.amount, category: cat(a.category), date: a.date, installments: Math.min(72, Math.max(1, a.installments || 1)) };
        case "goal":
          return text(a.description, 120) && pos(a.amount) && { ...base, description: text(a.description, 120), amount: a.amount, date: isDate(a.date) ? a.date : null };
        case "budget":
          return pos(a.amount) && a.category && { ...base, category: cat(a.category), amount: a.amount };
        case "recurrence":
          return pos(a.amount) && text(a.description) && { ...base, description: text(a.description), amount: a.amount, type: a.type === "income" ? "income" : "expense", category: cat(a.category), dayOfMonth: Math.min(31, Math.max(1, a.dayOfMonth || 1)) };
        case "investment_buy":
        case "investment_sell":
          return text(a.ticker, 30) && pos(a.quantity) && a.price >= 0 && isDate(a.date) && { ...base, ticker: text(a.ticker, 30).toUpperCase(), category: text(a.category, 40) || "Ações", quantity: a.quantity, price: a.price, date: a.date };
        case "dividend":
          return text(a.ticker, 30) && pos(a.amount) && isDate(a.date) && { ...base, ticker: text(a.ticker, 30).toUpperCase(), dividendType: ["Dividendo", "JCP", "Rendimento", "Outro"].includes(a.dividendType) ? a.dividendType : "Dividendo", amount: a.amount, date: a.date };
        default:
          return null;
      }
    })
    .filter(Boolean)
    .map((a) => ({ ...a, ...(a.amount != null && { amount: Math.round(a.amount * 100) / 100 }) }));
}

export default async function handler(req, res) {
  const provider = process.env.ANTHROPIC_API_KEY ? "claude" : freeAiConfigured() ? "free" : null;
  // GET: só diz qual IA está ligada (o app mostra a escolha de modelo apenas para o Claude).
  if (req.method === "GET") return res.status(200).json({ ai: provider });
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST." });
  if (!provider) return res.status(503).json({ error: "IA não configurada." });

  let uid;
  try {
    const token = String(req.headers?.authorization || "").replace(/^Bearer /, "");
    uid = (await getAuth(adminApp()).verifyIdToken(token)).uid;
  } catch {
    return res.status(401).json({ error: "Faça login de novo." });
  }

  const { text = "", image = null, today, categories = [], context = "", history = [], model: modelId, effort: effortId } = req.body || {};
  const model = aiModel(modelId);
  const effort = aiEffort(effortId).id;
  if (!String(text).trim() && !image) return res.status(400).json({ error: "Mensagem vazia." });
  if (!(await withinLimit(uid))) return res.status(429).json({ error: `Limite de ${DAILY_LIMIT} mensagens por dia atingido.` });

  // Anexo: foto (jpeg/png/webp) ou PDF (extrato, nota, fatura).
  const img = typeof image === "string" && image.match(/^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,(.+)$/);
  const isPdf = img && img[1] === "application/pdf";
  // O que já foi dito nesta conversa (para a IA entender "e no mês passado?", "e esse?").
  const past = (Array.isArray(history) ? history : [])
    .slice(-8)
    .map((m) => `${m?.who === "user" ? "Usuário" : "Assistente"}: ${String(m?.text || "").slice(0, 600)}`)
    .join("\n");
  const prompt = `Hoje: ${today}\nCategorias permitidas: ${categories.join(", ")}\n\n=== DADOS DO USUÁRIO ===\n${String(context).slice(0, 80000)}${past ? `\n\n=== CONVERSA ATÉ AGORA ===\n${past}` : ""}\n\n=== MENSAGEM DO USUÁRIO ===\n${String(text).slice(0, 2000) || (isPdf ? "(veja o PDF)" : "(veja a imagem)")}`;

  // IA grátis (Gemini, com Groq de reserva).
  if (provider === "free") {
    try {
      const out = await askFreeAI({ system: SYSTEM, prompt, image: img ? { mime: img[1], data: img[2] } : null });
      return res.status(200).json({ answer: out.answer, actions: cleanActions(out.actions, categories), via: out.via });
    } catch (err) {
      if (err.status === 429) return res.status(429).json({ error: "O limite grátis da IA acabou por agora. Tente mais tarde." });
      console.error("IA grátis:", err.status, err.message);
      // O motivo (sem a chave) ajuda a resolver: chave inválida, modelo, limite…
      return res.status(502).json({ error: `A IA grátis não respondeu (${String(err.message || "erro").slice(0, 160)}).` });
    }
  }

  const content = [];
  if (img) content.push(isPdf ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: img[2] } } : { type: "image", source: { type: "base64", media_type: img[1], data: img[2] } });
  content.push({ type: "text", text: prompt });

  try {
    const client = new Anthropic();
    // Streaming: respostas longas (força alta) não estouram o tempo limite do SDK.
    const response = await client.beta.messages
      .stream({
        model: model.model,
        max_tokens: MAX_TOKENS[effort],
        // Reserva automática em caso de sobrecarga (só no Opus).
        ...(model.id === "opus" && { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" }),
        system: SYSTEM,
        output_config: { effort, format: { type: "json_schema", schema: SCHEMA } },
        messages: [{ role: "user", content }],
      })
      .finalMessage();
    if (response.stop_reason === "refusal") return res.status(200).json({ answer: "Não posso ajudar com esse pedido.", actions: [] });
    if (response.stop_reason === "max_tokens") return res.status(200).json({ error: "A resposta ficou longa demais. Tente uma força menor ou divida o pedido." });
    const out = JSON.parse(response.content.find((b) => b.type === "text")?.text || "{}");
    return res.status(200).json({ answer: String(out.answer || ""), actions: cleanActions(out.actions, categories) });
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return res.status(429).json({ error: "A IA está ocupada, tente em instantes." });
    if (err instanceof Anthropic.APIError) return res.status(502).json({ error: `Erro da IA (${err.status}).` });
    return res.status(500).json({ error: "Erro ao falar com a IA." });
  }
}
