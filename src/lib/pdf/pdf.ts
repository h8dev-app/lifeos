/**
 * A small PDF writer: A4 pages with text (Helvetica, regular and bold,
 * French accents and € through WinAnsiEncoding), lines and filled boxes.
 * Enough for an invoice; no dependency. Coordinates in points from the
 * top-left corner. Pure, tested.
 */

export const A4 = { w: 595.28, h: 841.89 };

type RGB = [number, number, number];

// Glyph widths (1/1000 em) of the standard Helvetica fonts, ASCII 32–126.
const REGULAR = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
  278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667,
  611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833,
  556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
  333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667,
  611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889,
  611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];
const SPECIAL: Record<string, number> = { "€": 556, "«": 556, "»": 556, "’": 222, "‘": 222, "–": 556, "—": 1000, "…": 1000, "°": 400, "œ": 944, "Œ": 1000 };

// Characters of WinAnsiEncoding above 127 that are not Latin-1.
const WIN: Record<string, number> = {
  "€": 0x80, "‚": 0x82, "„": 0x84, "…": 0x85, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97, "œ": 0x9c, "Œ": 0x8c, "Ÿ": 0x9f,
};

/** One character → its WinAnsi code (unknown: "?"). Narrow / non-breaking spaces become spaces. */
function code(ch: string): number {
  if (ch === "\u202f" || ch === "\u00a0") return 32;
  if (WIN[ch] !== undefined) return WIN[ch];
  const c = ch.charCodeAt(0);
  return c >= 32 && c <= 255 && !(c >= 127 && c < 160) ? c : 63;
}

/** Text as a PDF literal string (WinAnsi bytes, \\ ( ) escaped). */
export function pdfString(s: string): string {
  let out = "(";
  for (const ch of s) {
    const c = code(ch);
    out += c === 40 || c === 41 || c === 92 ? `\\${String.fromCharCode(c)}` : String.fromCharCode(c);
  }
  return `${out})`;
}

/** Width of a text in points. */
export function textWidth(s: string, size: number, bold = false): number {
  const table = bold ? BOLD : REGULAR;
  let w = 0;
  for (const ch of s) {
    if (SPECIAL[ch] !== undefined) { w += SPECIAL[ch]; continue; }
    const base = ch.normalize("NFD")[0];
    const c = code(base);
    w += c >= 32 && c <= 126 ? table[c - 32] : bold ? 611 : 556;
  }
  return (w * size) / 1000;
}

/** Lines of at most `width` points (words kept whole; existing line breaks kept). */
export function wrap(s: string, width: number, size: number, bold = false): string[] {
  const out: string[] = [];
  for (const para of s.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && textWidth(next, size, bold) > width) { out.push(line); line = word; } else line = next;
    }
    out.push(line);
  }
  return out;
}

const n = (v: number) => (Math.round(v * 100) / 100).toString();
const rgb = (c: RGB) => c.map((x) => n(x)).join(" ");

export class PdfDoc {
  private pages: string[][] = [];
  private title: string;

  constructor(title = "") {
    this.title = title;
    this.addPage();
  }

  addPage() {
    this.pages.push([]);
  }

  private get ops() {
    return this.pages[this.pages.length - 1];
  }

  text(x: number, y: number, s: string, o: { size?: number; bold?: boolean; color?: RGB; align?: "left" | "right" | "center" } = {}) {
    const size = o.size ?? 10;
    const w = textWidth(s, size, o.bold);
    const left = o.align === "right" ? x - w : o.align === "center" ? x - w / 2 : x;
    this.ops.push(`BT /${o.bold ? "F2" : "F1"} ${n(size)} Tf ${rgb(o.color ?? [0.1, 0.1, 0.12])} rg ${n(left)} ${n(A4.h - y)} Td ${pdfString(s)} Tj ET`);
  }

  line(x1: number, y1: number, x2: number, y2: number, o: { width?: number; color?: RGB } = {}) {
    this.ops.push(`${n(o.width ?? 0.6)} w ${rgb(o.color ?? [0.8, 0.8, 0.82])} RG ${n(x1)} ${n(A4.h - y1)} m ${n(x2)} ${n(A4.h - y2)} l S`);
  }

  rect(x: number, y: number, w: number, h: number, fill: RGB) {
    this.ops.push(`${rgb(fill)} rg ${n(x)} ${n(A4.h - y - h)} ${n(w)} ${n(h)} re f`);
  }

  get pageCount() {
    return this.pages.length;
  }

  /** The PDF file. */
  output(): Uint8Array {
    const objects: string[] = [];
    const pageIds: number[] = [];
    // 1 catalog, 2 pages, 3 Helvetica, 4 Helvetica-Bold, 5 info, then page + content pairs.
    objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
    objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
    objects[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
    objects[5] = `<< /Producer (LifeOS) /Title ${pdfString(this.title)} >>`;
    let id = 6;
    for (const ops of this.pages) {
      const content = ops.join("\n");
      const pageId = id++;
      const contentId = id++;
      pageIds.push(pageId);
      objects[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.w} ${A4.h}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`;
      objects[contentId] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
    }
    objects[2] = `<< /Type /Pages /Kids [${pageIds.map((p) => `${p} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;
    let out = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
    const offsets: number[] = [];
    for (let i = 1; i < objects.length; i++) {
      offsets[i] = out.length;
      out += `${i} 0 obj\n${objects[i]}\nendobj\n`;
    }
    const xref = out.length;
    out += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
    for (let i = 1; i < objects.length; i++) out += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
    out += `trailer\n<< /Size ${objects.length} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    const bytes = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
    return bytes;
  }
}
