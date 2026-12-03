/**
 * Tables ("Tableaux"): our own small spreadsheet. A table has typed
 * columns and rows of cells (strings, by column id). It can be typed here
 * or linked to a source (CSV or Excel file, Google Sheets): the source's
 * columns are refreshed from it, the columns added here (étape, relance,
 * notes…) stay. Pure logic, tested.
 */
import type { IconName } from "../ui/iconNames";
import { addDays, parseDateWord, today as todayOf } from "../dates";

export type ColumnType = "text" | "longtext" | "number" | "money" | "date" | "choice" | "check" | "email" | "phone" | "url";

export interface Choice {
  value: string;
  color: string;
  /** The row is done at this step (Signé, Perdu): no more follow-ups. */
  closed?: boolean;
}

export interface Column {
  id: string;
  tableId: string;
  name: string;
  type: ColumnType;
  choices: Choice[];
  /** A date column whose dates are follow-ups (relances). */
  followup: boolean;
  /** Header of the source this column comes from; null = kept in LifeOS only. */
  sourceName: string | null;
  position: number;
}

export type SourceKind = "csv" | "xlsx" | "gsheet";

export interface TableSource {
  kind: SourceKind;
  /** File path, or the Google Sheets link. */
  ref: string;
  /** Sheet of a workbook (xlsx, ods). */
  sheet: string | null;
  /** Column id whose value matches a source row to a row here. */
  keyColumn: string | null;
}

export interface DataTable {
  id: string;
  name: string;
  icon: IconName;
  position: number;
  source: TableSource | null;
  syncedAt: string | null;
  view: "grid" | "board";
  /** Choice column the board groups by. */
  boardColumn: string | null;
}

export interface Row {
  id: string;
  tableId: string;
  cells: Record<string, string>;
  /** Key of the source row (linked tables). */
  sourceKey: string | null;
  /** No longer in the source: kept, shown apart. */
  missing: boolean;
  position: number;
  createdAt: string;
  updatedAt: string;
}

export const COLUMN_TYPES: { type: ColumnType; label: string; icon: IconName }[] = [
  { type: "text", label: "Texte", icon: "type" },
  { type: "longtext", label: "Texte long", icon: "text-align-start" },
  { type: "number", label: "Nombre", icon: "hash" },
  { type: "money", label: "Montant (€)", icon: "euro" },
  { type: "date", label: "Date", icon: "calendar" },
  { type: "choice", label: "Choix (étape…)", icon: "circle-dot" },
  { type: "check", label: "Case à cocher", icon: "square-check" },
  { type: "email", label: "E-mail", icon: "mail" },
  { type: "phone", label: "Téléphone", icon: "phone" },
  { type: "url", label: "Lien", icon: "link" },
];

export const CHOICE_COLORS = ["#94a3b8", "#60a5fa", "#a78bfa", "#f59e0b", "#22c55e", "#ef4444", "#14b8a6", "#ec4899", "#f97316", "#84cc16"];

// ------------------------------------------------------------ values

/** "1 234,50 €", "1,234.50", "-12", "12 %" → number; null when not a number. */
export function parseNumber(raw: string): number | null {
  let s = raw.trim().replace(/[\s\u00a0\u202f]/g, "").replace(/€|\$|£|EUR|%/gi, "");
  if (!s || !/^[-+]?[\d.,]+$/.test(s)) return null;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma >= 0 && lastDot >= 0) {
    // The last of the two is the decimal separator.
    s = lastComma > lastDot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (lastComma >= 0) {
    s = (s.match(/,/g)!.length > 1) ? s.replace(/,/g, "") : s.replace(",", ".");
  } else if ((s.match(/\./g)?.length ?? 0) > 1) {
    s = s.replace(/\./g, "");
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const pad = (n: number) => String(n).padStart(2, "0");
const validDay = (y: number, m: number, d: number) => {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

/** "2026-03-12", "12/03/2026", "12/03/26", "12.03.2026", an ISO date-time → "2026-03-12"; else null. */
export function parseDate(raw: string): string | null {
  const s = raw.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ][\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)?$/);
  if (m) {
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    return validDay(y, mo, d) ? `${y}-${pad(mo)}-${pad(d)}` : null;
  }
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})(?:\s+[\d:]+)?$/);
  if (m) {
    const d = Number(m[1]);
    const mo = Number(m[2]);
    let y = Number(m[3]);
    if (y < 100) y += 2000;
    return validDay(y, mo, d) ? `${y}-${pad(mo)}-${pad(d)}` : null;
  }
  return null;
}

const TRUE = new Set(["oui", "yes", "true", "vrai", "1", "x", "✓", "✔", "ok"]);
const FALSE = new Set(["non", "no", "false", "faux", "0", ""]);

/** Yes/no; null when the text is neither. */
export function parseCheck(raw: string): boolean | null {
  const s = raw.trim().toLowerCase();
  if (TRUE.has(s)) return true;
  if (FALSE.has(s)) return false;
  return null;
}

/**
 * Stored text of a value typed or imported: numbers with a dot, dates as
 * YYYY-MM-DD, check boxes as "1" or "". A value that does not read as its
 * type is kept as typed (nothing is lost).
 */
export function normalizeCell(type: ColumnType, raw: string, now: Date = new Date()): string {
  const s = (raw ?? "").trim();
  if (!s) return "";
  switch (type) {
    case "number":
    case "money": {
      const n = parseNumber(s);
      return n === null ? s : String(Math.round(n * 100) / 100);
    }
    case "date": {
      // Typed: also "demain", "lundi", "28/11", "+3" (in 3 days).
      const plus = s.match(/^\+\s*(\d{1,3})\s*j?$/i);
      if (plus) return addDays(todayOf(now), Number(plus[1]));
      return parseDate(s) ?? parseDateWord(s, now) ?? s;
    }
    case "check":
      return parseCheck(s) ? "1" : parseCheck(s) === false ? "" : s;
    case "longtext":
      return (raw ?? "").replace(/\r\n/g, "\n").trim();
    default:
      return s;
  }
}

const money = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const num = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });

/** A stored value as it is typed again (12/03/2026, 1200,5). */
export function editText(type: ColumnType, value: string): string {
  if ((type === "money" || type === "number") && /^-?\d+(\.\d+)?$/.test(value)) return value.replace(".", ",");
  const m = type === "date" ? value.match(/^(\d{4})-(\d{2})-(\d{2})$/) : null;
  return m ? `${m[3]}/${m[2]}/${m[1]}` : value;
}

/** Text shown in a cell. */
export function formatCell(type: ColumnType, value: string, today?: string): string {
  if (!value) return "";
  switch (type) {
    case "money": {
      const n = Number(value);
      return Number.isFinite(n) ? money.format(n).replace(/\u202f/g, "\u00a0") : value;
    }
    case "number": {
      const n = Number(value);
      return Number.isFinite(n) ? num.format(n).replace(/\u202f/g, "\u00a0") : value;
    }
    case "date": {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
      const d = new Date(`${value}T00:00:00`);
      const sameYear = today ? value.slice(0, 4) === today.slice(0, 4) : false;
      return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: sameYear ? undefined : "numeric" });
    }
    case "check":
      return value === "1" ? "Oui" : value;
    default:
      return value;
  }
}

// ------------------------------------------------------------ import

const HINTS: [RegExp, ColumnType][] = [
  [/e-?mail|courriel|mail/i, "email"],
  [/t[ée]l[ée]?phone|^t[ée]l\b|portable|mobile|phone/i, "phone"],
  [/site|url|lien|web|link/i, "url"],
  [/montant|prix|€|\bca\b|chiffre|budget|total|tarif|devis/i, "money"],
  [/date|relance|rdv|[ée]ch[ée]ance|rappel|deadline/i, "date"],
  [/statut|[ée]tape|status|stage|[ée]tat/i, "choice"],
  [/note|commentaire|remarque|description/i, "longtext"],
];

const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const isUrl = (s: string) => /^(https?:\/\/|www\.)\S+$/i.test(s);
const isPhone = (s: string) => /^\+?[\d\s.()-]{8,20}$/.test(s) && (s.match(/\d/g)?.length ?? 0) >= 8;

/** Column type from its header and values (empty cells ignored). */
export function inferType(header: string, values: string[]): ColumnType {
  const vals = values.map((v) => v.trim()).filter(Boolean);
  const all = (f: (s: string) => boolean) => vals.length > 0 && vals.every(f);
  const hint = HINTS.find(([re]) => re.test(header))?.[1];
  if (all(isEmail)) return "email";
  if (all(isUrl)) return "url";
  if (all((s) => parseDate(s) !== null)) return "date";
  if (all(isPhone) && (hint === "phone" || vals.every((s) => /^(\+33|0)[1-9]/.test(s.replace(/[\s.()-]/g, ""))))) return "phone";
  if (all((s) => parseNumber(s) !== null)) {
    return hint === "money" || vals.some((v) => v.includes("€")) ? "money" : "number";
  }
  if (all((s) => parseCheck(s) !== null) && vals.some((s) => parseCheck(s) === true) && new Set(vals.map((v) => v.toLowerCase())).size <= 2) return "check";
  if (hint === "longtext" || vals.some((v) => v.length > 80 || v.includes("\n"))) return "longtext";
  const distinct = new Set(vals);
  if (hint === "choice" && distinct.size <= 16) return "choice";
  if (vals.length >= 6 && distinct.size <= 8 && distinct.size <= vals.length / 2) return "choice";
  if (hint && hint !== "choice" && vals.length === 0) return hint;
  return "text";
}

export interface ImportedColumn {
  name: string;
  type: ColumnType;
  choices: Choice[];
}

/** Headers made usable: empty ones named, duplicates numbered. */
export function cleanHeaders(headers: string[]): string[] {
  const seen = new Map<string, number>();
  return headers.map((h, i) => {
    const base = h.trim().replace(/\s+/g, " ").slice(0, 60) || `Colonne ${i + 1}`;
    const n = (seen.get(base.toLowerCase()) ?? 0) + 1;
    seen.set(base.toLowerCase(), n);
    return n > 1 ? `${base} (${n})` : base;
  });
}

export interface Grid {
  headers: string[];
  rows: string[][];
}

/** Cells of a sheet → headers (first non-empty row) and data rows; empty rows and trailing empty columns dropped. */
export function gridFrom(cells: string[][]): Grid {
  const rows = cells.map((r) => r.map((c) => (c ?? "").toString()));
  const first = rows.findIndex((r) => r.some((c) => c.trim()));
  if (first < 0) return { headers: [], rows: [] };
  const body = rows.slice(first + 1).filter((r) => r.some((c) => c.trim()));
  let width = Math.max(rows[first].length, ...body.map((r) => r.length));
  const used = (i: number) => (rows[first][i] ?? "").trim() || body.some((r) => (r[i] ?? "").trim());
  while (width > 0 && !used(width - 1)) width--;
  const fit = (r: string[]) => Array.from({ length: width }, (_, i) => r[i] ?? "");
  return { headers: cleanHeaders(fit(rows[first])), rows: body.map(fit) };
}

/** Columns guessed from a grid: type and, for choices, the values met. */
export function inferColumns(grid: Grid): ImportedColumn[] {
  return grid.headers.map((name, i) => {
    const values = grid.rows.map((r) => r[i] ?? "");
    const type = inferType(name, values);
    const choices = type === "choice"
      ? [...new Set(values.map((v) => v.trim()).filter(Boolean))].map((value, j) => ({ value, color: CHOICE_COLORS[j % CHOICE_COLORS.length] }))
      : [];
    return { name, type, choices };
  });
}

/** Index of the column that best tells rows apart: all filled, all different; prefers e-mails, then names. */
export function pickKeyColumn(grid: Grid, types: ColumnType[]): number {
  const unique = grid.headers.map((_, i) => {
    const vals = grid.rows.map((r) => keyOf(r[i] ?? ""));
    return vals.every(Boolean) && new Set(vals).size === vals.length;
  });
  const order = (i: number) => (types[i] === "email" ? 0 : types[i] === "text" ? 1 : types[i] === "url" || types[i] === "phone" ? 2 : 3);
  const candidates = grid.headers.map((_, i) => i).filter((i) => unique[i]).sort((a, b) => order(a) - order(b) || a - b);
  return candidates[0] ?? 0;
}

/** Key used to match rows: case and spaces ignored. */
export const keyOf = (v: string) => v.trim().toLowerCase().replace(/\s+/g, " ");

// ------------------------------------------------------------ refresh from the source

export interface SyncPlan {
  /** Rows whose source cells changed (cells = all their cells after the change). */
  updates: { id: string; cells: Record<string, string>; back: boolean }[];
  inserts: { key: string; cells: Record<string, string> }[];
  /** Rows no longer in the source (kept, marked). */
  missing: string[];
}

/**
 * What a refresh changes. `incoming`: source rows as cells of the source
 * columns (by column id). Rows match on the key column; a key met twice
 * gets "#2", "#3". Columns kept in LifeOS are never touched.
 */
export function syncPlan(existing: Row[], incoming: Record<string, string>[], keyColumn: string): SyncPlan {
  const byKey = new Map(existing.filter((r) => r.sourceKey !== null).map((r) => [r.sourceKey!, r]));
  const seen = new Map<string, number>();
  const plan: SyncPlan = { updates: [], inserts: [], missing: [] };
  const met = new Set<string>();
  for (const cells of incoming) {
    const base = keyOf(cells[keyColumn] ?? "");
    if (!base) continue;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    const key = n > 1 ? `${base}#${n}` : base;
    met.add(key);
    const row = byKey.get(key);
    if (!row) {
      plan.inserts.push({ key, cells });
      continue;
    }
    const changed = Object.entries(cells).some(([k, v]) => (row.cells[k] ?? "") !== v);
    if (changed || row.missing) plan.updates.push({ id: row.id, cells: { ...row.cells, ...cells }, back: row.missing });
  }
  for (const r of existing) if (r.sourceKey !== null && !met.has(r.sourceKey) && !r.missing) plan.missing.push(r.id);
  return plan;
}

// ------------------------------------------------------------ views

/** Title of a row: its first text cell (or the first non-empty one). */
export function rowTitle(row: Row, columns: Column[]): string {
  const text = columns.find((c) => c.type === "text" && row.cells[c.id]?.trim());
  if (text) return row.cells[text.id].trim();
  const any = columns.find((c) => row.cells[c.id]?.trim());
  return any ? formatCell(any.type, row.cells[any.id]) : "Sans titre";
}

/** Rows whose cells contain every word of the query (accents and case ignored). */
export function filterRows(rows: Row[], columns: Column[], query: string): Row[] {
  const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return rows;
  return rows.filter((r) => {
    const hay = fold(columns.map((c) => `${r.cells[c.id] ?? ""} ${formatCell(c.type, r.cells[c.id] ?? "")}`).join(" "));
    return words.every((w) => hay.includes(w));
  });
}

/** Rows sorted on a column; empty cells last. */
export function sortRows(rows: Row[], column: Column, dir: "asc" | "desc"): Row[] {
  const numeric = column.type === "number" || column.type === "money";
  const order = column.type === "choice" ? column.choices.map((c) => c.value) : null;
  const val = (r: Row) => r.cells[column.id] ?? "";
  return [...rows].sort((a, b) => {
    const x = val(a);
    const y = val(b);
    if (!x || !y) return !x && !y ? 0 : !x ? 1 : -1;
    let c: number;
    if (numeric) c = (Number(x) || 0) - (Number(y) || 0);
    else if (order) c = (order.indexOf(x) + 1 || 999) - (order.indexOf(y) + 1 || 999);
    else c = x.localeCompare(y, "fr", { sensitivity: "base", numeric: true });
    return dir === "asc" ? c : -c;
  });
}

export interface BoardGroup {
  value: string;
  label: string;
  color: string;
  rows: Row[];
  /** Sum of the first money column. */
  total: number;
}

/** Board: one group per choice (in order), then "Sans étape" and values not in the choices. */
export function boardGroups(rows: Row[], column: Column, moneyColumn: Column | null): BoardGroup[] {
  const groups: BoardGroup[] = column.choices.map((c) => ({ value: c.value, label: c.value, color: c.color, rows: [], total: 0 }));
  const other: BoardGroup = { value: "", label: `Sans ${column.name.toLowerCase()}`, color: "#94a3b8", rows: [], total: 0 };
  for (const r of rows) {
    const v = r.cells[column.id] ?? "";
    let g = groups.find((x) => x.value === v);
    if (!g && v) {
      g = { value: v, label: v, color: "#94a3b8", rows: [], total: 0 };
      groups.push(g);
    }
    (g ?? other).rows.push(r);
  }
  const all = other.rows.length ? [other, ...groups] : groups;
  if (moneyColumn) for (const g of all) g.total = g.rows.reduce((s, r) => s + (Number(r.cells[moneyColumn.id]) || 0), 0);
  return all;
}

// ------------------------------------------------------------ follow-ups

export interface Followup {
  table: DataTable;
  row: Row;
  column: Column;
  title: string;
  date: string;
  overdue: boolean;
}

/** Whether a row is at a closed step (Signé, Perdu…) of one of its choice columns. */
export function isClosed(row: Row, columns: Column[]): boolean {
  return columns.some((c) => c.type === "choice" && c.choices.some((ch) => ch.closed && ch.value === row.cells[c.id]));
}

/** Follow-ups due by `until` (YYYY-MM-DD), oldest first; closed rows and rows gone from the source skipped. */
export function dueFollowups(
  tables: DataTable[], columns: Column[], rows: Row[], today: string, until = today,
): Followup[] {
  const out: Followup[] = [];
  for (const t of tables) {
    const cols = columns.filter((c) => c.tableId === t.id);
    const fcols = cols.filter((c) => c.followup && c.type === "date");
    if (!fcols.length) continue;
    for (const r of rows) {
      if (r.tableId !== t.id || r.missing || isClosed(r, cols)) continue;
      for (const c of fcols) {
        const d = r.cells[c.id];
        if (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= until) {
          out.push({ table: t, row: r, column: c, title: rowTitle(r, cols), date: d, overdue: d < today });
        }
      }
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}

// ------------------------------------------------------------ templates

export interface TemplateColumn {
  name: string;
  type: ColumnType;
  choices?: Choice[];
  followup?: boolean;
}

export interface Template {
  id: string;
  name: string;
  desc: string;
  icon: IconName;
  columns: TemplateColumn[];
  /** Column name the board groups by. */
  board?: string;
}

const steps = (list: [string, string, boolean?][]): Choice[] => list.map(([value, color, closed]) => ({ value, color, ...(closed ? { closed } : {}) }));

export const TEMPLATES: Template[] = [
  {
    id: "crm", name: "Clients & prospects", icon: "briefcase",
    desc: "Qui contacter, où tu en es avec chacun (étapes), les montants et les relances.",
    board: "Étape",
    columns: [
      { name: "Entreprise", type: "text" },
      { name: "Contact", type: "text" },
      { name: "E-mail", type: "email" },
      { name: "Téléphone", type: "phone" },
      { name: "Étape", type: "choice", choices: steps([
        ["À contacter", "#94a3b8"], ["Contacté", "#60a5fa"], ["Rendez-vous", "#a78bfa"], ["Devis envoyé", "#f59e0b"],
        ["Signé", "#22c55e", true], ["Perdu", "#ef4444", true],
      ]) },
      { name: "Montant", type: "money" },
      { name: "Prochaine relance", type: "date", followup: true },
      { name: "Source", type: "choice", choices: steps([["Prospection", "#60a5fa"], ["Bouche-à-oreille", "#22c55e"], ["Site", "#a78bfa"], ["Réseaux", "#ec4899"]]) },
      { name: "Notes", type: "longtext" },
    ],
  },
  {
    id: "blank", name: "Tableau vide", icon: "list", desc: "Tes propres colonnes, comme une feuille de calcul.",
    columns: [{ name: "Nom", type: "text" }, { name: "Notes", type: "longtext" }],
  },
];

// ------------------------------------------------------------ export

/** Rows as a grid (header first) with values as shown, for CSV export. */
export function exportGrid(columns: Column[], rows: Row[]): string[][] {
  const plain = (c: Column, v: string) =>
    c.type === "money" || c.type === "number" ? (v ? v.replace(".", ",") : "") : c.type === "check" ? (v === "1" ? "oui" : v) : v;
  return [columns.map((c) => c.name), ...rows.map((r) => columns.map((c) => plain(c, r.cells[c.id] ?? "")))];
}

// ------------------------------------------------------------ Google Sheets

/**
 * A Google Sheets link → the address of its CSV export: a shared link
 * (".../d/<id>/edit#gid=N", readable by anyone with the link) or a
 * "Publier sur le web" link (".../d/e/<id>/pub..."). Null for other links.
 */
export function gsheetCsvUrl(link: string): string | null {
  let u: URL;
  try {
    u = new URL(link.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.hostname !== "docs.google.com" || !u.pathname.startsWith("/spreadsheets/")) return null;
  const pub = u.pathname.match(/^\/spreadsheets\/d\/e\/([\w-]+)\/pub(?:html)?/);
  if (pub) {
    const gid = u.searchParams.get("gid");
    return `https://docs.google.com/spreadsheets/d/e/${pub[1]}/pub?output=csv${gid ? `&gid=${gid}` : ""}`;
  }
  const doc = u.pathname.match(/^\/spreadsheets\/d\/([\w-]+)/);
  if (!doc) return null;
  const gid = u.searchParams.get("gid") ?? u.hash.match(/gid=(\d+)/)?.[1];
  return `https://docs.google.com/spreadsheets/d/${doc[1]}/export?format=csv${gid ? `&gid=${gid}` : ""}`;
}

/** Postal address of a row from its columns (Adresse, Ville, Code postal…), one part per line. */
export function rowAddress(row: Row, columns: Column[]): string {
  const pick = (re: RegExp) => columns.filter((c) => re.test(c.name)).map((c) => (row.cells[c.id] ?? "").trim()).filter(Boolean);
  const parts = [...pick(/adresse|rue|address/i), ...pick(/code ?postal|^cp$/i), ...pick(/^ville|commune|city/i)];
  return [...new Set(parts)].join("\n");
}
