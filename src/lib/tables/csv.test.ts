import { describe, expect, it } from "vitest";
import { detectDelimiter, parseCsv, toCsv } from "./csv";

describe("parseCsv", () => {
  it("reads quotes, doubled quotes, line breaks, BOM and CRLF", () => {
    const text = '\uFEFFNom,Notes\r\n"Dupont, SARL","Il a dit ""oui""\nhier"\r\n\r\nMartin,\r\n';
    expect(parseCsv(text)).toEqual([["Nom", "Notes"], ["Dupont, SARL", 'Il a dit "oui"\nhier'], ["Martin", ""]]);
  });
  it("finds the separator of French Excel", () => {
    expect(detectDelimiter("Nom;Montant;Ville\nA;1,5;B")).toBe(";");
    expect(detectDelimiter('"a;b",c\n')).toBe(",");
    expect(detectDelimiter("a\tb\tc")).toBe("\t");
    expect(parseCsv("Nom;Montant\nDupont;1 234,50 €")).toEqual([["Nom", "Montant"], ["Dupont", "1 234,50 €"]]);
  });
  it("round-trips with toCsv", () => {
    const rows = [["Nom", "Notes"], ["Dupont; fils", 'dit "oui"\nok'], ["", " espace"]];
    const text = toCsv(rows);
    expect(text.startsWith("\uFEFF")).toBe(true);
    expect(parseCsv(text)).toEqual(rows);
  });
});
