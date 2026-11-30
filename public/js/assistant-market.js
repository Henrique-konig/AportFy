// =========================================================
// AportFy — assistant-market.js
// Perguntas de mercado no assistente grátis, com os dados que o app já consulta:
//   "quanto está a cota do VGIA11?"  → cotação, variação, DY, P/VP, proventos e sua posição
//   "compare PETR4 e VALE3"           → um bloco por ativo (até 3)
//   "quanto está o bitcoin?"          → cripto em reais
//   "qual a Selic?" · "como está o mercado hoje?" · "taxas do Tesouro"
// As buscas chegam prontas em `fetchers` (o app liga às funções de js/api.js), o que deixa isto testável.
// =========================================================

import { fold } from "./assistant.js";

const B3 = /\b([a-z]{4}\d{1,2})\b/g;
const CRYPTO_NAMES = { bitcoin: "BTC", btc: "BTC", ethereum: "ETH", eth: "ETH", solana: "SOL", xrp: "XRP", ripple: "XRP", dogecoin: "DOGE", doge: "DOGE", cardano: "ADA", litecoin: "LTC", bnb: "BNB" };
const CRYPTO = new RegExp(`\\b(${Object.keys(CRYPTO_NAMES).join("|")})\\b`, "g");
const RATES = /\b(selic|cdi|ipca|inflacao|taxa basica|juros basicos)\b/;
const TESOURO = /\btesouro\b/;
const MARKET = /\b(mercado hoje|bolsa hoje|como (?:esta|ta|anda) (?:o mercado|a bolsa)|ibovespa|ibov|ifix|maiores (?:altas|baixas)|subiram mais|cairam mais|mais subiu|mais caiu)\b/;
// Pedido para gravar algo (esses ficam com os comandos, não com o mercado).
const ACTION = /\b(comprei|vendi|recebi|paguei|gastei|coloca|coloquei|aportei|investi|guardei|caiu \d|cairam \d)\b/;

const pctFmt = (v, sign = true) => `${sign && v > 0 ? "+" : ""}${v.toFixed(1).replace(".", ",")}%`;
const numFmt = (v, d = 2) => Number(v).toFixed(d).replace(".", ",");
const br = (d) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "");

/** Tickers citados (B3 e cripto), sem repetir, na ordem do texto. */
export function tickersIn(text) {
  const s = fold(String(text));
  const found = [...s.matchAll(B3)].map((m) => ({ i: m.index, t: m[1].toUpperCase(), crypto: false }));
  [...s.matchAll(CRYPTO)].forEach((m) => found.push({ i: m.index, t: CRYPTO_NAMES[m[1]], crypto: true }));
  const seen = new Set();
  return found.sort((a, b) => a.i - b.i).filter((x) => !seen.has(x.t) && seen.add(x.t));
}

/** É pergunta de mercado? (não pega pedidos de lançar/comprar, que são comandos) */
export function isMarketQuestion(text) {
  const s = fold(String(text));
  if (ACTION.test(s)) return false;
  return tickersIn(text).length > 0 || RATES.test(s) || TESOURO.test(s) || MARKET.test(s);
}

function position(inv, price, fmt) {
  const qty = Number(inv.quantity) || 0;
  if (!qty) return null;
  const avg = Number(inv.avgPrice) || 0;
  const value = qty * price;
  const result = avg ? ((price - avg) / avg) * 100 : 0;
  return `Na sua carteira: ${numFmt(qty, qty % 1 ? 4 : 0)} ${qty === 1 ? "cota" : "cotas"}, preço médio ${fmt(avg)} → ${fmt(value)} (${pctFmt(result)}).`;
}

async function b3Block(ticker, { data, fmt, fetchers, today }) {
  const [hist, fund, divs] = await Promise.all([
    fetchers.asset(ticker).catch(() => null),
    fetchers.fundamentals().catch(() => null),
    fetchers.dividends(ticker, /11$/.test(ticker) ? "FIIs" : "Ações").catch(() => null),
  ]);
  const closes = hist?.closes || [];
  const price = Number(hist?.price) || closes.at(-1)?.[1];
  if (!price) return `${ticker}: não consegui consultar a cotação agora. Confira se o código está certo e tente de novo em instantes.`;
  const lines = [`${ticker}${hist.name && hist.name !== ticker ? ` — ${hist.name}` : ""}`];
  const prev = closes.length > 1 ? (closes.at(-1)[0] >= today ? closes.at(-2)[1] : closes.at(-1)[1]) : null;
  lines.push(`Cotação: ${fmt(price)}${prev ? ` (${pctFmt(((price - prev) / prev) * 100)} hoje)` : ""}`);
  if (closes.length > 20) {
    const monthAgo = closes[Math.max(0, closes.length - 22)][1];
    const first = closes[0][1];
    const values = closes.map((c) => c[1]);
    lines.push(`30 dias: ${pctFmt(((price - monthAgo) / monthAgo) * 100)} · 12 meses: ${pctFmt(((price - first) / first) * 100)} (mín. ${fmt(Math.min(...values))}, máx. ${fmt(Math.max(...values))})`);
  }
  const row = [...(fund?.fiis || []), ...(fund?.acoes || [])].find((r) => String(r.ticker).toUpperCase() === ticker);
  if (row) {
    const parts = [row.dy > 0 && `DY 12m: ${pctFmt(row.dy, false)}`, row.pvp != null && `P/VP ${numFmt(row.pvp)}`, row.pl != null && `P/L ${numFmt(row.pl)}`, row.roe != null && `ROE ${pctFmt(row.roe, false)}`, row.segmento && `Segmento: ${row.segmento}`, row.vacancia != null && `Vacância ${pctFmt(row.vacancia, false)}`].filter(Boolean);
    if (parts.length) lines.push(parts.join(" · "));
  }
  const list = (divs?.dividends || []).filter((d) => d.paymentDate && d.rate > 0).sort((a, b) => a.paymentDate.localeCompare(b.paymentDate));
  const paid = list.filter((d) => d.paymentDate <= today);
  const next = list.find((d) => d.paymentDate > today);
  if (paid.length || next) {
    const last = paid.at(-1);
    const yearSum = paid.filter((d) => d.paymentDate > `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`).reduce((s, d) => s + d.rate, 0);
    lines.push(
      [
        last && `Último provento: ${fmt(last.rate)} por cota, pago em ${br(last.paymentDate)}`,
        next && `Próximo: ${fmt(next.rate)} em ${br(next.paymentDate)}`,
        yearSum > 0 && `12 meses: ${fmt(yearSum)} por cota (${pctFmt((yearSum / price) * 100, false)} do preço)`,
      ]
        .filter(Boolean)
        .join(" · ")
    );
  }
  const inv = (data.investments || []).find((i) => String(i.ticker).toUpperCase() === ticker);
  const pos = inv && position(inv, price, fmt);
  if (pos) lines.push(pos);
  return lines.join("\n");
}

async function cryptoBlock(ticker, { data, fmt, fetchers }) {
  const res = await fetchers.crypto([ticker]).catch(() => null);
  const price = res?.prices?.[ticker];
  if (!price) return `${ticker}: não consegui consultar o preço agora.`;
  const inv = (data.investments || []).find((i) => String(i.ticker).toUpperCase() === ticker);
  return [`${ticker}: ${fmt(price)}`, inv && position(inv, price, fmt)].filter(Boolean).join("\n");
}

/**
 * Resposta para perguntas de mercado, ou null se não for sobre isso.
 * @param {{today:string, data:Object, fmt:Function, fetchers:{asset:Function, fundamentals:Function, dividends:Function, crypto:Function, overview:Function}}} ctx
 */
export async function answerMarket(text, ctx) {
  if (!isMarketQuestion(text)) return null;
  const s = fold(String(text));
  const { fmt, fetchers } = ctx;
  const tickers = tickersIn(text).slice(0, 3);
  const out = [];
  if (tickers.length) out.push(...(await Promise.all(tickers.map((x) => (x.crypto ? cryptoBlock(x.t, ctx) : b3Block(x.t, ctx))))));
  if (RATES.test(s) || TESOURO.test(s) || MARKET.test(s)) {
    const o = await fetchers.overview().catch(() => null);
    if (!o) out.push("Não consegui consultar o mercado agora. Tente de novo em instantes.");
    else {
      if (RATES.test(s)) {
        const t = o.taxas || {};
        out.push([t.selic != null && `Selic: ${pctFmt(t.selic, false)} a.a.`, t.cdi != null && `CDI: ${pctFmt(t.cdi, false)} a.a.`, t.ipca != null && `IPCA 12 meses: ${pctFmt(t.ipca, false)}`].filter(Boolean).join(" · ") || "Não consegui as taxas agora.");
      }
      if (TESOURO.test(s) && o.tesouro?.length) {
        const rate = (b) => (b.tipo === "selic" ? `Selic + ${pctFmt(b.taxa, false)}` : b.tipo === "ipca" ? `IPCA + ${pctFmt(b.taxa, false)}` : `${pctFmt(b.taxa, false)} a.a.`);
        out.push(`Tesouro Direto hoje:\n${o.tesouro.slice(0, 8).map((b) => `• ${b.nome}: ${rate(b)}${b.minimo ? ` (mín. ${fmt(b.minimo)})` : ""}`).join("\n")}`);
      }
      if (MARKET.test(s)) {
        const idx = (name, x) => x?.price && `${name}: ${numFmt(x.price, 0)} pts (${pctFmt(((x.price - x.prev) / x.prev) * 100)})`;
        const movers = (title, list) => list?.length && `${title}: ${list.slice(0, 3).map((m) => `${m.ticker} ${pctFmt(m.change)}`).join(", ")}`;
        out.push([idx("Ibovespa", o.indices?.ibov), idx("IFIX", o.indices?.ifix), movers("Maiores altas (ações)", o.acoes?.up), movers("Maiores baixas (ações)", o.acoes?.down), movers("FIIs em alta", o.fiis?.up)].filter(Boolean).join("\n") || "Não consegui os dados do mercado agora.");
      }
    }
  }
  if (/\b(vale a pena|devo comprar|devo vender|recomenda|indica|bom investimento)\b/.test(s)) out.push("Não faço recomendação de compra ou venda; esses são os números para você decidir.");
  return out.join("\n\n") || null;
}
