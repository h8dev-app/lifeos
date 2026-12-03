/**
 * A quote or an invoice as a PDF: the seller (name, EI, address, SIRET),
 * the client, the lines, the total, and the usual mentions for a
 * micro-entreprise (VAT exemption, payment terms, late penalties, quote
 * acceptance). The mentions are a base to check for one's own activity.
 * Pure, tested.
 */
import { formatEuros } from "../finance/finance";
import { A4, PdfDoc, wrap } from "../pdf/pdf";
import { docLines, lineTotal, linesTotal, type ProDoc } from "./pro";

export interface Seller {
  name: string;
  trade: string;
  address: string;
  siret: string;
  email: string;
  phone: string;
  iban: string;
  vatFree: boolean;
  mentions: string;
}

const longDate = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
};
const qtyText = (q: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(q).replace(/\u202f|\u00a0/g, " ");

/** The mentions printed at the bottom, in order. */
export function docMentions(d: Pick<ProDoc, "kind" | "dueOn">, s: Pick<Seller, "vatFree" | "mentions" | "iban">): string[] {
  const out: string[] = [];
  if (s.vatFree) out.push("TVA non applicable, art. 293 B du CGI.");
  if (d.kind === "invoice") {
    out.push(d.dueOn ? `Paiement à réception, au plus tard le ${longDate(d.dueOn)}.` : "Paiement à réception.");
    if (s.iban.trim()) out.push(`Règlement par virement : ${s.iban.trim()}.`);
    out.push("Pas d'escompte pour paiement anticipé.");
    out.push("En cas de retard de paiement : pénalités au taux de trois fois le taux d'intérêt légal, et indemnité forfaitaire de 40 € pour frais de recouvrement (clients professionnels).");
  } else if (d.dueOn) {
    out.push(`Devis valable jusqu'au ${longDate(d.dueOn)}.`);
  }
  if (s.mentions.trim()) out.push(s.mentions.trim());
  return out;
}

const MUTED: [number, number, number] = [0.42, 0.43, 0.47];
const SOFT: [number, number, number] = [0.95, 0.95, 0.96];
const L = 50;
const R = A4.w - 50;

export function docPdf(d: ProDoc, s: Seller): Uint8Array {
  const kindTitle = d.kind === "quote" ? "DEVIS" : "FACTURE";
  const pdf = new PdfDoc(`${kindTitle === "DEVIS" ? "Devis" : "Facture"} ${d.number}`);
  let y = 62;

  // Seller, top left.
  pdf.text(L, y, s.name.trim() || "Ton nom (EI)", { size: 14, bold: true });
  y += 16;
  const sellerLines = [s.trade, ...s.address.split("\n"), s.siret && `SIRET : ${s.siret}`, [s.email, s.phone].filter(Boolean).join(" · ")]
    .map((x) => (x ?? "").trim()).filter(Boolean);
  for (const line of sellerLines) { pdf.text(L, y, line, { size: 9, color: MUTED }); y += 12; }

  // Kind, number, dates, top right.
  pdf.text(R, 64, kindTitle, { size: 22, bold: true, align: "right" });
  pdf.text(R, 84, `N° ${d.number}`, { size: 10, bold: true, align: "right" });
  pdf.text(R, 98, `Date : ${longDate(d.issuedOn)}`, { size: 9, color: MUTED, align: "right" });
  if (d.dueOn) pdf.text(R, 110, `${d.kind === "quote" ? "Valable jusqu'au" : "Échéance"} : ${longDate(d.dueOn)}`, { size: 9, color: MUTED, align: "right" });

  // Client box, right.
  const clientLines = [d.client || "Client", ...d.clientAddress.split("\n").map((x) => x.trim()).filter(Boolean)];
  const boxTop = Math.max(y + 14, 140);
  const boxH = 26 + clientLines.length * 13;
  pdf.rect(320, boxTop, R - 320, boxH, SOFT);
  pdf.text(332, boxTop + 16, d.kind === "quote" ? "Pour" : "Facturé à", { size: 8, color: MUTED });
  clientLines.forEach((line, i) => pdf.text(332, boxTop + 30 + i * 13, line, { size: i ? 9 : 11, bold: i === 0 }));
  y = boxTop + boxH + 26;

  if (d.title.trim()) {
    pdf.text(L, y, `Objet : ${d.title.trim()}`, { size: 10, bold: true });
    y += 22;
  }

  // Lines.
  const header = () => {
    pdf.rect(L, y - 13, R - L, 20, SOFT);
    pdf.text(L + 8, y + 1, "Désignation", { size: 9, bold: true });
    pdf.text(360, y + 1, "Qté", { size: 9, bold: true, align: "right" });
    pdf.text(452, y + 1, "Prix unitaire", { size: 9, bold: true, align: "right" });
    pdf.text(R - 8, y + 1, "Total", { size: 9, bold: true, align: "right" });
    y += 24;
  };
  header();
  const lines = docLines(d);
  for (const l of lines) {
    const label = wrap(l.label || "—", 270, 10);
    if (y + label.length * 13 > A4.h - 170) { pdf.addPage(); y = 70; header(); }
    label.forEach((t, i) => pdf.text(L + 8, y + i * 13, t, { size: 10 }));
    pdf.text(360, y, qtyText(l.qty), { size: 10, align: "right" });
    pdf.text(452, y, formatEuros(l.unitCents), { size: 10, align: "right" });
    pdf.text(R - 8, y, formatEuros(lineTotal(l)), { size: 10, align: "right" });
    y += label.length * 13 + 6;
    pdf.line(L, y - 4, R, y - 4, { width: 0.4 });
    y += 6;
  }

  // Totals.
  const total = linesTotal(lines);
  y += 8;
  pdf.text(452, y, s.vatFree ? "Total HT" : "Total", { size: 10, color: MUTED, align: "right" });
  pdf.text(R - 8, y, formatEuros(total), { size: 10, align: "right" });
  y += 16;
  if (s.vatFree) {
    pdf.text(452, y, "TVA", { size: 10, color: MUTED, align: "right" });
    pdf.text(R - 8, y, "non applicable", { size: 9, color: MUTED, align: "right" });
    y += 18;
  }
  pdf.rect(300, y - 14, R - 300, 24, SOFT);
  pdf.text(452, y + 2, d.kind === "quote" ? "Total" : "Net à payer", { size: 11, bold: true, align: "right" });
  pdf.text(R - 8, y + 2, formatEuros(total), { size: 12, bold: true, align: "right" });
  y += 36;

  if (d.note.trim()) {
    for (const t of wrap(d.note.trim(), R - L, 9)) { pdf.text(L, y, t, { size: 9 }); y += 12; }
    y += 8;
  }

  // Quote: acceptance.
  if (d.kind === "quote") {
    if (y > A4.h - 200) { pdf.addPage(); y = 70; }
    pdf.text(L, y, "Bon pour accord", { size: 10, bold: true });
    pdf.text(L, y + 13, "Date, signature et mention « Bon pour accord » :", { size: 9, color: MUTED });
    pdf.line(L, y + 70, L + 220, y + 70, { width: 0.6 });
    y += 88;
  }

  // Mentions, bottom.
  const mention = docMentions(d, s).flatMap((m) => wrap(m, R - L, 8));
  let my = Math.max(y + 6, A4.h - 60 - mention.length * 11);
  if (my + mention.length * 11 > A4.h - 46) { pdf.addPage(); my = 70; }
  pdf.line(L, my - 10, R, my - 10, { width: 0.4 });
  for (const t of mention) { pdf.text(L, my, t, { size: 8, color: MUTED }); my += 11; }
  pdf.text(A4.w / 2, A4.h - 28, [s.name.trim(), s.siret && `SIRET ${s.siret}`].filter(Boolean).join(" · "), { size: 7, color: MUTED, align: "center" });
  return pdf.output();
}

/** File name: "Facture F-2026-001 Dupont.pdf". */
export const docFileName = (d: Pick<ProDoc, "kind" | "number" | "client">) =>
  `${d.kind === "quote" ? "Devis" : "Facture"} ${d.number}${d.client ? ` ${d.client}` : ""}`.replace(/[/\\:*?"<>|]/g, "").slice(0, 80);
