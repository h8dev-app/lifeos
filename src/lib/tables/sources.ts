/**
 * From a spreadsheet read by Rust (src-tauri/src/sheets.rs) to table rows:
 * grids of a book, source headers matched to columns, cells by column,
 * follow-up columns added to an imported list. Pure, tested.
 */
import { parseCsv } from "./csv";
import { gridFrom, normalizeCell, TEMPLATES, type Column, type ColumnType, type Grid, type TemplateColumn } from "./tables";

/** What sheets.rs returns for a file or a Google Sheets. */
export type Book = { kind: "csv"; text: string } | { kind: "sheets"; sheets: { name: string; rows: string[][] }[] };

export interface Picked {
  path: string;
  name: string;
  book: Book;
}

/** Sheets of a book as grids (empty sheets left out). A CSV is one sheet named "". */
export function bookGrids(book: Book): { name: string; grid: Grid }[] {
  if (book.kind === "csv") return [{ name: "", grid: gridFrom(parseCsv(book.text)) }];
  return book.sheets.map((s) => ({ name: s.name, grid: gridFrom(s.rows) })).filter((s) => s.grid.headers.length > 0);
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** For each source header: the column it fills (by its source name), or null when new. */
export function matchHeaders(headers: string[], columns: Column[]): (Column | null)[] {
  return headers.map((h) => columns.find((c) => c.sourceName !== null && same(c.sourceName, h)) ?? null);
}

/** Source rows as cells of the matched columns, normalized by column type. */
export function incomingCells(grid: Grid, matched: (Column | null)[]): Record<string, string>[] {
  return grid.rows.map((r) => {
    const cells: Record<string, string> = {};
    matched.forEach((c, i) => {
      if (c) cells[c.id] = normalizeCell(c.type, r[i] ?? "");
    });
    return cells;
  });
}

/** A date column named like a follow-up (Relance, Rappel…). */
export const looksLikeFollowup = (name: string, type: ColumnType) => type === "date" && /relance|rappel|follow/i.test(name);

const CRM = TEMPLATES.find((t) => t.id === "crm")!;
const pick = (name: string) => CRM.columns.find((c) => c.name === name)!;

/**
 * Follow-up columns to add to an imported list (kept in LifeOS): Étape,
 * Montant, Prochaine relance, Notes; each one only if the list has no
 * column playing that part already.
 */
export function trackingColumns(cols: { name: string; type: ColumnType }[]): TemplateColumn[] {
  const has = (f: (c: { name: string; type: ColumnType }) => boolean) => cols.some(f);
  const out: TemplateColumn[] = [];
  if (!has((c) => c.type === "choice" && /statut|[ée]tape|status|stage|[ée]tat/i.test(c.name))) out.push(pick("Étape"));
  if (!has((c) => c.type === "money")) out.push(pick("Montant"));
  if (!has((c) => looksLikeFollowup(c.name, c.type))) out.push(pick("Prochaine relance"));
  if (!has((c) => c.type === "longtext" && /note|comment/i.test(c.name))) out.push(pick("Notes"));
  return out;
}

/** Column the board groups by: a step/status choice column, else the first choice column. */
export function boardColumnName(cols: { name: string; type: ColumnType }[]): string | undefined {
  const choice = cols.filter((c) => c.type === "choice");
  return (choice.find((c) => /statut|[ée]tape|status|stage|[ée]tat/i.test(c.name)) ?? choice[0])?.name;
}
