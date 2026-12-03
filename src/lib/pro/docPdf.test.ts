import { describe, expect, it } from "vitest";
import { docFileName, docMentions, docPdf, type Seller } from "./docPdf";
import type { ProDoc } from "./pro";

const seller: Seller = { name: "Henri Test EI", trade: "Studio", address: "1 rue de la Paix\n44000 Nantes", siret: "123 456 789 00012", email: "a@b.fr", phone: "", iban: "FR76 0000", vatFree: true, mentions: "" };
const doc: ProDoc = {
  id: "d", kind: "invoice", number: "F-2026-001", title: "Site vitrine", client: "Camping Plein Sud", rowId: null, projectId: null,
  amountCents: 120000, issuedOn: "2026-12-03", dueOn: "2027-01-02", status: "sent", paidOn: null, txnId: null, quoteId: null, note: "",
  lines: [{ label: "Création du site", qty: 1, unitCents: 100000 }, { label: "Hébergement (mois)", qty: 12, unitCents: 1500 }], clientAddress: "Route de la plage\n85160 Saint-Jean-de-Monts",
};
const text = (b: Uint8Array) => Array.from(b, (c) => String.fromCharCode(c)).join("");

describe("docPdf", () => {
  it("writes the mentions of a micro-entreprise", () => {
    const m = docMentions(doc, seller);
    expect(m[0]).toBe("TVA non applicable, art. 293 B du CGI.");
    expect(m[1]).toBe("Paiement à réception, au plus tard le 2 janvier 2027.");
    expect(m).toContain("Règlement par virement : FR76 0000.");
    expect(m.some((x) => x.includes("40 €"))).toBe(true);
    expect(docMentions({ kind: "quote", dueOn: "2027-01-02" }, { ...seller, vatFree: false })).toEqual(["Devis valable jusqu'au 2 janvier 2027."]);
  });
  it("lays out a full invoice", () => {
    const s = text(docPdf(doc, seller));
    expect(s.startsWith("%PDF")).toBe(true);
    for (const t of ["FACTURE", "N\xb0 F-2026-001", "Camping Plein Sud", "Saint-Jean-de-Monts", "Cr\xe9ation du site", "SIRET : 123 456 789 00012", "Net \xe0 payer", "1 180,00 \x80"]) {
      expect(s, t).toContain(t);
    }
    expect(docFileName(doc)).toBe("Facture F-2026-001 Camping Plein Sud");
  });
});
