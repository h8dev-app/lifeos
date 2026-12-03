/** Quotes and invoices (SQLite). Logic: lib/pro/pro.ts. */
import { addTxn, deleteTxns, ensureFinCategory } from "./finance";
import { nextNumber, type DocKind, type DocLine, type DocStatus, type ProDoc } from "../pro/pro";
import { getDb, newId, nowIso } from "./client";

interface DocRow {
  id: string; kind: DocKind; number: string; title: string; client: string; row_id: string | null; project_id: string | null;
  amount_cents: number; issued_on: string; due_on: string | null; status: DocStatus; paid_on: string | null; txn_id: string | null;
  quote_id: string | null; note: string; lines: string | null; client_address: string | null;
}

const parseLines = (s: string | null): DocLine[] => {
  try {
    const l = JSON.parse(s ?? "[]");
    return Array.isArray(l) ? l.filter((x) => x && typeof x.label === "string").map((x) => ({ label: x.label, qty: Number(x.qty) || 0, unitCents: Math.round(Number(x.unitCents) || 0) })) : [];
  } catch {
    return [];
  }
};

const toDoc = (r: DocRow): ProDoc => ({
  id: r.id, kind: r.kind, number: r.number, title: r.title, client: r.client, rowId: r.row_id, projectId: r.project_id,
  amountCents: r.amount_cents, issuedOn: r.issued_on, dueOn: r.due_on, status: r.status, paidOn: r.paid_on, txnId: r.txn_id,
  quoteId: r.quote_id, note: r.note, lines: parseLines(r.lines), clientAddress: r.client_address ?? "",
});

export async function listDocs(): Promise<ProDoc[]> {
  const db = await getDb();
  const rows = await db.select<DocRow[]>(
    `SELECT id, kind, number, title, client, row_id, project_id, amount_cents, issued_on, due_on, status, paid_on, txn_id, quote_id, note,
       lines, client_address
     FROM pro_docs WHERE deleted_at IS NULL ORDER BY issued_on DESC, number DESC`,
  );
  return rows.map(toDoc);
}

export type DocInput = Pick<ProDoc, "kind" | "title" | "client" | "rowId" | "projectId" | "amountCents" | "issuedOn" | "dueOn" | "note" | "lines" | "clientAddress"> & { quoteId?: string | null };

export async function addDoc(d: DocInput): Promise<string> {
  const db = await getDb();
  const numbers = await db.select<{ number: string }[]>("SELECT number FROM pro_docs WHERE kind = $1", [d.kind]);
  const id = newId();
  const now = nowIso();
  await db.execute(
    `INSERT INTO pro_docs (id, kind, number, title, client, row_id, project_id, amount_cents, issued_on, due_on, status, quote_id, note,
       lines, client_address, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'draft', $11, $12, $14, $15, $13, $13)`,
    [id, d.kind, nextNumber(d.kind, Number(d.issuedOn.slice(0, 4)), numbers.map((n) => n.number)), d.title.trim().slice(0, 120),
      d.client.trim().slice(0, 120), d.rowId, d.projectId, d.amountCents, d.issuedOn, d.dueOn, d.quoteId ?? null, d.note.trim(), now,
      d.lines.length ? JSON.stringify(d.lines) : null, d.clientAddress.trim() || null],
  );
  return id;
}

export async function updateDoc(id: string, d: DocInput) {
  const db = await getDb();
  await db.execute(
    `UPDATE pro_docs SET title = $1, client = $2, row_id = $3, project_id = $4, amount_cents = $5, issued_on = $6, due_on = $7, note = $8, updated_at = $9,
       lines = $11, client_address = $12
     WHERE id = $10`,
    [d.title.trim().slice(0, 120), d.client.trim().slice(0, 120), d.rowId, d.projectId, d.amountCents, d.issuedOn, d.dueOn, d.note.trim(), nowIso(), id,
      d.lines.length ? JSON.stringify(d.lines) : null, d.clientAddress.trim() || null],
  );
}

/**
 * New status. Paid: an income "Facture F-… · client" is added to Finance
 * (category Clients) on the payment day, so budgets and income goals count
 * it; leaving "paid" removes that income.
 */
export async function setDocStatus(doc: ProDoc, status: DocStatus, paidOn: string | null = null): Promise<void> {
  const db = await getDb();
  let txnId = doc.txnId;
  if (status === "paid" && !txnId && doc.kind === "invoice") {
    const cat = await ensureFinCategory("Clients", "income");
    txnId = await addTxn({
      kind: "income", amountCents: doc.amountCents, day: paidOn ?? doc.issuedOn,
      label: `Facture ${doc.number}${doc.client ? ` · ${doc.client}` : ""}`, categoryId: cat, note: doc.title || null,
    });
  } else if (status !== "paid" && txnId) {
    await deleteTxns([txnId]);
    txnId = null;
  }
  await db.execute("UPDATE pro_docs SET status = $1, paid_on = $2, txn_id = $3, updated_at = $4 WHERE id = $5",
    [status, status === "paid" ? paidOn : null, txnId, nowIso(), doc.id]);
}

/** Soft delete; its income in Finance goes too (restoreDoc brings both back). */
export async function deleteDoc(doc: ProDoc) {
  const db = await getDb();
  const now = nowIso();
  await db.execute("UPDATE pro_docs SET deleted_at = $1, updated_at = $1 WHERE id = $2", [now, doc.id]);
  if (doc.txnId) await db.execute("UPDATE fin_transactions SET deleted_at = $1, updated_at = $1 WHERE id = $2", [now, doc.txnId]);
}

export async function restoreDoc(doc: ProDoc) {
  const db = await getDb();
  const now = nowIso();
  await db.execute("UPDATE pro_docs SET deleted_at = NULL, updated_at = $1 WHERE id = $2", [now, doc.id]);
  if (doc.txnId) await db.execute("UPDATE fin_transactions SET deleted_at = NULL, updated_at = $1 WHERE id = $2", [now, doc.txnId]);
}
