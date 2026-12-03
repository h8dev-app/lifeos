import { describe, expect, it } from "vitest";
import { PdfDoc, pdfString, textWidth, wrap } from "./pdf";

const str = (b: Uint8Array) => Array.from(b, (c) => String.fromCharCode(c)).join("");

describe("pdf", () => {
  it("encodes French text and escapes", () => {
    expect(pdfString("Café (été) \\ 12 €")).toBe("(Caf\xe9 \\(\xe9t\xe9\\) \\\\ 12 \x80)");
    expect(pdfString("1\u202f200")).toBe("(1 200)");
    expect(pdfString("🙂")).toBe("(?)");
  });
  it("measures and wraps", () => {
    expect(textWidth("1 200,00 €", 10)).toBeCloseTo((556 * 4 + 278 + 556 * 2 + 278 + 278 + 556) / 100, 5);
    expect(textWidth("Ée", 10)).toBe(textWidth("Ee", 10));
    expect(wrap("un deux trois quatre", textWidth("un deux", 10) + 0.1, 10)).toEqual(["un deux", "trois", "quatre"]);
    expect(wrap("a\nb", 100, 10)).toEqual(["a", "b"]);
  });
  it("writes a valid file: header, objects at the xref offsets, trailer", () => {
    const doc = new PdfDoc("Facture F-2026-001");
    doc.text(50, 60, "FACTURE", { size: 20, bold: true });
    doc.text(545, 60, "1 200,00 €", { align: "right" });
    doc.line(50, 80, 545, 80);
    doc.rect(50, 90, 100, 20, [0.95, 0.95, 0.96]);
    doc.addPage();
    doc.text(50, 60, "Page 2");
    const s = str(doc.output());
    expect(s.startsWith("%PDF-1.4")).toBe(true);
    expect(s.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(s).toContain("/Count 2");
    const xref = Number(s.match(/startxref\n(\d+)/)![1]);
    expect(s.slice(xref, xref + 4)).toBe("xref");
    const entries = s.slice(xref).split("\n").slice(3).filter((l) => / n $/.test(l)).map((l) => Number(l.slice(0, 10)));
    entries.forEach((off, i) => expect(s.slice(off, off + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`));
    // Right-aligned text starts at the right edge minus its width.
    expect(s).toContain(`${Math.round((545 - textWidth("1 200,00 €", 10)) * 100) / 100} `);
  });
});
