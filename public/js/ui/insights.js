// =========================================================
// AportFy — ui/insights.js
// Extrato, calendário financeiro, conquistas/score e os relatórios novos
// (comparativo, 50/30/20, fora do padrão, assinaturas e relatório anual).
// Os cálculos ficam em js/insights.js; aqui só desenha.
// =========================================================

import { buildCardInvoices, shiftMonth } from "../calc.js";
import { enhanceSelect, refreshDropdown } from "../dropdown.js";
import {
  ACH_GROUPS, TIERS, achievements, profileLevel, buildStatement, calendarEvents, detectSubscriptions, monthCompare, rule503020, scoreHistory, scoreLabel,
  spendingAnomalies, yearReport, yearsWithData, monthlyScore,
} from "../insights.js";
import { CATEGORY_COLORS, escapeHtml, formatCurrency, getActiveView, state } from "./core.js";
import { formatMonthLabel } from "./dividends.js";
import { renderProfilePhoto } from "./profile.js";
import { openTransactionModal } from "./transactions.js";

const $ = (id) => document.getElementById(id);
export const localToday = () => new Date().toLocaleDateString("sv-SE");
const color = (c) => CATEGORY_COLORS[c] || CATEGORY_COLORS["Outros"];
const pct = (v) => `${Math.round(v * 100)}%`;
const signedMoney = (v) => `${v >= 0 ? "+" : "−"} ${formatCurrency(Math.abs(v))}`;
const MONTHS_SHORT = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const WEEKDAY = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const longDate = (iso) => {
  const d = new Date(`${iso}T12:00:00`);
  return `${WEEKDAY[d.getDay()]}, ${d.getDate()} de ${formatMonthLabel(iso.slice(0, 7)).split(" de ")[0].toLowerCase()}`;
};
const empty = (text, icon = "ph-sparkle") => `<p class="text-slate-500 text-sm text-center py-6 flex flex-col items-center gap-2"><i class="ph-thin ${icon} text-3xl"></i>${text}</p>`;

const data = { transactions: [], bills: [], recurrences: [], dividends: [], cards: [], purchases: [], cardInvoices: [], investments: [], goals: [], budgets: [] };
const ui = { stmtPage: 1, calMonth: null, calDay: null, year: null };

/** Recebe dados novos (só os que mudaram) e redesenha a tela aberta. */
export function renderInsights(partial = {}) {
  Object.assign(data, partial);
  renderVisible();
}

function renderVisible() {
  const view = getActiveView();
  if (view === "statement") renderStatement();
  else if (view === "calendar") renderCalendar();
  else if (view === "achievements") renderAchievements();
}

/* =================== Extrato =================== */
function fillStatementFilters() {
  const cat = $("statement-category"), period = $("statement-period");
  const cats = [...new Set(data.transactions.map((t) => t.category).filter(Boolean))].sort();
  const months = [...new Set(data.transactions.map((t) => String(t.date).slice(0, 7)))].sort().reverse();
  const keep = (sel, html) => {
    const v = sel.value;
    sel.innerHTML = html;
    if ([...sel.options].some((o) => o.value === v)) sel.value = v;
    refreshDropdown(sel.id);
  };
  keep(cat, `<option value="all">Todas as categorias</option>${cats.map((c) => `<option>${escapeHtml(c)}</option>`).join("")}`);
  keep(period, `<option value="all">Todo o período</option><option value="30">Últimos 30 dias</option>${months.map((m) => `<option value="${m}">${formatMonthLabel(m)}</option>`).join("")}`);
}

function statementFilters() {
  const p = $("statement-period").value;
  const from = p === "30" ? new Date(Date.now() - 29 * 86400000).toLocaleDateString("sv-SE") : p === "all" ? "" : `${p}-01`;
  const to = p === "30" || p === "all" ? "" : `${p}-31`;
  return { q: $("statement-search").value, type: $("statement-type").value, category: $("statement-category").value, from, to };
}

const DAYS_PER_PAGE = 20;
function renderStatement() {
  if (!$("statement-list")) return;
  fillStatementFilters();
  const s = buildStatement(data.transactions, statementFilters());
  const box = (label, value, cls) => `<div class="glass-card rounded-2xl p-4 sm:p-5"><p class="text-[11px] sm:text-xs font-medium text-slate-400 mb-1">${label}</p><p class="text-base sm:text-xl font-extrabold ${cls}">${value}</p></div>`;
  $("statement-summary").innerHTML =
    box("Entradas", formatCurrency(s.income), "text-emerald-400") + box("Saídas", formatCurrency(s.expense), "text-red-400") + box("Resultado", signedMoney(s.net), s.net >= 0 ? "text-emerald-400" : "text-red-400");

  if (!s.days.length) {
    $("statement-list").innerHTML = `<div class="glass-card rounded-2xl p-6">${empty("Nenhuma movimentação com esses filtros.", "ph-receipt")}</div>`;
    return;
  }
  const days = s.days.slice(0, ui.stmtPage * DAYS_PER_PAGE);
  $("statement-list").innerHTML =
    days
      .map(
        (d) => `
      <div class="glass-card rounded-2xl overflow-hidden stmt-day">
        <div class="flex items-center justify-between gap-3 px-5 py-3 border-b border-slate-800/70">
          <p class="text-sm font-semibold">${longDate(d.date)}</p>
          <p class="text-[11px] text-slate-500 text-right">Saldo do dia <span class="font-semibold ${d.balance >= 0 ? "text-slate-200" : "text-red-400"}">${formatCurrency(d.balance)}</span></p>
        </div>
        ${d.items
          .map(
            (t) => `
          <button type="button" class="stmt-row w-full flex items-center gap-3 px-5 py-3 text-left" data-stmt-id="${escapeHtml(t.id || "")}">
            <span class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style="background:${color(t.category)}22;color:${color(t.category)}">
              <i class="ph-bold ${t.type === "income" ? "ph-arrow-down-left" : "ph-arrow-up-right"}"></i>
            </span>
            <span class="min-w-0 flex-1">
              <span class="block text-sm font-medium truncate">${escapeHtml(t.description)}</span>
              <span class="block text-[11px] text-slate-500">${escapeHtml(t.category || "Outros")}</span>
            </span>
            <span class="text-sm font-semibold shrink-0 ${t.type === "income" ? "text-emerald-400" : "text-slate-200"}">${t.type === "income" ? "+" : "−"} ${formatCurrency(Number(t.amount) || 0)}</span>
          </button>`
          )
          .join("")}
      </div>`
      )
      .join("") +
    (s.days.length > days.length
      ? `<button type="button" id="statement-more" class="w-full glass-card rounded-2xl py-3 text-sm font-semibold text-blue-400 hover:text-blue-300 transition-colors">Mostrar mais dias (${s.days.length - days.length})</button>`
      : `<p class="text-center text-[11px] text-slate-600">${s.count} lançamentos</p>`);
}

/* =================== Calendário =================== */
function invoicesList() {
  return data.cards.flatMap((card) =>
    Object.values(buildCardInvoices(card, data.purchases, data.cardInvoices)).map((i) => ({ dueDate: i.dueDate, total: i.total, paid: i.paid, label: `Fatura ${card.name}` }))
  );
}

const KIND = {
  transaction: { icon: "ph-arrows-left-right", label: (e) => (e.type === "income" ? "Entrada" : "Saída") },
  bill: { icon: "ph-receipt", label: () => "Conta a pagar" },
  invoice: { icon: "ph-credit-card", label: () => "Fatura do cartão" },
  recurrence: { icon: "ph-arrows-clockwise", label: () => "Recorrência prevista" },
  dividend: { icon: "ph-coins", label: (e) => (e.done ? "Provento recebido" : "Provento previsto") },
};
const dotClass = (e) => (e.kind === "dividend" ? "cal-dividend" : !e.done ? "cal-pending" : e.type === "income" ? "cal-income" : "cal-expense");

function renderCalendar() {
  if (!$("cal-grid")) return;
  const today = localToday();
  ui.calMonth ||= today.slice(0, 7);
  const month = ui.calMonth;
  const events = calendarEvents({ ...data, invoices: invoicesList() }, month);
  const [y, m] = month.split("-").map(Number);
  const first = new Date(y, m - 1, 1).getDay();
  const days = new Date(y, m, 0).getDate();
  if (!ui.calDay || ui.calDay.slice(0, 7) !== month) ui.calDay = today.slice(0, 7) === month ? today : Object.keys(events).sort()[0] || `${month}-01`;

  const all = Object.values(events).flat();
  const sum = (f) => all.filter(f).reduce((s, e) => s + e.amount, 0);
  $("cal-title").textContent = formatMonthLabel(month);
  $("cal-summary").textContent = `Entradas ${formatCurrency(sum((e) => e.done && e.type === "income"))} · Saídas ${formatCurrency(sum((e) => e.done && e.type === "expense"))} · A pagar ${formatCurrency(sum((e) => !e.done && e.type === "expense"))}`;

  let html = "<span></span>".repeat(first);
  for (let d = 1; d <= days; d++) {
    const iso = `${month}-${String(d).padStart(2, "0")}`;
    const list = events[iso] || [];
    const net = list.filter((e) => e.done).reduce((s, e) => s + (e.type === "income" ? e.amount : -e.amount), 0);
    const kinds = [...new Set(list.map(dotClass))].slice(0, 4);
    html += `<button type="button" class="cal-day${iso === today ? " is-today" : ""}${iso === ui.calDay ? " is-selected" : ""}${list.length ? " has-events" : ""}" data-cal-day="${iso}" aria-label="${d}: ${list.length} eventos">
      <span class="cal-num">${d}</span>
      <span class="cal-dots">${kinds.map((k) => `<i class="cal-dot ${k}"></i>`).join("")}</span>
      ${net ? `<span class="cal-net ${net > 0 ? "text-emerald-400" : "text-slate-400"}">${net > 0 ? "+" : "−"}${Math.round(Math.abs(net)).toLocaleString("pt-BR")}</span>` : ""}
    </button>`;
  }
  $("cal-grid").innerHTML = html;

  renderCalDialog(events[ui.calDay] || []);
}

const TONE = { "cal-income": "is-received", "cal-expense": "is-expense", "cal-pending": "is-upcoming", "cal-dividend": "is-dividend" };

/** Pop-up do dia: totais (entradas, saídas, a pagar) e um cartão por evento. */
function renderCalDialog(list) {
  const dlg = $("cal-dialog");
  if (!dlg) return;
  const d = new Date(`${ui.calDay}T12:00:00`);
  $("cal-day-week").textContent = d.toLocaleDateString("pt-BR", { weekday: "long" });
  $("cal-day-title").textContent = d.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
  $("cal-day-sub").textContent = list.length ? `${list.length} ${list.length === 1 ? "evento" : "eventos"}` : "Nada neste dia";
  const sum = (f) => list.filter(f).reduce((s, e) => s + e.amount, 0);
  const chip = (label, v, cls) => (v > 0 ? `<div class="day-chip ${cls}"><span>${label}</span><b>${formatCurrency(v)}</b></div>` : "");
  const chips = [chip("Entradas", sum((e) => e.done && e.type === "income"), "is-received"), chip("Saídas", sum((e) => e.done && e.type === "expense"), "is-expense"), chip("A pagar / previsto", sum((e) => !e.done), "is-upcoming")].join("");
  $("cal-day-chips").innerHTML = chips ? `<div class="day-chips">${chips}</div>` : "";
  $("cal-day-list").innerHTML = list.length
    ? list
        .map(
          (e) => `<div class="day-item ${TONE[dotClass(e)]}">
        <span class="day-ticker"><i class="ph-bold ${KIND[e.kind].icon}"></i></span>
        <div class="min-w-0 flex-1"><p class="text-sm font-bold truncate">${escapeHtml(e.label)}</p><p class="text-[11px] text-slate-500 mt-0.5">${KIND[e.kind].label(e)}</p></div>
        <p class="text-sm font-extrabold day-amount shrink-0">${e.type === "income" ? "+" : "−"} ${formatCurrency(e.amount)}</p>
      </div>`
        )
        .join("")
    : empty("Dia livre.", "ph-calendar-blank");
}

/* =================== Conquistas e score =================== */
const PARTS = { savings: ["Quanto sobrou", 40], needs: ["Necessidades até 50%", 20], wants: ["Desejos até 30%", 15], pattern: ["Sem gasto fora do padrão", 15], positive: ["Mês no azul", 10] };
const scoreColor = (s) => (s >= 70 ? "#19f58a" : s >= 50 ? "#eab308" : s >= 30 ? "#f97316" : "#ef4444");

function renderAchievements() {
  if (!$("ach-grid")) return;
  const today = localToday();
  const cur = monthlyScore(data.transactions, today.slice(0, 7)) || monthlyScore(data.transactions, shiftMonth(today.slice(0, 7), -1));
  const fill = $("score-fill");
  const circ = 2 * Math.PI * 52;
  fill.style.strokeDasharray = `${circ}`;
  fill.style.strokeDashoffset = `${circ * (1 - (cur?.score || 0) / 100)}`;
  fill.style.stroke = scoreColor(cur?.score || 0);
  $("score-value").textContent = cur ? cur.score : "—";
  $("score-label").textContent = cur ? `${scoreLabel(cur.score)} · ${formatMonthLabel(cur.month).split(" de ")[0]}` : "Sem lançamentos";
  $("score-parts").innerHTML = cur
    ? Object.entries(PARTS)
        .map(
          ([k, [label, max]]) => `<div><div class="flex justify-between text-[11px] mb-1"><span class="text-slate-400">${label}</span><span class="font-semibold">${cur.parts[k]}/${max}</span></div>
        <div class="h-1.5 rounded-full bg-slate-800 overflow-hidden"><div class="h-full rounded-full progress-fill" style="width:${(cur.parts[k] / max) * 100}%"></div></div></div>`
        )
        .join("")
    : "";

  const hist = scoreHistory(data.transactions, today);
  $("score-history").innerHTML = hist.length
    ? hist
        .map(
          (h) => `<div class="score-col" title="${formatMonthLabel(h.month)}: ${h.score}">
        <span class="text-[11px] font-semibold">${h.score}</span>
        <span class="score-bar" style="height:${Math.max(4, h.score)}%;background:${scoreColor(h.score)}"></span>
        <span class="text-[10px] text-slate-500">${MONTHS_SHORT[Number(h.month.slice(5)) - 1]}</span>
      </div>`
        )
        .join("")
    : empty("Lance transações para ver a evolução.", "ph-chart-line");

  const list = achievements(data.transactions, today, data);
  const done = list.filter((a) => a.done);
  $("ach-count").textContent = `${done.length} de ${list.length}`;
  const short = (v) => (v >= 1000 ? `${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil` : String(v));
  $("ach-grid").innerHTML = Object.entries(ACH_GROUPS)
    .map(([g, name]) => {
      const items = list.filter((a) => a.group === g);
      return `<div><p class="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">${name} · ${items.filter((a) => a.done).length}/${items.length}</p>
      <div class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">${items
        .map(
          (a) => `<div class="ach-card tier-${a.tier}${a.done ? " is-done" : ""}">
        <div class="flex items-start justify-between gap-2"><span class="ach-icon"><i class="${a.done ? "ph-fill" : "ph-bold"} ${a.icon}"></i></span><span class="ach-tier">${TIERS[a.tier].name}</span></div>
        <p class="text-sm font-bold mt-3">${a.title}</p>
        <p class="text-[11px] text-slate-500 mt-0.5">${a.desc}</p>
        <div class="h-1 rounded-full bg-slate-800 overflow-hidden mt-3"><div class="h-full rounded-full ach-bar" style="width:${(a.value / a.goal) * 100}%"></div></div>
        <p class="text-[10px] text-slate-500 mt-1">${a.done ? `Conquistada · +${TIERS[a.tier].xp} XP` : `${short(a.value)}/${short(a.goal)}`}</p>
      </div>`
        )
        .join("")}</div></div>`;
    })
    .join("");
  renderProfileHero(list);
}

/** Cartão do perfil: foto, nível, XP e a vitrine com os ícones das medalhas ganhas (as mais raras primeiro). */
function renderProfileHero(list) {
  const lv = profileLevel(list);
  const order = Object.keys(TIERS).reverse();
  const done = list.filter((a) => a.done).sort((a, b) => order.indexOf(a.tier) - order.indexOf(b.tier));
  $("profile-hero-name").textContent = $("profile-name")?.textContent || "Usuário";
  $("profile-since").textContent = state.memberSince ? ` desde ${formatMonthLabel(state.memberSince.slice(0, 7)).toLowerCase()}` : "";
  $("profile-level-num").textContent = lv.level;
  $("profile-level-title").textContent = `Nível ${lv.level} · ${lv.title}`;
  $("profile-xp-fill").style.width = `${lv.next ? ((lv.xp - lv.floor) / (lv.next - lv.floor)) * 100 : 100}%`;
  $("profile-xp").textContent = lv.next ? `${lv.xp} XP · faltam ${lv.next - lv.xp} XP para o nível ${lv.level + 1}` : `${lv.xp} XP · nível máximo!`;
  $("profile-showcase").innerHTML = done.length
    ? done.map((a) => `<span class="showcase-badge tier-${a.tier}" title="${a.title} (${TIERS[a.tier].name})"><i class="ph-fill ${a.icon}"></i></span>`).join("")
    : `<p class="text-xs text-slate-500">Suas medalhas aparecem aqui. Comece lançando uma transação!</p>`;
  $("profile-tiers").innerHTML = order
    .map((t) => `<div class="profile-tier tier-${t}"><b>${done.filter((a) => a.tier === t).length}</b><span>${TIERS[t].name}</span></div>`)
    .join("");
  renderProfilePhoto();
}

/* =================== Relatórios: blocos novos =================== */
/** Chamado pelo renderReports com o mês escolhido no filtro ("all" = mês atual). */
export function renderReportsExtras(transactions) {
  if (!$("report-compare")) return;
  data.transactions = transactions;
  const today = localToday();
  const month = state.reportsPeriodFilterValue === "all" ? today.slice(0, 7) : state.reportsPeriodFilterValue;

  // Comparativo
  const c = monthCompare(transactions, month);
  const change = c.prev.expense ? (c.cur.expense - c.prev.expense) / c.prev.expense : null;
  $("report-compare-sub").textContent = `${formatMonthLabel(month)} x ${formatMonthLabel(c.prevMonth)}: gastos ${formatCurrency(c.cur.expense)} ${change === null ? "" : `(${change > 0 ? "+" : ""}${pct(change)})`}`;
  $("report-compare").innerHTML = c.rows.length
    ? c.rows
        .slice(0, 7)
        .map(
          (r) => `<div class="flex items-center gap-3">
        <span class="w-2 h-2 rounded-full shrink-0" style="background:${color(r.category)}"></span>
        <span class="text-sm font-medium flex-1 min-w-0 truncate">${escapeHtml(r.category)}</span>
        <span class="text-[11px] text-slate-500 hidden sm:inline">${formatCurrency(r.prev)} → </span>
        <span class="text-sm font-semibold">${formatCurrency(r.cur)}</span>
        <span class="delta-chip ${r.diff > 0 ? "is-up" : "is-down"}"><i class="ph-bold ${r.diff > 0 ? "ph-arrow-up" : "ph-arrow-down"}"></i>${r.pct === null ? "novo" : pct(Math.abs(r.pct))}</span>
      </div>`
        )
        .join("")
    : empty("Sem despesas nesses dois meses.");

  // 50/30/20
  const r = rule503020(transactions, month);
  const seg = (v, cls) => `<span class="${cls}" style="width:${Math.max(0, Math.min(100, v * 100))}%"></span>`;
  const line = (label, value, p, target, ok, cls) => `<div class="flex items-center gap-3">
      <span class="w-2.5 h-2.5 rounded-sm shrink-0 ${cls}"></span>
      <span class="text-sm flex-1">${label}</span>
      <span class="text-sm font-semibold">${formatCurrency(value)}</span>
      <span class="text-xs font-bold w-12 text-right ${ok ? "text-emerald-400" : "text-amber-400"}">${pct(p)}</span>
      <span class="text-[11px] text-slate-500 w-14 text-right">meta ${target}</span>
    </div>`;
  $("report-503020").innerHTML = r.income
    ? `<div class="rule-bar">${seg(r.pct.needs, "seg-needs")}${seg(r.pct.wants, "seg-wants")}${seg(Math.max(0, r.pct.savings), "seg-savings")}</div>
       ${line("Necessidades", r.needs, r.pct.needs, "≤ 50%", r.pct.needs <= 0.5, "seg-needs")}
       ${line("Desejos", r.wants, r.pct.wants, "≤ 30%", r.pct.wants <= 0.3, "seg-wants")}
       ${line("Guardado/investido", r.savings, r.pct.savings, "≥ 20%", r.pct.savings >= 0.2, "seg-savings")}
       <p class="text-[11px] text-slate-500">Necessidades: moradia, alimentação, transporte, saúde e educação. Investimentos lançados como despesa contam como guardado.</p>`
    : empty("Lance as receitas do mês para ver a divisão.", "ph-chart-pie");

  // Fora do padrão
  const anomalies = spendingAnomalies(transactions, month);
  $("report-anomalies").innerHTML = anomalies.length
    ? anomalies
        .map(
          (a) => `<div class="flex items-center gap-3 anomaly-row">
        <span class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-amber-500/10 text-amber-400"><i class="ph-fill ph-warning"></i></span>
        <span class="flex-1 min-w-0"><span class="block text-sm font-medium">${escapeHtml(a.category)}</span><span class="block text-[11px] text-slate-500">média ${formatCurrency(a.avg)} nos 3 meses anteriores</span></span>
        <span class="text-right"><span class="block text-sm font-semibold">${formatCurrency(a.value)}</span><span class="block text-[11px] font-bold text-amber-400">${a.pct === null ? "" : `+${pct(a.pct)}`}</span></span>
      </div>`
        )
        .join("")
    : empty("Tudo dentro do seu padrão neste mês.", "ph-shield-check");

  // Assinaturas
  const subs = detectSubscriptions(transactions, today);
  const yearly = subs.filter((s) => !s.stopped).reduce((acc, s) => acc + s.yearly, 0);
  $("report-subscriptions").innerHTML = subs.length
    ? subs
        .slice(0, 8)
        .map(
          (s) => `<div class="flex items-center gap-3">
        <span class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style="background:${color(s.category)}22;color:${color(s.category)}"><i class="ph-bold ph-arrows-clockwise"></i></span>
        <span class="flex-1 min-w-0"><span class="block text-sm font-medium truncate">${escapeHtml(s.name)}${s.stopped ? ` <span class="delta-chip is-down">parou?</span>` : ""}</span><span class="block text-[11px] text-slate-500">${s.months} meses · último em ${s.lastDate.split("-").reverse().join("/")}</span></span>
        <span class="text-right"><span class="block text-sm font-semibold">${formatCurrency(s.avg)}<span class="text-[11px] text-slate-500">/mês</span></span><span class="block text-[11px] text-slate-500">${formatCurrency(s.yearly)}/ano</span></span>
      </div>`
        )
        .join("") + `<p class="text-xs text-slate-400 pt-2 border-t border-slate-800/70">Juntos custam <b class="text-slate-100">${formatCurrency(yearly)}</b> por ano.</p>`
    : empty("Nenhum gasto repetido encontrado (precisa aparecer em 3 meses).", "ph-arrows-clockwise");

  renderAnnual(transactions);
}

function renderAnnual(transactions) {
  const sel = $("report-year");
  const years = yearsWithData(transactions, localToday());
  ui.year = years.includes(ui.year) ? ui.year : years[0];
  sel.innerHTML = years.map((y) => `<option value="${y}">${y}</option>`).join("");
  sel.value = ui.year;
  refreshDropdown("report-year");

  const r = yearReport(transactions, ui.year);
  const max = Math.max(1, ...r.months.flatMap((m) => [m.income, m.expense]));
  const heatMax = Math.max(1, ...Object.values(r.heat).flat());
  const kpi = (label, value, cls = "") => `<div class="rounded-xl bg-slate-900/60 border border-slate-800/70 p-3"><p class="text-[11px] text-slate-500">${label}</p><p class="text-base font-extrabold ${cls}">${value}</p></div>`;
  $("report-annual").innerHTML = !r.activeMonths
    ? empty(`Sem transações em ${ui.year}.`, "ph-calendar-x")
    : `<div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        ${kpi("Receitas", formatCurrency(r.income), "text-emerald-400")}${kpi("Despesas", formatCurrency(r.expense), "text-red-400")}
        ${kpi("Sobra do ano", signedMoney(r.net), r.net >= 0 ? "text-emerald-400" : "text-red-400")}${kpi("Taxa de poupança", r.savingsRate === null ? "—" : pct(r.savingsRate))}
      </div>
      <div>
        <div class="year-bars">${r.months
          .map(
            (m, i) => `<div class="year-col" title="${formatMonthLabel(m.month)}: receitas ${formatCurrency(m.income)}, despesas ${formatCurrency(m.expense)}">
            <div class="year-pair"><span class="bar-in" style="height:${(m.income / max) * 100}%"></span><span class="bar-out" style="height:${(m.expense / max) * 100}%"></span></div>
            <span class="text-[10px] text-slate-500">${MONTHS_SHORT[i]}</span></div>`
          )
          .join("")}</div>
        <p class="text-[11px] text-slate-500 mt-2">${r.best ? `Melhor mês: <b class="text-slate-300">${formatMonthLabel(r.best.month)}</b> (${signedMoney(r.best.net)})` : ""}${r.worst && r.worst !== r.best ? ` · Pior: <b class="text-slate-300">${formatMonthLabel(r.worst.month)}</b> (${signedMoney(r.worst.net)})` : ""}</p>
      </div>
      <div class="overflow-x-auto custom-scroll">
        <table class="heatmap"><thead><tr><th></th>${MONTHS_SHORT.map((m) => `<th>${m}</th>`).join("")}</tr></thead><tbody>
        ${Object.entries(r.heat)
          .sort((a, b) => b[1].reduce((s, v) => s + v, 0) - a[1].reduce((s, v) => s + v, 0))
          .map(
            ([cat, vals]) => `<tr><th>${escapeHtml(cat)}</th>${vals
              .map((v) => `<td title="${escapeHtml(cat)}: ${formatCurrency(v)}"><span style="background:${color(cat)};opacity:${v ? 0.15 + (v / heatMax) * 0.85 : 0.04}"></span></td>`)
              .join("")}</tr>`
          )
          .join("")}
        </tbody></table>
      </div>
      <div>
        <p class="text-sm font-bold mb-3">10 maiores gastos do ano</p>
        <ol class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2">${r.top
          .map(
            (t, i) => `<li class="flex items-center gap-3 text-sm"><span class="w-5 text-[11px] font-bold text-slate-500">${i + 1}</span>
            <span class="flex-1 min-w-0 truncate">${escapeHtml(t.description)} <span class="text-[11px] text-slate-500">${t.date.split("-").reverse().slice(0, 2).join("/")}</span></span>
            <span class="font-semibold">${formatCurrency(Number(t.amount) || 0)}</span></li>`
          )
          .join("")}</ol>
      </div>`;
}

/* =================== Ligações =================== */
export function bindInsights() {
  ["statement-type", "statement-category", "statement-period", "report-year"].forEach(enhanceSelect);
  const resetAndRender = () => ((ui.stmtPage = 1), renderStatement());
  ["statement-type", "statement-category", "statement-period"].forEach((id) => $(id)?.addEventListener("change", resetAndRender));
  let timer;
  $("statement-search")?.addEventListener("input", () => (clearTimeout(timer), (timer = setTimeout(resetAndRender, 200))));
  $("statement-list")?.addEventListener("click", (e) => {
    if (e.target.closest("#statement-more")) return (ui.stmtPage++, renderStatement());
    const id = e.target.closest("[data-stmt-id]")?.dataset.stmtId;
    const t = id && data.transactions.find((x) => x.id === id);
    if (t) openTransactionModal(t);
  });
  $("report-year")?.addEventListener("change", (e) => ((ui.year = e.target.value), renderAnnual(data.transactions)));

  const moveMonth = (n) => ((ui.calMonth = shiftMonth(ui.calMonth || localToday().slice(0, 7), n)), renderCalendar());
  $("cal-prev")?.addEventListener("click", () => moveMonth(-1));
  $("cal-next")?.addEventListener("click", () => moveMonth(1));
  $("cal-grid")?.addEventListener("click", (e) => {
    const day = e.target.closest("[data-cal-day].has-events")?.dataset.calDay;
    if (!day) return;
    ui.calDay = day;
    renderCalendar();
    const dlg = $("cal-dialog");
    if (!dlg.open) dlg.showModal ? dlg.showModal() : dlg.setAttribute("open", "");
  });
  // Fechar: botão, clique fora do cartão ou Esc.
  $("cal-dialog")?.addEventListener("click", (e) => (e.target === e.currentTarget || e.target.closest("[data-dialog-close]")) && e.currentTarget.close());

  // Ao abrir uma das abas, desenha com os dados mais recentes.
  document.querySelectorAll(".nav-item").forEach((b) => b.addEventListener("click", () => requestAnimationFrame(renderVisible)));
}
