/**
 * Pro finance of a micro-entreprise: quotes and invoices (linked to a
 * client form), the turnover cashed this year against the ceiling, and
 * the declaration deadlines (URSSAF, CFE) with an estimate from the rate
 * the user sets. Amounts in cents. Pure, tested.
 */
import { addDays } from "../dates";
import { formatEuros } from "../finance/finance";

export type DocKind = "quote" | "invoice";
export type DocStatus = "draft" | "sent" | "accepted" | "refused" | "paid" | "cancelled";

export interface ProDoc {
  id: string;
  kind: DocKind;
  /** D-2026-001, F-2026-001. */
  number: string;
  title: string;
  client: string;
  /** Client form (table row), if any. */
  rowId: string | null;
  projectId: string | null;
  amountCents: number;
  issuedOn: string;
  /** Invoice: payment due; quote: valid until. */
  dueOn: string | null;
  status: DocStatus;
  paidOn: string | null;
  /** Income created in Finance when paid. */
  txnId: string | null;
  /** Invoice made from this quote. */
  quoteId: string | null;
  note: string;
  /** Detailed lines (empty: one line, the subject at the amount). */
  lines: DocLine[];
  clientAddress: string;
}

export interface DocLine {
  label: string;
  qty: number;
  unitCents: number;
}

/** The lines shown on the PDF: the detailed ones, else one line for the whole amount. */
export const docLines = (d: Pick<ProDoc, "lines" | "title" | "amountCents">): DocLine[] =>
  d.lines.length ? d.lines : [{ label: d.title || "Prestation", qty: 1, unitCents: d.amountCents }];

export const lineTotal = (l: DocLine) => Math.round(l.qty * l.unitCents);
export const linesTotal = (lines: DocLine[]) => lines.reduce((s, l) => s + lineTotal(l), 0);

export const STATUS: Record<DocStatus, { label: string; tone: "" | "ok" | "warn" | "danger" | "muted" }> = {
  draft: { label: "Brouillon", tone: "muted" },
  sent: { label: "Envoyé", tone: "" },
  accepted: { label: "Accepté", tone: "ok" },
  refused: { label: "Refusé", tone: "danger" },
  paid: { label: "Payée", tone: "ok" },
  cancelled: { label: "Annulé", tone: "muted" },
};

/** Statuses a document can take, in order. */
export const STATUSES: Record<DocKind, DocStatus[]> = {
  quote: ["draft", "sent", "accepted", "refused"],
  invoice: ["draft", "sent", "paid", "cancelled"],
};

/** Next number of the year: D-2026-004 after D-2026-003. */
export function nextNumber(kind: DocKind, year: number, existing: string[]): string {
  const prefix = `${kind === "quote" ? "D" : "F"}-${year}-`;
  const max = existing.filter((n) => n.startsWith(prefix)).map((n) => Number(n.slice(prefix.length)) || 0).reduce((a, b) => Math.max(a, b), 0);
  return `${prefix}${String(max + 1).padStart(3, "0")}`;
}

/** An invoice sent and not paid after its due date. */
export const isLate = (d: Pick<ProDoc, "kind" | "status" | "dueOn">, today: string) =>
  d.kind === "invoice" && d.status === "sent" && !!d.dueOn && d.dueOn < today;

/** Days late (positive) or left (negative) for an unpaid invoice. */
export const daysLate = (dueOn: string, today: string) =>
  Math.round((Date.parse(`${today}T12:00:00`) - Date.parse(`${dueOn}T12:00:00`)) / 86_400_000);

export interface ProSummary {
  /** Cashed this year (paid invoices). */
  turnover: number;
  /** Invoices sent, not paid yet. */
  toCash: number;
  lateCount: number;
  /** Quotes sent, waiting for an answer. */
  pendingQuotes: number;
}

export function summarize(docs: ProDoc[], today: string): ProSummary {
  const year = today.slice(0, 4);
  const inv = docs.filter((d) => d.kind === "invoice");
  return {
    turnover: inv.filter((d) => d.status === "paid" && (d.paidOn ?? d.issuedOn).startsWith(year)).reduce((s, d) => s + d.amountCents, 0),
    toCash: inv.filter((d) => d.status === "sent").reduce((s, d) => s + d.amountCents, 0),
    lateCount: inv.filter((d) => isLate(d, today)).length,
    pendingQuotes: docs.filter((d) => d.kind === "quote" && d.status === "sent").reduce((s, d) => s + d.amountCents, 0),
  };
}

/** Cashed (paid invoices) between two days, included. */
export const cashedBetween = (docs: ProDoc[], from: string, to: string) =>
  docs.filter((d) => d.kind === "invoice" && d.status === "paid" && (d.paidOn ?? "") >= from && (d.paidOn ?? "") <= to)
    .reduce((s, d) => s + d.amountCents, 0);

export type DeclareMode = "mensuel" | "trimestriel" | "off";

export interface Deadline {
  kind: "urssaf" | "cfe";
  label: string;
  /** Last day to declare / pay. */
  due: string;
  /** Period declared (URSSAF). */
  from?: string;
  to?: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
const lastDay = (y: number, m: number) => new Date(y, m, 0).getDate();
const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/**
 * Declaration deadlines from today on (the period being declared or the
 * next ones): monthly (end of the following month) or quarterly (30 April,
 * 31 July, 31 October, 31 January), and the CFE (15 December).
 */
export function deadlines(today: string, mode: DeclareMode, cfe: boolean, count = 3): Deadline[] {
  const [y, m] = today.split("-").map(Number);
  const out: Deadline[] = [];
  if (mode === "mensuel") {
    // The month just ended is due at the end of this month.
    for (let i = -1; out.length < count && i < 24; i++) {
      const d = new Date(y, m - 1 + i, 1);
      const py = d.getFullYear();
      const pm = d.getMonth() + 1;
      const dueY = pm === 12 ? py + 1 : py;
      const dueM = pm === 12 ? 1 : pm + 1;
      const due = `${dueY}-${pad(dueM)}-${pad(lastDay(dueY, dueM))}`;
      if (due >= today) out.push({ kind: "urssaf", label: `Déclaration URSSAF de ${MONTHS[pm - 1]}`, due, from: `${py}-${pad(pm)}-01`, to: `${py}-${pad(pm)}-${pad(lastDay(py, pm))}` });
    }
  } else if (mode === "trimestriel") {
    const DUE = [[4, 30], [7, 31], [10, 31], [1, 31]];
    for (let q = 0, yy = y - 1; out.length < count && q < 16; q++) {
      const qi = q % 4;
      if (q && qi === 0) yy++;
      const startM = qi * 3 + 1;
      const dueY = qi === 3 ? yy + 1 : yy;
      const due = `${dueY}-${pad(DUE[qi][0])}-${pad(DUE[qi][1])}`;
      if (due >= today) out.push({ kind: "urssaf", label: `Déclaration URSSAF du ${qi + 1}${qi ? "e" : "er"} trimestre ${yy}`, due, from: `${yy}-${pad(startM)}-01`, to: `${yy}-${pad(startM + 2)}-${pad(lastDay(yy, startM + 2))}` });
    }
  }
  if (cfe) {
    const due = `${y}-12-15` >= today ? `${y}-12-15` : `${y + 1}-12-15`;
    out.push({ kind: "cfe", label: `CFE ${due.slice(0, 4)}`, due });
  }
  return out.sort((a, b) => a.due.localeCompare(b.due)).slice(0, count + (cfe ? 1 : 0));
}

/** Contribution estimate: turnover × rate %. */
export const contribution = (cents: number, ratePct: number) => Math.round((cents * ratePct) / 100);

/** Default due date: 30 days after issue. */
export const defaultDue = (issuedOn: string) => addDays(issuedOn, 30);

export interface ProReminder {
  /** Once per key (a deadline is reminded once). */
  key: string;
  title: string;
  body: string;
}

/** Morning reminders: late invoices, deadlines within 3 days. */
export function proReminders(docs: ProDoc[], today: string, mode: DeclareMode, cfe: boolean, ratePct: number): ProReminder[] {
  const out: ProReminder[] = [];
  const late = docs.filter((d) => isLate(d, today));
  if (late.length) {
    const total = late.reduce((s, d) => s + d.amountCents, 0);
    out.push({
      key: `late-${today}`,
      title: late.length === 1 ? `Facture ${late[0].number} impayée` : `${late.length} factures impayées`,
      body: `${late.slice(0, 3).map((d) => d.client || d.number).join(", ")}${late.length > 3 ? "…" : ""} · ${formatEuros(total, true)} à relancer`,
    });
  }
  for (const d of deadlines(today, mode, cfe, 2)) {
    const days = Math.round((Date.parse(`${d.due}T12:00:00`) - Date.parse(`${today}T12:00:00`)) / 86_400_000);
    if (days < 0 || days > 3) continue;
    const est = d.from && ratePct ? contribution(cashedBetween(docs, d.from, d.to!), ratePct) : null;
    out.push({
      key: `deadline-${d.kind}-${d.due}`,
      title: d.label,
      body: `${days === 0 ? "Aujourd'hui" : days === 1 ? "Demain" : `Dans ${days} jours`}${est !== null ? ` · environ ${formatEuros(est, true)}` : ""}`,
    });
  }
  return out;
}
