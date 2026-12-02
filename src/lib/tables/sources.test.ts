import { describe, expect, it } from "vitest";
import { boardColumnName, bookGrids, incomingCells, matchHeaders, trackingColumns } from "./sources";
import type { Column } from "./tables";

const col = (id: string, type: Column["type"], sourceName: string | null): Column => ({
  id, tableId: "t", name: sourceName ?? id, type, choices: [], followup: false, sourceName, position: 0,
});

describe("sources", () => {
  it("reads CSV and workbook books", () => {
    expect(bookGrids({ kind: "csv", text: "Nom;Ville\nDupont;Nantes\n" })).toEqual([
      { name: "", grid: { headers: ["Nom", "Ville"], rows: [["Dupont", "Nantes"]] } },
    ]);
    const g = bookGrids({ kind: "sheets", sheets: [{ name: "Vide", rows: [] }, { name: "Clients", rows: [["Nom"], ["A"]] }] });
    expect(g.map((s) => s.name)).toEqual(["Clients"]);
  });
  it("matches headers to source columns and normalizes cells", () => {
    const cols = [col("n", "text", "Nom"), col("m", "money", "Montant"), col("s", "choice", null)];
    const matched = matchHeaders(["nom ", "Montant", "Nouvelle"], cols);
    expect(matched.map((c) => c?.id ?? null)).toEqual(["n", "m", null]);
    expect(incomingCells({ headers: [], rows: [["Dupont", "1 200,50 €", "x"]] }, matched)).toEqual([{ n: "Dupont", m: "1200.5" }]);
  });
  it("adds only the follow-up columns missing", () => {
    expect(trackingColumns([{ name: "Nom", type: "text" }]).map((c) => c.name)).toEqual(["Étape", "Montant", "Prochaine relance", "Notes"]);
    expect(trackingColumns([
      { name: "Statut", type: "choice" }, { name: "CA", type: "money" }, { name: "Date de relance", type: "date" },
    ]).map((c) => c.name)).toEqual(["Notes"]);
    expect(boardColumnName([{ name: "Ville", type: "choice" }, { name: "Statut", type: "choice" }])).toBe("Statut");
    expect(boardColumnName([{ name: "Nom", type: "text" }])).toBeUndefined();
  });
});
