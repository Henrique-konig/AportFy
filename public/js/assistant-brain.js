// =========================================================
// AportFy — assistant-brain.js
// O que deixa o assistente grátis "esperto", sem IA paga:
//   glossary()   "o que é CDI?" · "diferença entre CDB e LCI"
//   calculate()  "quanto rende 10 mil no CDI em 2 anos?" · "15% de 200" · "1500/12"
//   followUp()   "e no mês passado?" depois de "quanto gastei com mercado esse mês?"
//   memoryCommand()/recall()  "meu nome é Ana" · "lembre que o aluguel vence dia 5"
//   askWikipedia()  pergunta geral que nada acima respondeu
// =========================================================

import { fold } from "./assistant.js";

/* ---------------- Glossário ---------------- */
const TERMS = [
  [["cdi"], "CDI é a taxa que os bancos cobram entre si em empréstimos de um dia. Fica quase igual à Selic e é a régua da renda fixa: \"100% do CDI\" quer dizer render o mesmo que essa taxa."],
  [["selic"], "Selic é a taxa básica de juros do Brasil, definida pelo Copom a cada 45 dias. Quando sobe, a renda fixa rende mais e os empréstimos ficam mais caros; quando cai, o contrário."],
  [["ipca", "inflacao"], "IPCA é o índice oficial de inflação (IBGE): mede quanto os preços sobem. Investimento que rende abaixo dele faz você perder poder de compra."],
  [["poupanca"], "Poupança: rende 0,5% ao mês + TR quando a Selic está acima de 8,5% ao ano (senão, 70% da Selic + TR). É isenta de IR e tem liquidez diária, mas costuma render menos que CDB, LCI ou Tesouro Selic."],
  [["cdb"], "CDB é um empréstimo que você faz ao banco. Costuma pagar um % do CDI, tem garantia do FGC (até R$ 250 mil por CPF e instituição) e paga IR pela tabela regressiva (22,5% a 15%)."],
  [["lci", "lca", "lci e lca"], "LCI e LCA são títulos de bancos ligados a imóveis (LCI) e ao agronegócio (LCA). São isentos de IR para pessoa física, têm garantia do FGC e prazo mínimo de carência."],
  [["tesouro selic"], "Tesouro Selic acompanha a Selic, quase não oscila e pode ser resgatado a qualquer dia. É o título mais indicado para reserva de emergência. Paga IR regressivo."],
  [["tesouro ipca", "ipca+", "tesouro ipca+"], "Tesouro IPCA+ paga a inflação mais uma taxa fixa, protegendo o poder de compra no longo prazo. Se vender antes do vencimento, o preço pode estar acima ou abaixo do que pagou (marcação a mercado)."],
  [["tesouro prefixado", "prefixado"], "Prefixado paga uma taxa fixa combinada na compra. Você sabe quanto recebe no vencimento, mas, se vender antes, o preço varia com os juros do mercado."],
  [["tesouro direto", "tesouro"], "Tesouro Direto é o programa para comprar títulos do governo federal pela internet, a partir de uns R$ 30. Tipos: Selic (reserva), IPCA+ (longo prazo) e Prefixado (taxa fixa)."],
  [["fii", "fiis", "fundo imobiliario", "fundos imobiliarios"], "FII (fundo imobiliário) junta dinheiro de muitos cotistas para investir em imóveis ou títulos do setor. Paga rendimentos quase sempre todo mês, em geral isentos de IR para pessoa física. As cotas são negociadas na bolsa e terminam em 11."],
  [["acao", "acoes"], "Ação é um pedacinho de uma empresa listada na bolsa. Você ganha com a valorização e com dividendos/JCP, mas o preço oscila bastante. Códigos terminam em 3 (ON), 4 (PN) ou 11 (units)."],
  [["etf", "etfs"], "ETF é um fundo negociado na bolsa que copia um índice (ex.: BOVA11 copia o Ibovespa). Diversifica com uma compra só e tem taxa baixa."],
  [["bdr", "bdrs"], "BDR é um recibo negociado na B3 que representa ações de empresas de fora (Apple, Google…). Permite investir lá fora sem abrir conta no exterior."],
  [["dividendo", "dividendos"], "Dividendo é a parte do lucro que a empresa distribui aos acionistas. Para a maioria das pessoas é isento de IR; desde 2026 há retenção de 10% quando uma mesma empresa paga mais de R$ 50 mil num mês à mesma pessoa."],
  [["jcp", "juros sobre capital proprio"], "JCP (juros sobre capital próprio) é outra forma de a empresa distribuir lucro. Diferente do dividendo, já vem com 15% de IR descontado na fonte."],
  [["dividend yield", "dy"], "Dividend yield (DY) é quanto o ativo pagou em proventos nos últimos 12 meses dividido pelo preço. DY de 10% = R$ 10 por ano a cada R$ 100 investidos (no passado, sem garantia de futuro)."],
  [["p/vp", "pvp", "preco sobre valor patrimonial"], "P/VP compara o preço da cota/ação com o valor patrimonial. Abaixo de 1 = negociado com desconto em relação ao patrimônio; acima de 1 = com ágio."],
  [["p/l", "preco sobre lucro"], "P/L é o preço da ação dividido pelo lucro por ação: em quantos anos o lucro atual \"paga\" o preço. Mais baixo pode indicar ação barata (ou problema)."],
  [["roe"], "ROE (retorno sobre o patrimônio) mostra quanto de lucro a empresa gera para cada real dos acionistas. Quanto maior e mais estável, melhor."],
  [["vacancia"], "Vacância é a parte dos imóveis de um FII que está sem inquilino. Vacância alta reduz os rendimentos."],
  [["renda fixa"], "Renda fixa: você sabe a regra de rendimento na hora da compra (ex.: 100% do CDI, IPCA + 6%). Ex.: Tesouro, CDB, LCI/LCA, debêntures."],
  [["renda variavel"], "Renda variável: o retorno não é conhecido de antemão e oscila com o mercado. Ex.: ações, FIIs, ETFs, cripto."],
  [["liquidez"], "Liquidez é a facilidade de transformar o investimento em dinheiro sem perder valor. Liquidez diária = dá para resgatar a qualquer dia útil."],
  [["fgc"], "FGC (Fundo Garantidor de Créditos) devolve até R$ 250 mil por CPF por instituição se o banco quebrar, com teto de R$ 1 milhão a cada 4 anos. Cobre poupança, CDB, LCI, LCA; não cobre Tesouro (que é garantido pelo governo), ações nem fundos."],
  [["come-cotas", "come cotas"], "Come-cotas é a antecipação do IR em fundos de investimento: em maio e novembro o fundo recolhe o imposto diminuindo suas cotas."],
  [["imposto de renda", "ir", "tabela regressiva"], "IR na renda fixa segue a tabela regressiva sobre o lucro: até 180 dias 22,5%; até 360 dias 20%; até 720 dias 17,5%; acima disso 15%. Ações: vendas até R$ 20 mil no mês são isentas (fora day trade); acima, 15% sobre o lucro. Day trade: 20%. FII: 20% sobre o lucro na venda."],
  [["reserva de emergencia"], "Reserva de emergência é o dinheiro para imprevistos: o ideal é de 6 a 12 meses dos seus gastos, num lugar seguro e com liquidez diária (Tesouro Selic ou CDB com liquidez diária a 100% do CDI)."],
  [["juros compostos"], "Juros compostos são juros sobre juros: o rendimento de cada mês passa a render também. Por isso tempo e constância pesam mais que o valor inicial. Pergunte \"quanto rende 500 por mês por 10 anos a 10% ao ano\" que eu calculo."],
  [["diversificacao", "diversificar"], "Diversificar é espalhar o dinheiro entre tipos de investimento, setores e emissores, para que um problema num deles não derrube tudo."],
  [["day trade"], "Day trade é comprar e vender o mesmo ativo no mesmo dia. Paga 20% de IR sobre o lucro, sem isenção, e a maioria das pessoas que faz perde dinheiro."],
  [["cri", "cra", "cri e cra"], "CRI e CRA são títulos de dívida lastreados em créditos imobiliários (CRI) ou do agronegócio (CRA). Isentos de IR para pessoa física, mas sem garantia do FGC."],
  [["debenture", "debentures"], "Debênture é um título de dívida emitido por empresas. Paga juros maiores que o banco, mas sem FGC. As incentivadas (de infraestrutura) são isentas de IR."],
  [["previdencia", "pgbl", "vgbl", "previdencia privada"], "Previdência privada é investimento de longo prazo para aposentadoria. PGBL deixa abater até 12% da renda bruta no IR (para quem faz a declaração completa); VGBL não abate, mas o IR incide só sobre o rendimento."],
  [["rotativo", "juros do cartao", "rotativo do cartao"], "Rotativo é o que acontece quando você paga menos que o total da fatura: o resto vira dívida com um dos juros mais altos do país. Se não der para pagar tudo, parcelar a fatura costuma sair mais barato."],
  [["cheque especial"], "Cheque especial é o limite que o banco libera quando a conta fica negativa. Os juros são altíssimos; use só por poucos dias, se precisar."],
  [["50/30/20", "regra 50 30 20", "50 30 20"], "Regra 50/30/20: até 50% da renda para necessidades (moradia, mercado, contas), até 30% para desejos (lazer, compras) e pelo menos 20% para guardar e investir. Pergunte \"me dá dicas para economizar\" que eu confiro a sua."],
  [["score de credito", "serasa"], "Score de crédito é a nota (0 a 1000) que birôs como Serasa dão para a chance de você pagar as contas em dia. Pagar em dia, ter o Cadastro Positivo ativo e não pedir muito crédito ajudam a subir."],
  [["ibovespa", "ibov"], "Ibovespa é o principal índice da bolsa brasileira: uma carteira com as ações mais negociadas. Pergunte \"como está o mercado hoje?\" para ver como ele está."],
  [["ifix"], "IFIX é o índice dos fundos imobiliários mais negociados na B3, a régua para comparar sua carteira de FIIs."],
  [["corretora", "home broker"], "Corretora é a instituição que dá acesso à bolsa e ao Tesouro; o home broker é o sistema dela onde você compra e vende. Muitas hoje cobram zero de corretagem."],
  [["preco medio"], "Preço médio é quanto você pagou, em média, por cada cota/ação somando todas as compras. Ele é usado para calcular o lucro e o IR na venda."],
  [["data com", "data ex"], "Data com é o último dia em que você precisa ter o ativo para receber o provento anunciado. No dia seguinte (data ex) quem compra já não recebe aquele pagamento."],
  [["bitcoin", "criptomoeda", "criptomoedas", "cripto"], "Criptomoedas como o bitcoin são ativos digitais sem banco central. Podem subir ou cair muito em pouco tempo. Vendas acima de R$ 35 mil no mês pagam IR sobre o lucro."],
  [["fundo de investimento", "fundos de investimento"], "Fundo de investimento junta o dinheiro de muitas pessoas, administrado por um gestor, que cobra taxa de administração (e às vezes de performance). Fundos abertos têm come-cotas."],
  [["iof"], "IOF é um imposto que pega resgates de renda fixa em menos de 30 dias (diminuindo até zerar no 30º dia), além de compras internacionais e empréstimos."],
  [["marcacao a mercado"], "Marcação a mercado é a atualização diária do preço de um título conforme os juros do mercado. Por isso Tesouro IPCA+ e Prefixado podem dar lucro ou prejuízo se vendidos antes do vencimento."],
];

const EXPLAIN = /\b(o que (?:e|eh|sao|seria|significa|quer dizer)|oq e|que e|como funciona(?:m)?|explica|explique|me explica|para que serve|pra que serve|defina|definicao de|significado de|diferenca entre|qual a diferenca)\b/;
const KEYS = TERMS.flatMap(([keys, text]) => keys.map((k) => ({ k, text }))).sort((a, b) => b.k.length - a.k.length);
const esc = (k) => k.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

/** "o que é CDI?" → definição (até 3 termos, na ordem do texto); null se não for pedido de explicação. */
export function glossary(text) {
  const s = fold(String(text));
  if (!EXPLAIN.test(s)) return null;
  const taken = [];
  for (const { k, text: t } of KEYS) {
    const m = new RegExp(`(?:^|[^a-z0-9])(${esc(k)})(?![a-z0-9])`).exec(s);
    if (!m) continue;
    const at = m.index + m[0].length - k.length;
    if (taken.some((x) => at < x.end && at + k.length > x.at || x.text === t)) continue;
    taken.push({ at, end: at + k.length, text: t });
  }
  return taken.length ? taken.sort((a, b) => a.at - b.at).slice(0, 3).map((x) => x.text).join("\n\n") : null;
}

/* ---------------- Calculadora ---------------- */
const toNum = (n, mil) => parseFloat(String(n).replace(/\.(?=\d{3}(?:\D|$))/g, "").replace(",", ".")) * (mil ? 1000 : 1);
const NUM = /(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?)\s*(mil|k)?(?![\d%])/g;
const DURATION = /\b(\d+)\s*(meses|mes|anos|ano)\b/;
const n2 = (v) => v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const pctTxt =(v) => `${(v * 100).toFixed(2).replace(".", ",").replace(/,?0+$/, "")}%`;

const grow = (p, c, i, n) => (i ? p * (1 + i) ** n + (c * ((1 + i) ** n - 1)) / i : p + c * n);
const irRate = (months) => (months * 30 <= 180 ? 0.225 : months * 30 <= 360 ? 0.2 : months * 30 <= 720 ? 0.175 : 0.15);
const monthly = (annual) => (1 + annual) ** (1 / 12) - 1;

/**
 * Contas: porcentagem, aritmética, rendimento com juros compostos e quanto guardar por mês.
 * `rates()` devolve {selic, cdi} em % a.a. (só é chamado se a conta precisar). null = não é conta.
 */
export async function calculate(text, { fmt, rates = async () => null }) {
  const s = fold(String(text)).replace(/r\$\s*/g, "");

  const pct = s.match(/(\d[\d.,]*)\s*%\s*de\s*(\d[\d.,]*)\s*(mil|k)?\b/);
  if (pct && !/\b(cdi|selic|rende|rendimento)\b/.test(s)) {
    const base = toNum(pct[2], pct[3]);
    return `${pct[1]}% de ${n2(base)} = ${n2((toNum(pct[1]) / 100) * base)}`;
  }

  const expr = s.match(/^\s*(?:quanto (?:e|da|fica)|calcul[ae]|conta)?\s*:?\s*([\d\s+\-*/x().,]+?)\s*\??\s*$/);
  if (expr && /\d\s*[+\-*/x]\s*[\d(]/.test(expr[1])) {
    const js = expr[1].replace(/x/g, "*").replace(/\d[\d.,]*/g, (n) => String(toNum(n)));
    if (/^[\d\s+\-*/().]+$/.test(js)) {
      try {
        const v = Function(`"use strict";return (${js})`)();
        if (Number.isFinite(v)) return `${expr[1].trim()} = ${n2(v)}`;
      } catch {}
    }
  }

  const plan = /\bquanto (?:preciso|tenho que|devo|teria que) (?:guardar|juntar|poupar|investir|aplicar|economizar)\b/.test(s);
  const grows = /\b(quanto (?:rende|rendem|renderia|vai render|vou ter|terei|teria|fica|ficaria)|rendimento de|juros compostos de|se eu (?:investir|aplicar|guardar|colocar|deixar)|investindo|aplicando|guardando)\b/.test(s);
  if (!plan && !grows) return null;

  // Prazo, taxa e valores.
  const dur = s.match(DURATION);
  const months = dur ? Number(dur[1]) * (/ano/.test(dur[2]) ? 12 : 1) : 12;
  let rest = dur ? s.replace(dur[0], " ") : s;
  let rate = null; // taxa mensal
  let label = "";
  const am = rest.match(/(\d+(?:[.,]\d+)?)\s*%\s*(?:a\.?\s?m\.?|ao mes|por mes|mensal|de juros ao mes)/);
  const aa = rest.match(/(\d+(?:[.,]\d+)?)\s*%\s*(?:a\.?\s?a\.?|ao ano|por ano|anual)/);
  const ofCdi = rest.match(/(\d+(?:[.,]\d+)?)\s*%\s*do\s*cdi/);
  if (am) (rate = toNum(am[1]) / 100), (label = `${am[1]}% ao mês`), (rest = rest.replace(am[0], " "));
  else if (aa) (rate = monthly(toNum(aa[1]) / 100)), (label = `${aa[1]}% ao ano`), (rest = rest.replace(aa[0], " "));
  else if (ofCdi) rest = rest.replace(ofCdi[0], " cdi ");

  let principal = 0, deposit = 0;
  for (const m of rest.matchAll(NUM)) {
    const v = toNum(m[1], m[2]);
    const after = rest.slice(m.index + m[0].length, m.index + m[0].length + 18);
    if (/^\s*(reais\s*)?(por mes|todo mes|mensa|ao mes|cada mes)/.test(after)) deposit ||= v;
    else principal ||= v;
  }
  const when = months % 12 ? `${months} ${months === 1 ? "mês" : "meses"}` : `${months / 12} ${months === 12 ? "ano" : "anos"}`;

  if (plan) {
    const goal = principal || deposit;
    if (!goal) return null;
    const lines = [`Para juntar ${fmt(goal)} em ${when}:`, `• Sem render nada: ${fmt(goal / months)} por mês`];
    const r = await rates().catch(() => null);
    const i = rate ?? (r?.cdi ? monthly((r.cdi / 100) * (1 - irRate(months))) : null);
    if (i) lines.push(`• Rendendo ${label || "100% do CDI (já sem IR)"}: ${fmt((goal * i) / ((1 + i) ** months - 1))} por mês`);
    return lines.join("\n");
  }

  if (!principal && !deposit) return null;
  const invested = principal + deposit * months;
  const head = `${principal ? fmt(principal) : ""}${principal && deposit ? " + " : ""}${deposit ? `${fmt(deposit)} por mês` : ""} por ${when}`;
  if (rate != null) {
    const fv = grow(principal, deposit, rate, months);
    return `${head} a ${label}:\nTotal: ${fmt(fv)} (você coloca ${fmt(invested)}, juros ${fmt(fv - invested)}).\nConta antes de impostos e taxas.`;
  }
  const r = await rates().catch(() => null);
  if (!r?.cdi) return "Para simular preciso da taxa (ex.: \"a 1% ao mês\") ou da Selic de hoje, que não consegui consultar agora.";
  const cdi = r.cdi / 100;
  const selic = (r.selic ?? r.cdi) / 100;
  const ir = irRate(months);
  const net = (i) => {
    const fv = grow(principal, deposit, i, months);
    return invested + (fv - invested) * (1 - ir);
  };
  const pctCdi = ofCdi ? toNum(ofCdi[1]) / 100 : 1;
  const savings = selic > 0.085 ? 0.005 : monthly(selic * 0.7);
  const rows = [
    ofCdi || /\b(cdb|cdi)\b/.test(s) ? null : `• Poupança: ${fmt(grow(principal, deposit, savings, months))} (isenta de IR)`,
    `• CDB ${ofCdi ? ofCdi[1] : "100"}% do CDI: ${fmt(net(monthly(cdi * pctCdi)))} líquido`,
    ofCdi ? null : `• Tesouro Selic: ${fmt(net(monthly(selic)))} líquido`,
    ofCdi ? null : `• LCI/LCA 90% do CDI: ${fmt(grow(principal, deposit, monthly(cdi * 0.9), months))} (isenta)`,
  ].filter(Boolean);
  return `${head}, com CDI de ${pctTxt(cdi)} a.a.:\n${rows.join("\n")}\nVocê coloca ${fmt(invested)}. IR de ${pctTxt(ir)} já descontado onde há; simulação com a taxa de hoje fixa e sem taxas.`;
}

/* ---------------- Continuação de pergunta ---------------- */
const PERIOD = /\b(hoje|ontem|(?:n?est[ae]|n?ess[ae]) (?:semana|mes|ano)|(?:n?a )?semana passada|(?:n?o )?mes passado|(?:n?o |n?este |n?esse )?ano)\b/;

/** "e no mês passado?" / "e com uber?" / "e em 5 anos?" → pergunta anterior com a parte trocada. null = não é continuação. */
export function followUp(prev, text) {
  const m = fold(String(text)).trim().match(/^e\s+(.+?)\??$/);
  if (!m || !prev) return null;
  const rest = m[1];
  const p = fold(prev).replace(/\?+\s*$/, "").trim();
  if (DURATION.test(rest) && DURATION.test(p)) return `${p.replace(DURATION, rest.match(DURATION)[0])}?`;
  if (PERIOD.test(rest)) return `${p.replace(new RegExp(PERIOD, "g"), " ").replace(/\s+/g, " ").trim()} ${rest}?`;
  if (/^(com|em|no|na|de)\s/.test(rest)) {
    const period = p.match(PERIOD)?.[0] || "";
    return `${p.replace(/\s(?:com|em|no|na|de)\s.*$/, "").trim()} ${rest}${period ? ` ${period}` : ""}?`;
  }
  return null;
}

/* ---------------- Memória ---------------- */
/** Comandos de memória: {type:"name"|"note"|"list"|"forget", value?}; null se não for. */
export function memoryCommand(text) {
  const raw = String(text).trim();
  const s = fold(raw);
  let m;
  if ((m = raw.match(/^(?:meu nome (?:é|e)|me chamo|pode me chamar de)\s+([\p{L} ]{2,40}?)[.!]?$/iu))) return { type: "name", value: m[1].trim().replace(/\b\p{L}/gu, (c) => c.toUpperCase()) };
  if (!/\?\s*$/.test(raw) && (m = raw.match(/^(?:lembr[ae](?:-se)?|anot[ae]|guard[ae] na mem[oó]ria|n[aã]o esque[cç]a)\s+(?:de\s+que|que|de)\s+(.{3,300})$/i))) return { type: "note", value: m[1].trim().replace(/[.!]$/, "") };
  if (/^(o que (voce|vc) (lembra|sabe) (de|sobre) mim|o que (voce|vc) lembra|minhas anotacoes|suas anotacoes|qual (e )?meu nome)\??$/.test(s)) return { type: "list" };
  if (/^(esquec[ae]|apag[ae]|limp[ae]) (tudo|a memoria|sua memoria|as anotacoes|o que (voce|vc) sabe)/.test(s)) return { type: "forget" };
  return null;
}

const STOP = new Set("para pela pelo como quando qual quais onde quem esta este essa esse isso aquilo minha minhas meus meu voce sobre mais menos muito tenho tinha sera seria fazer fica dias desse dessa".split(" "));
const words = (t) => fold(t).match(/[a-z0-9]{4,}/g)?.filter((w) => !STOP.has(w)) || [];

/** Anotações que têm a ver com a pergunta (pelo menos uma palavra forte em comum). */
export function recall(text, notes) {
  const q = new Set(words(text));
  return notes.filter((n) => words(n).some((w) => q.has(w) || [...q].some((x) => x.length > 4 && (x.startsWith(w) || w.startsWith(x)))));
}

/* ---------------- Wikipédia ---------------- */
/** Assunto da pergunta geral ("quem foi Santos Dumont?" → "Santos Dumont"); null se não parece pergunta de conhecimento. */
export function wikiTopic(text) {
  const t = String(text).trim().replace(/[?!.]+$/, "");
  const m = t.match(/^(?:quem (?:foi|é|e|era|são|sao|inventou|criou|descobriu)|o que (?:é|e|são|sao|foi|era|significa)|oq (?:é|e)|qual (?:é|e|foi) (?:o|a)|quais (?:são|sao|foram) (?:os|as)|onde (?:fica|é|e)|quando (?:foi|é|e|aconteceu)|me (?:fala|conta|explica) (?:sobre|de|do|da)|fale sobre|explique|explica|conte sobre|o que voce sabe sobre|o que sabe sobre)\s+(.{2,80})$/i);
  return m ? m[1].replace(/^(?:o|a|os|as|um|uma)\s+/i, "").trim() : null;
}

/** Resumo da Wikipédia em português (grátis, sem chave). */
export async function askWikipedia(topic, fetchFn = fetch) {
  const url = `https://pt.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&generator=search&gsrlimit=1&gsrsearch=${encodeURIComponent(topic)}&prop=extracts|info&exintro=1&explaintext=1&exsentences=4&inprop=url`;
  const res = await fetchFn(url);
  if (!res.ok) return null;
  const page = Object.values((await res.json())?.query?.pages || {})[0];
  const extract = page?.extract?.trim();
  return extract ? { title: page.title, extract, url: page.fullurl } : null;
}
