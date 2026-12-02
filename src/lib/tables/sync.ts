/**
 * Tables from spreadsheets: pick a file, read a linked source again,
 * create a table from a grid, refresh a linked table, export CSV.
 * Reading and the dialogs are in Rust (sheets.rs); logic in sources.ts.
 */
import { invoke } from "@tauri-apps/api/core";
import { addColumn, addRows, applySync, createTable, listRows, updateTable, type NewColumn } from "../db/tables";
import type { IconName } from "../ui/iconNames";
import { toCsv } from "./csv";
import { bookGrids, boardColumnName, incomingCells, looksLikeFollowup, matchHeaders, trackingColumns, type Book, type Picked } from "./sources";
import {
  CHOICE_COLORS, exportGrid, gsheetCsvUrl, inferColumns, syncPlan, type Column, type ColumnType, type DataTable, type Grid, type Row, type TableSource,
} from "./tables";

export const pickSpreadsheet = () => invoke<Picked | null>("sheet_pick");

/** Grids of a source (Google Sheets: one; a workbook: one per sheet). */
export async function readSource(source: Pick<TableSource, "kind" | "ref">): Promise<{ name: string; grid: Grid }[]> {
  if (source.kind === "gsheet") {
    const url = gsheetCsvUrl(source.ref);
    if (!url) throw new Error("Ce lien n'est pas un lien Google Sheets.");
    return bookGrids({ kind: "csv", text: await invoke<string>("sheet_fetch", { url }) });
  }
  return bookGrids(await invoke<Book>("sheet_read", { path: source.ref }));
}

export interface ImportChoice {
  name: string;
  icon: IconName;
  grid: Grid;
  /** Type of each column (guessed, changed by the user). */
  types: ColumnType[];
  /** null: copy once (all editable); else stays linked. */
  source: Omit<TableSource, "keyColumn"> | null;
  /** Column that identifies a row (linked tables). */
  keyIndex: number;
  /** Add Étape, Montant, Prochaine relance, Notes when missing. */
  tracking: boolean;
}

/** New table from an imported grid; returns its id. */
export async function createFromGrid(c: ImportChoice): Promise<string> {
  const guessed = inferColumns(c.grid);
  const columns: NewColumn[] = c.grid.headers.map((name, i) => {
    const type = c.types[i];
    const values = [...new Set(c.grid.rows.map((r) => (r[i] ?? "").trim()).filter(Boolean))];
    return {
      name, type,
      choices: type === "choice" ? (guessed[i].type === "choice" ? guessed[i].choices : values.slice(0, 30).map((value, j) => ({ value, color: CHOICE_COLORS[j % CHOICE_COLORS.length] }))) : [],
      followup: looksLikeFollowup(name, type),
      sourceName: c.source ? name : null,
    };
  });
  const all: NewColumn[] = c.tracking ? [...columns, ...trackingColumns(columns)] : columns;
  const { id, columnIds } = await createTable(c.name, c.icon, all, { board: boardColumnName(all), source: c.source ?? undefined });
  const cols = all.map((x, i) => ({ id: columnIds[i], type: x.type, sourceName: x.sourceName ?? null })) as Column[];
  const incoming = incomingCells(c.grid, c.grid.headers.map((_, i) => cols[i]));
  if (c.source) {
    const key = columnIds[c.keyIndex] ?? columnIds[0];
    await updateTable(id, { keyColumn: key });
    const plan = syncPlan([], incoming, key);
    await addRows(id, plan.inserts.map((p) => ({ cells: p.cells, key: p.key })));
    // Rows without a key (empty cell) are added too, without a link.
    const keyed = new Set(plan.inserts.map((p) => p.cells));
    await addRows(id, incoming.filter((r) => !keyed.has(r)).map((cells) => ({ cells })));
    await updateTable(id, { syncedAt: new Date().toISOString() });
  } else {
    await addRows(id, incoming.map((cells) => ({ cells })));
  }
  return id;
}

export interface RefreshResult {
  added: number;
  updated: number;
  missing: number;
  newColumns: number;
}

/** Read the source again: new rows added, changed ones updated, gone ones marked; columns typed here untouched. */
export async function refreshTable(table: DataTable, columns: Column[]): Promise<RefreshResult> {
  const src = table.source;
  if (!src) return { added: 0, updated: 0, missing: 0, newColumns: 0 };
  const grids = await readSource(src);
  const sheet = grids.find((g) => g.name === (src.sheet ?? "")) ?? grids[0];
  if (!sheet) throw new Error("La source est vide.");
  const mine = columns.filter((c) => c.tableId === table.id);
  const matched = matchHeaders(sheet.grid.headers, mine);
  // Headers new in the source become columns.
  const guessed = inferColumns(sheet.grid);
  let newColumns = 0;
  for (const [i, m] of matched.entries()) {
    if (m) continue;
    const g = guessed[i];
    const id = await addColumn(table.id, { name: g.name, type: g.type, choices: g.choices, followup: looksLikeFollowup(g.name, g.type), sourceName: g.name });
    matched[i] = { id, tableId: table.id, name: g.name, type: g.type, choices: g.choices, followup: false, sourceName: g.name, position: 0 };
    newColumns++;
  }
  const key = src.keyColumn ?? matched[0]?.id;
  if (!key) throw new Error("Aucune colonne pour reconnaître les lignes.");
  const rows: Row[] = await listRows(table.id);
  const plan = syncPlan(rows, incomingCells(sheet.grid, matched), key);
  await applySync(table.id, plan);
  return { added: plan.inserts.length, updated: plan.updates.length, missing: plan.missing.length, newColumns };
}

/** Save dialog then CSV file; returns the path, or null if cancelled. */
export function exportCsv(name: string, columns: Column[], rows: Row[]) {
  return invoke<string | null>("sheet_save_csv", { name, content: toCsv(exportGrid(columns, rows)) });
}
