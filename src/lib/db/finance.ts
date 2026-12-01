/** Finance (SQLite): categories, operations, monthly items. Logic: lib/finance/finance.ts. */
import { FIN_COLORS, type FinCategory, type Recurring, type Txn, type TxnKind } from "../finance/finance";
import { getDb, newId, nowIso } from "./client";

// ------------------------------------------------------------ categories

export async function listFinCategories(): Promise<FinCategory[]> {
  const db = await getDb();
  const rows = await db.select<{ id: string; name: string; color: string; kind: "expense" | "income"; budget_cents: number | null }[]>(
    "SELECT id, name, color, kind, budget_cents FROM fin_categories WHERE deleted_at IS NULL ORDER BY kind, position, name",
  );
  return rows.map((r) => ({ id: r.id, name: r.name, color: r.color, kind: r.kind, budgetCents: r.budget_cents }));
}

export async function addFinCategory(name: string, kind: "expense" | "income"): Promise<string> {
  const db = await getDb();
  const id = newId();
  const now = nowIso();
  const [{ n }] = await db.select<{ n: number }[]>("SELECT COUNT(*) AS n FROM fin_categories WHERE deleted_at IS NULL AND kind = $1", [kind]);
  await db.execute(
    `INSERT INTO fin_categories (id, name, color, kind, position, created_at, updated_at)
     VALUES ($1, $2, $3, $4, (SELECT COALESCE(MAX(position), 0) + 1 FROM fin_categories), $5, $5)`,
    [id, name.trim().slice(0, 40), FIN_COLORS[n % FIN_COLORS.length], kind, now],
  );
  return id;
}

/** Find a category of this kind by name (case-insensitive) or create it. */
export async function ensureFinCategory(name: string, kind: "expense" | "income"): Promise<string> {
  const db = await getDb();
  const found = await db.select<{ id: string }[]>(
    "SELECT id FROM fin_categories WHERE deleted_at IS NULL AND kind = $2 AND name = $1 COLLATE NOCASE", [name.trim(), kind],
  );
  return found[0]?.id ?? addFinCategory(name, kind);
}

export async function updateFinCategory(c: FinCategory): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE fin_categories SET name = $1, color = $2, budget_cents = $3, updated_at = $4 WHERE id = $5",
    [c.name.trim().slice(0, 40), c.color, c.budgetCents, nowIso(), c.id]);
}

/** Soft delete; its operations and monthly items become "Sans catégorie". */
export async function deleteFinCategory(id: string): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.execute("UPDATE fin_categories SET deleted_at = $1, updated_at = $1 WHERE id = $2", [now, id]);
  await db.execute("UPDATE fin_transactions SET category_id = NULL, updated_at = $1 WHERE category_id = $2", [now, id]);
  await db.execute("UPDATE fin_recurring SET category_id = NULL, updated_at = $1 WHERE category_id = $2", [now, id]);
}

// ------------------------------------------------------------ operations

interface TxnRow { id: string; kind: TxnKind; amount_cents: number; day: string; label: string; category_id: string | null; note: string | null }
const toTxn = (r: TxnRow): Txn => ({ id: r.id, kind: r.kind, amountCents: r.amount_cents, day: r.day, label: r.label, categoryId: r.category_id, note: r.note });

/** All operations (personal volumes: a few thousand rows at most), newest first. */
export async function listTxns(): Promise<Txn[]> {
  const db = await getDb();
  const rows = await db.select<TxnRow[]>(
    `SELECT id, kind, amount_cents, day, label, category_id, note FROM fin_transactions
     WHERE deleted_at IS NULL ORDER BY day DESC, created_at DESC`,
  );
  return rows.map(toTxn);
}

export type TxnInput = Omit<Txn, "id" | "recurringId" | "upcoming">;

export async function addTxn(t: TxnInput): Promise<string> {
  const db = await getDb();
  const id = newId();
  const now = nowIso();
  await db.execute(
    `INSERT INTO fin_transactions (id, kind, amount_cents, day, label, category_id, note, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8)`,
    [id, t.kind, t.amountCents, t.day, t.label.trim().slice(0, 120), t.categoryId, t.note, now],
  );
  return id;
}

export async function updateTxn(id: string, t: TxnInput): Promise<void> {
  const db = await getDb();
  await db.execute(
    `UPDATE fin_transactions SET kind = $1, amount_cents = $2, day = $3, label = $4, category_id = $5, note = $6, updated_at = $7
     WHERE id = $8`,
    [t.kind, t.amountCents, t.day, t.label.trim().slice(0, 120), t.categoryId, t.note, nowIso(), id],
  );
}

async function updateMany(ids: string[], set: string, values: unknown[]): Promise<void> {
  if (!ids.length) return;
  const db = await getDb();
  const first = values.length + 2;
  await db.execute(
    `UPDATE fin_transactions SET ${set}, updated_at = $1 WHERE id IN (${ids.map((_, i) => `$${first + i}`).join(", ")})`,
    [nowIso(), ...values, ...ids],
  );
}

export const setTxnsCategory = (ids: string[], categoryId: string | null) => updateMany(ids, "category_id = $2", [categoryId]);
export const deleteTxns = (ids: string[]) => updateMany(ids, "deleted_at = $1", []);

// ------------------------------------------------------------ monthly items

interface RecRow {
  id: string; kind: "income" | "expense"; label: string; amount_cents: number; category_id: string | null;
  day_of_month: number; start_month: string; end_month: string | null;
}

export async function listRecurring(): Promise<Recurring[]> {
  const db = await getDb();
  const rows = await db.select<RecRow[]>(
    `SELECT id, kind, label, amount_cents, category_id, day_of_month, start_month, end_month
     FROM fin_recurring WHERE deleted_at IS NULL ORDER BY kind DESC, day_of_month, label`,
  );
  return rows.map((r) => ({
    id: r.id, kind: r.kind, label: r.label, amountCents: r.amount_cents, categoryId: r.category_id,
    dayOfMonth: r.day_of_month, startMonth: r.start_month, endMonth: r.end_month,
  }));
}

export type RecurringInput = Omit<Recurring, "id">;

export async function addRecurring(r: RecurringInput): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.execute(
    `INSERT INTO fin_recurring (id, kind, label, amount_cents, category_id, day_of_month, start_month, end_month, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)`,
    [newId(), r.kind, r.label.trim().slice(0, 120), r.amountCents, r.categoryId, r.dayOfMonth, r.startMonth, r.endMonth, now],
  );
}

export async function updateRecurring(id: string, r: RecurringInput): Promise<void> {
  const db = await getDb();
  await db.execute(
    `UPDATE fin_recurring SET kind = $1, label = $2, amount_cents = $3, category_id = $4, day_of_month = $5,
       start_month = $6, end_month = $7, updated_at = $8 WHERE id = $9`,
    [r.kind, r.label.trim().slice(0, 120), r.amountCents, r.categoryId, r.dayOfMonth, r.startMonth, r.endMonth, nowIso(), id],
  );
}

/** Soft delete. To stop it from a month on without changing the past, set its end month instead. */
export async function deleteRecurring(id: string): Promise<void> {
  const db = await getDb();
  const now = nowIso();
  await db.execute("UPDATE fin_recurring SET deleted_at = $1, updated_at = $1 WHERE id = $2", [now, id]);
}
