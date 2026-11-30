// =========================================================
// AportFy — ai-models.js
// Modelos e níveis de força (raciocínio) que o usuário escolhe na aba do assistente.
// Usado no navegador (ui/assistant.js) e na API (pages/api/assistente.js), que só aceita o que está aqui.
// =========================================================

export const AI_MODELS = [
  { id: "haiku", model: "claude-haiku-5-5", name: "Haiku 5.5", tag: "Rápido", icon: "ph-lightning", desc: "Responde na hora. Ótimo para lançar gastos e receitas." },
  { id: "sonnet", model: "claude-sonnet-5-5", name: "Sonnet 5.5", tag: "Equilibrado", icon: "ph-scales", desc: "Rápido e esperto para o dia a dia." },
  { id: "opus", model: "claude-opus-5-5", name: "Opus 5.5", tag: "Inteligente", icon: "ph-brain", desc: "Análises e pedidos com várias ações de uma vez." },
  { id: "fable", model: "claude-fable-5-2", name: "Fable 5.2", tag: "Máximo", icon: "ph-crown", desc: "O mais capaz, para as perguntas mais difíceis. Mais lento." },
];

export const AI_EFFORTS = [
  { id: "low", name: "Leve", hint: "Pensa pouco e responde rápido. Ideal para lançar gastos." },
  { id: "medium", name: "Normal", hint: "Equilíbrio entre rapidez e cuidado." },
  { id: "high", name: "Forte", hint: "Pensa mais antes de responder. Bom para análises." },
  { id: "xhigh", name: "Muito forte", hint: "Para análises longas com muitos dados. Mais lento." },
  { id: "max", name: "Máxima", hint: "Todo o raciocínio possível. Pode levar bem mais tempo." },
];

export const DEFAULT_AI = { model: "opus", effort: "low" };
export const aiModel = (id) => AI_MODELS.find((m) => m.id === id) || AI_MODELS.find((m) => m.id === DEFAULT_AI.model);
export const aiEffort = (id) => AI_EFFORTS.find((e) => e.id === id) || AI_EFFORTS.find((e) => e.id === DEFAULT_AI.effort);
