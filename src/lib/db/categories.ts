import { parseFieldsSchema } from "../parsing/schema";
import type { NewCategory } from "../parsing/slash";
import type { Category } from "../types";
import { getDb, newId, nowIso } from "./client";

interface CategoryRow {
  id: string;
  slug: string;
  name: string;
  icon: string | null;
  color: string | null;
  fields_schema: string | null;
  is_system: number;
}

const toCategory = (r: CategoryRow): Category => ({
  id: r.id,
  slug: r.slug,
  name: r.name,
  icon: r.icon,
  color: r.color,
  schema: parseFieldsSchema(r.fields_schema),
  isSystem: r.is_system === 1,
});

/** Colors given to new categories, in turn. */
const PALETTE = ["#4ade80", "#60a5fa", "#fbbf24", "#f87171", "#a78bfa", "#2dd4bf", "#f472b6", "#fb923c"];

export async function listCategories(): Promise<Category[]> {
  const db = await getDb();
  const rows = await db.select<CategoryRow[]>(
    "SELECT * FROM categories WHERE deleted_at IS NULL ORDER BY is_system, name",
  );
  return rows.map(toCategory);
}

export async function createCategory(input: NewCategory): Promise<void> {
  const db = await getDb();
  const [{ n }] = await db.select<{ n: number }[]>("SELECT COUNT(*) AS n FROM categories");
  const now = nowIso();
  await db.execute(
    `INSERT INTO categories (id, slug, name, icon, color, fields_schema, is_system, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, 0, $7, $7)`,
    [newId(), input.slug, input.name, input.icon, PALETTE[n % PALETTE.length],
     JSON.stringify({ fields: input.fields }), now],
  );
}

/** Number of (not deleted) entries per habit category. */
export async function countEntriesByCategory(): Promise<Map<string, number>> {
  const db = await getDb();
  const rows = await db.select<{ category_id: string; n: number }[]>(
    "SELECT category_id, COUNT(*) AS n FROM entries WHERE deleted_at IS NULL GROUP BY category_id",
  );
  return new Map(rows.map((r) => [r.category_id, r.n]));
}

export interface DeletedCategory { id: string; slug: string; at: string }

/**
 * Remove a habit: the category and its entries are hidden (kept in the
 * database, restorable) and its /command is freed for a new habit.
 * Built-in categories (GitHub "code") cannot be removed.
 */
export async function deleteCategory(c: Category): Promise<DeletedCategory> {
  if (c.isSystem) throw new Error("Cette catégorie est intégrée à LifeOS.");
  const db = await getDb();
  const at = nowIso();
  await db.execute("UPDATE entries SET deleted_at = $1, updated_at = $1 WHERE category_id = $2 AND deleted_at IS NULL", [at, c.id]);
  await db.execute(
    "UPDATE categories SET deleted_at = $1, updated_at = $1, slug = $3 WHERE id = $2 AND is_system = 0",
    [at, c.id, `${c.slug}~supprimee-${Date.now()}`],
  );
  return { id: c.id, slug: c.slug, at };
}

/** Undo deleteCategory (if the /command was not taken again meanwhile). */
export async function restoreCategory(d: DeletedCategory): Promise<void> {
  const db = await getDb();
  const taken = await db.select<{ n: number }[]>("SELECT COUNT(*) AS n FROM categories WHERE slug = $1", [d.slug]);
  if (taken[0]?.n) throw new Error(`La commande /${d.slug} a été reprise entre-temps.`);
  await db.execute("UPDATE categories SET deleted_at = NULL, updated_at = $1, slug = $2 WHERE id = $3", [nowIso(), d.slug, d.id]);
  await db.execute("UPDATE entries SET deleted_at = NULL WHERE category_id = $1 AND deleted_at = $2", [d.id, d.at]);
}
