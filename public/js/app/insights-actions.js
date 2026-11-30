// =========================================================
// AportFy — app/insights-actions.js
// Assistente (salvar/desfazer), importação de extrato OFX/CSV, extrato, calendário,
// conquistas e retrospectiva.
// =========================================================

import * as ui from "../ui.js";
import { addTransactions, deleteTransaction } from "../db.js";
import { dedupeImport, parseStatementFile } from "../insights.js";
import { activeSpaceId, session } from "./session.js";

// No casal, quem lança a despesa é quem pagou (base do acerto de contas).
const withPayer = (list) => (session.activeMode === "couple" ? list.map((t) => (t.type === "expense" ? { ...t, paidBy: session.activeUser.uid } : t)) : list);
const removeAll = (ids) => Promise.all(ids.map((id) => deleteTransaction(session.activeMode, activeSpaceId(), id)));

/** Lê o arquivo em UTF-8; se vier com caracteres quebrados, tenta Windows-1252 (OFX de banco costuma vir assim). */
async function readText(file) {
  const buf = await file.arrayBuffer();
  const utf8 = new TextDecoder("utf-8").decode(buf);
  return utf8.includes("�") ? new TextDecoder("windows-1252").decode(buf) : utf8;
}

async function importStatement(file) {
  try {
    const parsed = parseStatementFile(file.name, await readText(file));
    if (!parsed.length) return ui.showToast("Não reconheci transações nesse arquivo. Use o OFX ou o CSV exportado pelo banco.", "error");
    const rows = dedupeImport(parsed, session.latestTransactions);
    if (!rows.length) return ui.showToast(`As ${parsed.length} transações do arquivo já estão no app.`, "info");
    const income = rows.filter((r) => r.type === "income").length;
    const skipped = parsed.length - rows.length;
    if (!window.confirm(`Importar ${rows.length} transações (${income} entradas e ${rows.length - income} saídas)?${skipped ? `\n${skipped} já existiam e serão ignoradas.` : ""}\nAs categorias são escolhidas pela descrição e podem ser editadas depois.`)) return;
    const ids = await addTransactions(session.activeMode, activeSpaceId(), withPayer(rows));
    ui.showToast(`${ids.length} transações importadas.`, "success", { label: "Desfazer", onClick: () => removeAll(ids).then(() => ui.showToast("Importação desfeita.", "info")) });
  } catch (err) {
    console.error(err);
    ui.showToast("Erro ao importar o extrato.", "error");
  }
}

export function bindInsightsActions() {
  ui.bindInsights();
  ui.bindWrapped();
  ui.bindAssistant({
    getTransactions: () => session.latestTransactions,
    onCommit: (list) => addTransactions(session.activeMode, activeSpaceId(), withPayer(list)),
    onUndo: removeAll,
  });
  const input = document.getElementById("statement-import-file");
  input?.addEventListener("change", () => {
    const file = input.files?.[0];
    input.value = "";
    if (file) importStatement(file);
  });
}
