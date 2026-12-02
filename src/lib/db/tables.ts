/** Tables "Tableaux" (SQLite): tables, columns, rows. Logic: lib/tables/tables.ts. */
import { isIconName, type IconName } from "../ui/iconNames";
import {
  normalizeCell, type Choice, type Column, type ColumnType, type DataTable, type Row, type SyncPlan, type TableSource, type TemplateColumn,
} from "../tables/tables";
import { getDb, newId, nowIso } from "./client";

interface TableRow {
  id: string; name: string; icon: string; position: number;
  source_kind: TableSource["kind"] | null; source_ref: string | null; source_sheet: string | null; source_key: string | null;
  synced_at: string | null; view: "grid" | "board"; board_column: string | null;
}

const toTable = (r: TableRow): DataTable => ({
  id: r.id, name: r.name, icon: (isIconName(r.icon) ? r.icon : "list") as IconName, position: r.position,
  source: r.source_kind && r.source_ref ? { kind: r.source_kind, ref: r.source_ref, sheet: r.source_sheet, keyColumn: r.source_key } : null,
  syncedAt: r.synced_at, view: r.view, boardColumn: r.board_column,
});

const parseJson = <T>(s: string, fallback: T): T => {
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
};

// ------------------------------------------------------------ tables

export async function listTables(): Promise<DataTable[]> {
  const db = await getDb();
  const rows = await db.select<TableRow[]>(
    `SELECT id, name, icon, position, source_kind, source_ref, source_sheet, source_key, synced_at, view, board_column
     FROM data_tables WHERE deleted_at IS NULL ORDER BY position, name`,
  );
  return rows.map(toTable);
}

export interface NewColumn extends TemplateColumn {
  sourceName?: string | null;
}

/** A table with its columns; returns its id and the column ids (in order). */
export async function createTable(
  name: string, icon: IconName, columns: NewColumn[], opts: { board?: string; source?: Omit<TableSource, "keyColumn"> } = {},
): Promise<{ id: string; columnIds: string[] }> {
  const db = await getDb();
  const id = newId();
  const now = nowIso();
  await db.execute(
    `INSERT INTO data_tables (id, name, icon, position, source_kind, source_ref, source_sheet, created_at, updated_at)
     VALUES ($1, $2, $3, (SELECT COALESCE(MAX(position), 0) + 1 FROM data_tables), $4, $5, $6, $7, $7)`,
    [id, name.trim().slice(0, 60) || "Tableau", icon, opts.source?.kind ?? null, opts.source?.ref ?? null, opts.source?.sheet ?? null, now],
  );
  const columnIds: string[] = [];
  for (const [i, c] of columns.entries()) {
    columnIds.push(await insertColumn(id, c, i));
  }
  const board = opts.board ? columnIds[columns.findIndex((c) => c.name === opts.board)] : undefined;
  if (board) await db.execute("UPDATE data_tables SET board_column = $1 WHERE id = $2", [board, id]);
  return { id, columnIds };
}

export async function updateTable(id: string, change: Partial<Pick<DataTable, "name" | "icon" | "view" | "boardColumn" | "syncedAt">> & { keyColumn?: string | null }) {
  const db = await getDb();
  const sets: string[] = [];
  const vals: unknown[] = [];
  const set = (col: string, v: unknown) => { vals.push(v); sets.push(`${col} = $${vals.length}`); };
  if (change.name !== undefined) set("name", change.name.trim().slice(0, 60) || "Tableau");
  if (change.icon !== undefined) set("icon", change.icon);
  if (change.view !== undefined) set("view", change.view);
  if (change.boardColumn !== undefined) set("board_column", change.boardColumn);
  if (change.syncedAt !== undefined) set("synced_at", change.syncedAt);
  if (change.keyColumn !== undefined) set("source_key", change.keyColumn);
  if (!sets.length) return;
  set("updated_at", nowIso());
  vals.push(id);
  await db.execute(`UPDATE data_tables SET ${sets.join(", ")} WHERE id = $${vals.length}`, vals);
}

/** Stop following the source: the table and all its rows stay, editable. */
export async function detachTable(id: string) {
  const db = await getDb();
  const now = nowIso();
  await db.execute(
    "UPDATE data_tables SET source_kind = NULL, source_ref = NULL, source_sheet = NULL, source_key = NULL, updated_at = $1 WHERE id = $2", [now, id]);
  await db.execute("UPDATE data_columns SET source_name = NULL, updated_at = $1 WHERE table_id = $2", [now, id]);
  await db.execute("UPDATE data_rows SET source_key = NULL, missing = 0, updated_at = $1 WHERE table_id = $2", [now, id]);
}

/** Soft delete (restoreTable brings it back with its rows). */
export async function deleteTable(id: string) {
  const db = await getDb();
  const now = nowIso();
  await db.execute("UPDATE data_tables SET deleted_at = $1, updated_at = $1 WHERE id = $2", [now, id]);
}

export async function restoreTable(id: string) {
  const db = await getDb();
  await db.execute("UPDATE data_tables SET deleted_at = NULL, updated_at = $1 WHERE id = $2", [nowIso(), id]);
}

// ------------------------------------------------------------ columns

interface ColumnRow { id: string; table_id: string; name: string; type: ColumnType; options: string; source_name: string | null; position: number }

const toColumn = (r: ColumnRow): Column => {
  const o = parseJson<{ choices?: Choice[]; followup?: boolean }>(r.options, {});
  return {
    id: r.id, tableId: r.table_id, name: r.name, type: r.type, choices: Array.isArray(o.choices) ? o.choices : [],
    followup: o.followup === true, sourceName: r.source_name, position: r.position,
  };
};

/** Columns of every table (or one), in order. */
export async function listColumns(tableId?: string): Promise<Column[]> {
  const db = await getDb();
  const rows = await db.select<ColumnRow[]>(
    `SELECT c.id, c.table_id, c.name, c.type, c.options, c.source_name, c.position FROM data_columns c
     JOIN data_tables t ON t.id = c.table_id AND t.deleted_at IS NULL
     WHERE c.deleted_at IS NULL ${tableId ? "AND c.table_id = $1" : ""} ORDER BY c.table_id, c.position`,
    tableId ? [tableId] : [],
  );
  return rows.map(toColumn);
}

const optionsOf = (c: Pick<Column, "choices" | "followup">) =>
  JSON.stringify({ ...(c.choices?.length ? { choices: c.choices } : {}), ...(c.followup ? { followup: true } : {}) });

async function insertColumn(tableId: string, c: NewColumn, position: number): Promise<string> {
  const db = await getDb();
  const id = newId();
  const now = nowIso();
  await db.execute(
    `INSERT INTO data_columns (id, table_id, name, type, options, source_name, position, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8)`,
    [id, tableId, c.name.trim().slice(0, 60) || "Colonne", c.type, optionsOf({ choices: c.choices ?? [], followup: !!c.followup }),
      c.sourceName ?? null, position, now],
  );
  return id;
}

export async function addColumn(tableId: string, c: NewColumn): Promise<string> {
  const db = await getDb();
  const [{ n }] = await db.select<{ n: number }[]>(
    "SELECT COALESCE(MAX(position), -1) + 1 AS n FROM data_columns WHERE table_id = $1 AND deleted_at IS NULL", [tableId]);
  return insertColumn(tableId, c, n);
}

export async function updateColumn(c: Column) {
  const db = await getDb();
  await db.execute("UPDATE data_columns SET name = $1, type = $2, options = $3, updated_at = $4 WHERE id = $5",
    [c.name.trim().slice(0, 60) || "Colonne", c.type, optionsOf(c), nowIso(), c.id]);
}

export async function moveColumns(ids: string[]) {
  const db = await getDb();
  const now = nowIso();
  for (const [i, id] of ids.entries()) await db.execute("UPDATE data_columns SET position = $1, updated_at = $2 WHERE id = $3", [i, now, id]);
}

/** Soft delete: the cells stay in the rows, restoreColumn brings it back. */
export async function deleteColumn(id: string) {
  const db = await getDb();
  const now = nowIso();
  await db.execute("UPDATE data_columns SET deleted_at = $1, updated_at = $1 WHERE id = $2", [now, id]);
}

export async function restoreColumn(id: string) {
  const db = await getDb();
  await db.execute("UPDATE data_columns SET deleted_at = NULL, updated_at = $1 WHERE id = $2", [nowIso(), id]);
}

// ------------------------------------------------------------ rows

interface RowRow { id: string; table_id: string; cells: string; source_key: string | null; missing: number; position: number; created_at: string; updated_at: string }

const toRow = (r: RowRow): Row => ({
  id: r.id, tableId: r.table_id, cells: parseJson<Record<string, string>>(r.cells, {}), sourceKey: r.source_key,
  missing: r.missing === 1, position: r.position, createdAt: r.created_at, updatedAt: r.updated_at,
});

/** Rows of a table (or of every table), in order. */
export async function listRows(tableId?: string): Promise<Row[]> {
  const db = await getDb();
  const rows = await db.select<RowRow[]>(
    `SELECT r.id, r.table_id, r.cells, r.source_key, r.missing, r.position, r.created_at, r.updated_at FROM data_rows r
     JOIN data_tables t ON t.id = r.table_id AND t.deleted_at IS NULL
     WHERE r.deleted_at IS NULL ${tableId ? "AND r.table_id = $1" : ""} ORDER BY r.position, r.created_at`,
    tableId ? [tableId] : [],
  );
  return rows.map(toRow);
}

export async function addRow(tableId: string, cells: Record<string, string> = {}): Promise<string> {
  const db = await getDb();
  const id = newId();
  const now = nowIso();
  await db.execute(
    `INSERT INTO data_rows (id, table_id, cells, position, created_at, updated_at)
     VALUES ($1, $2, $3, (SELECT COALESCE(MAX(position), 0) + 1 FROM data_rows WHERE table_id = $2), $4, $4)`,
    [id, tableId, JSON.stringify(cells), now],
  );
  return id;
}

/** Rows typed or imported at once (chunks of 100 per statement). Cells are normalized by column type. */
export async function addRows(tableId: string, list: { cells: Record<string, string>; key?: string | null }[]) {
  const db = await getDb();
  const now = nowIso();
  const [{ n }] = await db.select<{ n: number }[]>("SELECT COALESCE(MAX(position), 0) AS n FROM data_rows WHERE table_id = $1", [tableId]);
  for (let i = 0; i < list.length; i += 100) {
    const chunk = list.slice(i, i + 100);
    const vals: unknown[] = [];
    const parts = chunk.map((r, j) => {
      vals.push(newId(), tableId, JSON.stringify(r.cells), r.key ?? null, n + i + j + 1, now);
      const b = vals.length - 6;
      return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}, $${b + 6}, $${b + 6})`;
    });
    await db.execute(`INSERT INTO data_rows (id, table_id, cells, source_key, position, created_at, updated_at) VALUES ${parts.join(", ")}`, vals);
  }
}

/** One cell (only this one: other cells changed meanwhile stay). */
export async function setCell(rowId: string, column: Pick<Column, "id" | "type">, raw: string) {
  const db = await getDb();
  await db.execute("UPDATE data_rows SET cells = json_set(cells, '$.' || json_quote($1), $2), updated_at = $3 WHERE id = $4",
    [column.id, normalizeCell(column.type, raw), nowIso(), rowId]);
}

export async function deleteRow(id: string) {
  const db = await getDb();
  const now = nowIso();
  await db.execute("UPDATE data_rows SET deleted_at = $1, updated_at = $1 WHERE id = $2", [now, id]);
}

export async function restoreRow(id: string) {
  const db = await getDb();
  await db.execute("UPDATE data_rows SET deleted_at = NULL, updated_at = $1 WHERE id = $2", [nowIso(), id]);
}

/** Apply a refresh from the source (lib/tables syncPlan). Nothing is deleted: gone rows are marked. */
export async function applySync(tableId: string, plan: SyncPlan) {
  const db = await getDb();
  const now = nowIso();
  for (const u of plan.updates) {
    await db.execute("UPDATE data_rows SET cells = $1, missing = 0, updated_at = $2 WHERE id = $3", [JSON.stringify(u.cells), now, u.id]);
  }
  for (const id of plan.missing) await db.execute("UPDATE data_rows SET missing = 1, updated_at = $1 WHERE id = $2", [now, id]);
  if (plan.inserts.length) await addRows(tableId, plan.inserts.map((i) => ({ cells: i.cells, key: i.key })));
  await updateTable(tableId, { syncedAt: now });
}

/** Set the source keys of rows created before the key column was chosen. */
export async function setSourceKeys(list: { id: string; key: string }[]) {
  const db = await getDb();
  for (const r of list) await db.execute("UPDATE data_rows SET source_key = $1 WHERE id = $2", [r.key, r.id]);
}
