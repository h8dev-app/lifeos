import { describe, expect, it } from "vitest";
import { cashedBetween, contribution, daysLate, deadlines, isLate, nextNumber, proReminders, summarize, type ProDoc } from "./pro";

const doc = (more: Partial<ProDoc>): ProDoc => ({
  id: "d", kind: "invoice", number: "F-2026-001", title: "Site", client: "Dupont", rowId: null, projectId: null, amountCents: 100000,
  issuedOn: "2026-11-01", dueOn: "2026-12-01", status: "sent", paidOn: null, txnId: null, quoteId: null, note: "", lines: [], clientAddress: "", ...more,
});

describe("pro", () => {
  it("numbers documents per year", () => {
    expect(nextNumber("invoice", 2026, ["F-2026-001", "F-2026-007", "D-2026-012", "F-2025-030"])).toBe("F-2026-008");
    expect(nextNumber("quote", 2027, ["D-2026-012"])).toBe("D-2027-001");
  });
  it("sees late invoices", () => {
    expect(isLate(doc({}), "2026-12-03")).toBe(true);
    expect(isLate(doc({ status: "paid" }), "2026-12-03")).toBe(false);
    expect(isLate(doc({ kind: "quote" }), "2026-12-03")).toBe(false);
    expect(daysLate("2026-12-01", "2026-12-03")).toBe(2);
  });
  it("sums the year", () => {
    const docs = [
      doc({ status: "paid", paidOn: "2026-03-01", amountCents: 50000 }),
      doc({ status: "paid", paidOn: "2025-12-30", amountCents: 70000 }),
      doc({ amountCents: 30000 }),
      doc({ kind: "quote", amountCents: 120000 }),
      doc({ kind: "quote", status: "refused", amountCents: 9 }),
    ];
    expect(summarize(docs, "2026-12-03")).toEqual({ turnover: 50000, toCash: 30000, lateCount: 1, pendingQuotes: 120000 });
    expect(cashedBetween(docs, "2026-01-01", "2026-03-31")).toBe(50000);
    expect(contribution(50000, 21.2)).toBe(10600);
  });
  it("lists the deadlines", () => {
    expect(deadlines("2026-12-03", "trimestriel", true)).toEqual([
      { kind: "cfe", label: "CFE 2026", due: "2026-12-15" },
      { kind: "urssaf", label: "Déclaration URSSAF du 4e trimestre 2026", due: "2027-01-31", from: "2026-10-01", to: "2026-12-31" },
      { kind: "urssaf", label: "Déclaration URSSAF du 1er trimestre 2027", due: "2027-04-30", from: "2027-01-01", to: "2027-03-31" },
      { kind: "urssaf", label: "Déclaration URSSAF du 2e trimestre 2027", due: "2027-07-31", from: "2027-04-01", to: "2027-06-30" },
    ]);
    const m = deadlines("2026-12-03", "mensuel", false, 2);
    expect(m.map((d) => [d.label, d.due])).toEqual([["Déclaration URSSAF de novembre", "2026-12-31"], ["Déclaration URSSAF de décembre", "2027-01-31"]]);
    expect(deadlines("2026-12-20", "off", true)).toEqual([{ kind: "cfe", label: "CFE 2027", due: "2027-12-15" }]);
  });
});

describe("proReminders", () => {
  it("reminds late invoices and close deadlines", () => {
    const docs = [doc({}), doc({ status: "paid", paidOn: "2026-11-10", amountCents: 200000 })];
    const r = proReminders(docs, "2026-12-12", "trimestriel", true, 20);
    expect(r).toEqual([
      { key: "late-2026-12-12", title: "Facture F-2026-001 impayée", body: "Dupont · 1 000 € à relancer" },
      { key: "deadline-cfe-2026-12-15", title: "CFE 2026", body: "Dans 3 jours" },
    ]);
    expect(proReminders([], "2027-01-30", "trimestriel", false, 20)).toEqual([
      { key: "deadline-urssaf-2027-01-31", title: "Déclaration URSSAF du 4e trimestre 2026", body: "Demain · environ 0 €" },
    ]);
  });
});
