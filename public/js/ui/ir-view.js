// =========================================================
// AportFy — ui/ir-view.js
// Card "Informe para o Imposto de Renda" (aba Histórico). Cálculo em js/ir.js.
// =========================================================

import { enhanceSelect, refreshDropdown } from "../dropdown.js";
import { irReport, irToCsv } from "../ir.js";
import { escapeHtml, formatCurrency, showToast } from "./core.js";

const $ = (id) => document.getElementById(id);
const data = { investments: [], dividends: [] };
let year = null;
let last = null;

const table = (head, rows, empty) =>
  rows.length
    ? `<div class="overflow-x-auto custom-scroll"><table class="ir-table"><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`
    : `<p class="text-sm text-slate-500">${empty}</p>`;

function render() {
  const body = $("ir-body");
  if (!body) return;
  const years = [...new Set([new Date().getFullYear() - 1, ...data.investments.flatMap((i) => [...(i.purchases || []), ...(i.sales || [])].map((p) => Number(String(p.date).slice(0, 4)))), ...data.dividends.map((d) => Number(String(d.date).slice(0, 4)))])]
    .filter((y) => y > 1990 && y <= new Date().getFullYear())
    .sort((a, b) => b - a);
  // Padrão: o ano passado (é o que se declara agora).
  if (!years.includes(year)) year = years.includes(new Date().getFullYear() - 1) ? new Date().getFullYear() - 1 : years[0];
  $("ir-year").innerHTML = years.map((y) => `<option value="${y}">${y}</option>`).join("");
  $("ir-year").value = year;
  refreshDropdown("ir-year");

  const r = (last = irReport({ ...data, year }));
  const kpi = (label, value, note = "") => `<div class="rounded-xl bg-slate-900/60 border border-slate-800/70 p-3"><p class="text-[11px] text-slate-500">${label}</p><p class="text-base font-extrabold">${value}</p>${note ? `<p class="text-[10px] text-slate-500">${note}</p>` : ""}</div>`;
  body.innerHTML = `
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      ${kpi(`Bens em 31/12/${r.year}`, formatCurrency(r.totals.cost), `em 31/12/${r.year - 1}: ${formatCurrency(r.totals.costPrev)}`)}
      ${kpi("Isentos", formatCurrency(r.totals.exempt), "dividendos e rendimentos de FII")}
      ${kpi("Tributação exclusiva", formatCurrency(r.totals.exclusive), "JCP líquido")}
      ${kpi("Vendas no ano", formatCurrency(r.totals.sold), `resultado ${formatCurrency(r.totals.result)}`)}
    </div>
    <div>
      <p class="text-sm font-bold mb-2">Bens e Direitos</p>
      ${table(
        ["Grupo/Cód.", "Ativo", "Discriminação", `31/12/${r.year - 1}`, `31/12/${r.year}`, ""],
        r.assets.map(
          (a, i) => `<tr><td title="${escapeHtml(a.label)}">${a.group} · ${a.code}</td><td class="font-semibold">${escapeHtml(a.ticker)}</td><td class="ir-text">${escapeHtml(a.text)}</td><td>${formatCurrency(a.costPrev)}</td><td class="font-semibold">${formatCurrency(a.cost)}</td>
          <td><button type="button" class="ir-copy" data-ir-copy="${i}" title="Copiar discriminação" aria-label="Copiar discriminação de ${escapeHtml(a.ticker)}"><i class="ph-bold ph-copy"></i></button></td></tr>`
        ),
        "Nenhuma posição nesse ano."
      )}
    </div>
    <div class="grid grid-cols-1 xl:grid-cols-2 gap-6">
      <div><p class="text-sm font-bold mb-2">Rendimentos isentos <span class="text-[11px] text-slate-500 font-medium">(dividendos: código 09 · FII: veja o código no informe da administradora)</span></p>
        ${table(["Ativo", "Tipo", "Valor"], r.exempt.map((d) => `<tr><td class="font-semibold">${escapeHtml(d.ticker)}</td><td>${escapeHtml(d.type)}</td><td>${formatCurrency(d.total)}</td></tr>`), "Nenhum provento isento nesse ano.")}</div>
      <div><p class="text-sm font-bold mb-2">Tributação exclusiva <span class="text-[11px] text-slate-500 font-medium">(JCP: código 10)</span></p>
        ${table(["Ativo", "Tipo", "Valor"], r.exclusive.map((d) => `<tr><td class="font-semibold">${escapeHtml(d.ticker)}</td><td>${escapeHtml(d.type)}</td><td>${formatCurrency(d.total)}</td></tr>`), "Nenhum JCP nesse ano.")}</div>
    </div>
    <div><p class="text-sm font-bold mb-2">Vendas</p>
      ${table(["Data", "Ativo", "Qtd.", "Valor", "Resultado"], r.sales.map((s) => `<tr><td>${s.date.split("-").reverse().join("/")}</td><td class="font-semibold">${escapeHtml(s.ticker)}</td><td>${s.qty}</td><td>${formatCurrency(s.total)}</td><td class="${s.result >= 0 ? "text-emerald-400" : "text-red-400"}">${formatCurrency(s.result)}</td></tr>`), "Nenhuma venda nesse ano.")}
      <p class="text-[11px] text-slate-500 mt-2">Os códigos e linhas são os do programa IRPF atual; o CNPJ da fonte pagadora está no informe da corretora/administradora. É um apoio para preencher, não substitui a conferência.</p>
    </div>`;
}

export function renderIr(partial = {}) {
  Object.assign(data, partial);
  render();
}

export function bindIr() {
  if (!$("ir-year")) return;
  enhanceSelect("ir-year");
  $("ir-year").addEventListener("change", (e) => ((year = Number(e.target.value)), render()));
  $("ir-body").addEventListener("click", async (e) => {
    const i = e.target.closest("[data-ir-copy]")?.dataset.irCopy;
    if (i == null || !last) return;
    try {
      await navigator.clipboard.writeText(last.assets[Number(i)].text);
      showToast("Discriminação copiada.", "success");
    } catch {
      showToast("Não consegui copiar.", "error");
    }
  });
  $("ir-export-csv").addEventListener("click", () => {
    if (!last) return;
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([irToCsv(last)], { type: "text/csv;charset=utf-8" })), download: `aportfy-ir-${last.year}.csv` });
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(a.href);
  });
}
