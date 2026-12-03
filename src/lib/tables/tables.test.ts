import { describe, expect, it } from "vitest";
import {
  boardGroups, cleanHeaders, editText, dueFollowups, exportGrid, filterRows, formatCell, gridFrom, gsheetCsvUrl, inferColumns, inferType,
  normalizeCell, parseDate, parseNumber, pickKeyColumn, rowAddress, sortRows, syncPlan, type Column, type DataTable, type Row,
} from "./tables";

const col = (id: string, type: Column["type"], more: Partial<Column> = {}): Column => ({
  id, tableId: "t", name: id, type, choices: [], followup: false, sourceName: null, position: 0, ...more,
});
const row = (id: string, cells: Record<string, string>, more: Partial<Row> = {}): Row => ({
  id, tableId: "t", cells, sourceKey: null, missing: false, position: 0, createdAt: "", updatedAt: "", ...more,
});

describe("values", () => {
  it("reads numbers written the French or English way", () => {
    expect(parseNumber("1 234,50 €")).toBe(1234.5);
    expect(parseNumber("1,234.50")).toBe(1234.5);
    expect(parseNumber("1.234,5")).toBe(1234.5);
    expect(parseNumber("-12")).toBe(-12);
    expect(parseNumber("12,5")).toBe(12.5);
    expect(parseNumber("1.000.000")).toBe(1000000);
    expect(parseNumber("abc")).toBeNull();
    expect(parseNumber("")).toBeNull();
  });
  it("reads dates", () => {
    expect(parseDate("12/03/2026")).toBe("2026-03-12");
    expect(parseDate("2026-3-1")).toBe("2026-03-01");
    expect(parseDate("01.02.26")).toBe("2026-02-01");
    expect(parseDate("2026-03-12T10:00:00Z")).toBe("2026-03-12");
    expect(parseDate("31/02/2026")).toBeNull();
    expect(parseDate("demain")).toBeNull();
  });
  it("stores values by type and keeps what does not read", () => {
    expect(normalizeCell("money", "1 234,50 €")).toBe("1234.5");
    expect(normalizeCell("money", "à voir")).toBe("à voir");
    expect(normalizeCell("date", "12/03/2026")).toBe("2026-03-12");
    const now = new Date(2026, 11, 2, 10);
    expect(normalizeCell("date", "demain", now)).toBe("2026-12-03");
    expect(normalizeCell("date", "+3", now)).toBe("2026-12-05");
    expect(normalizeCell("date", "15/01", now)).toBe("2027-01-15");
    expect(editText("date", "2026-03-12")).toBe("12/03/2026");
    expect(editText("money", "1200.5")).toBe("1200,5");
    expect(normalizeCell("check", "Oui")).toBe("1");
    expect(normalizeCell("check", "non")).toBe("");
    expect(normalizeCell("text", "  Dupont ")).toBe("Dupont");
  });
  it("formats cells", () => {
    expect(formatCell("money", "1234.5")).toBe("1\u00a0234,50\u00a0€");
    expect(formatCell("date", "2026-03-12", "2026-12-02")).toBe("12 mars");
    expect(formatCell("date", "2025-03-12", "2026-12-02")).toBe("12 mars 2025");
    expect(formatCell("check", "1")).toBe("Oui");
  });
});

describe("import", () => {
  it("guesses column types", () => {
    expect(inferType("Mail", ["a@b.fr", "c@d.com", ""])).toBe("email");
    expect(inferType("Site", ["https://a.fr", "www.b.fr"])).toBe("url");
    expect(inferType("Tél", ["06 12 34 56 78", "+33 6 12 34 56 78"])).toBe("phone");
    expect(inferType("Montant", ["1 200", "350,50"])).toBe("money");
    expect(inferType("Quantité", ["3", "12"])).toBe("number");
    expect(inferType("Date RDV", ["12/03/2026", "2026-04-01"])).toBe("date");
    expect(inferType("Statut", ["Contacté", "Signé"])).toBe("choice");
    expect(inferType("Ville", ["Nantes", "Nantes", "Rennes", "Nantes", "Rennes", "Brest"])).toBe("choice");
    expect(inferType("Nom", ["Dupont", "Martin", "Durand"])).toBe("text");
    expect(inferType("Payé", ["oui", "non", "oui"])).toBe("check");
  });
  it("cleans headers and grids", () => {
    expect(cleanHeaders(["Nom", "", "nom", " Ville  "])).toEqual(["Nom", "Colonne 2", "nom (2)", "Ville"]);
    const g = gridFrom([["", ""], ["Nom", "Ville", "", ""], ["Dupont", "Nantes", "", ""], ["", "", "", ""], ["Martin"]]);
    expect(g).toEqual({ headers: ["Nom", "Ville"], rows: [["Dupont", "Nantes"], ["Martin", ""]] });
  });
  it("finds choices and a key column", () => {
    const g = { headers: ["Ville", "E-mail", "Statut"], rows: [["Nantes", "a@x.fr", "Signé"], ["Nantes", "b@x.fr", "Contacté"]] };
    const cols = inferColumns(g);
    expect(cols.map((c) => c.type)).toEqual(["text", "email", "choice"]);
    expect(cols[2].choices.map((c) => c.value)).toEqual(["Signé", "Contacté"]);
    expect(pickKeyColumn(g, cols.map((c) => c.type))).toBe(1);
  });
});

describe("syncPlan", () => {
  const existing = [
    row("r1", { name: "Dupont", city: "Nantes", stage: "Signé" }, { sourceKey: "dupont" }),
    row("r2", { name: "Martin", city: "Brest" }, { sourceKey: "martin" }),
    row("r3", { name: "Old" }, { sourceKey: "old", missing: true }),
    row("r4", { name: "Typed here" }),
  ];
  it("updates changed rows, keeps local columns, adds new ones, marks gone ones", () => {
    const plan = syncPlan(existing, [
      { name: "Dupont", city: "Rennes" },
      { name: "Martin", city: "Brest" },
      { name: "Old", city: "" },
      { name: "Nouveau", city: "Lyon" },
      { name: "nouveau", city: "Paris" },
      { name: "", city: "x" },
    ], "name");
    expect(plan.updates).toEqual([
      { id: "r1", cells: { name: "Dupont", city: "Rennes", stage: "Signé" }, back: false },
      { id: "r3", cells: { name: "Old", city: "" }, back: true },
    ]);
    expect(plan.inserts.map((i) => i.key)).toEqual(["nouveau", "nouveau#2"]);
    expect(plan.missing).toEqual([]);
    expect(syncPlan(existing, [{ name: "Dupont", city: "Nantes" }], "name").missing).toEqual(["r2"]);
  });
});

describe("views", () => {
  const stage = col("s", "choice", { choices: [{ value: "Contacté", color: "#1" }, { value: "Signé", color: "#2", closed: true }] });
  const amount = col("m", "money");
  const name = col("n", "text");
  const rows = [row("a", { n: "Dupont", s: "Signé", m: "1200" }), row("b", { n: "Martin", s: "Contacté", m: "300" }), row("c", { n: "Élodie" })];
  it("searches without accents", () => {
    expect(filterRows(rows, [name, stage], "elodie").map((r) => r.id)).toEqual(["c"]);
    expect(filterRows(rows, [name, stage], "dup sign").map((r) => r.id)).toEqual(["a"]);
  });
  it("sorts by type, empty last", () => {
    expect(sortRows(rows, amount, "desc").map((r) => r.id)).toEqual(["a", "b", "c"]);
    expect(sortRows(rows, stage, "asc").map((r) => r.id)).toEqual(["b", "a", "c"]);
  });
  it("groups the board with totals", () => {
    const g = boardGroups(rows, stage, amount);
    expect(g.map((x) => [x.label, x.rows.length, x.total])).toEqual([["Sans s", 1, 0], ["Contacté", 1, 300], ["Signé", 1, 1200]]);
  });
  it("lists due follow-ups, not for closed rows", () => {
    const t: DataTable = { id: "t", name: "CRM", icon: "briefcase", position: 0, source: null, syncedAt: null, view: "grid", boardColumn: null };
    const f = col("f", "date", { followup: true });
    const list = [
      row("a", { n: "Dupont", s: "Signé", f: "2026-12-01" }),
      row("b", { n: "Martin", s: "Contacté", f: "2026-12-01" }),
      row("c", { n: "Durand", f: "2026-12-02" }),
      row("d", { n: "Later", f: "2026-12-09" }),
      row("e", { n: "Gone", f: "2026-11-01" }, { missing: true }),
    ];
    const due = dueFollowups([t], [name, stage, f], list, "2026-12-02");
    expect(due.map((d) => [d.title, d.overdue])).toEqual([["Martin", true], ["Durand", false]]);
  });
  it("exports what is shown", () => {
    expect(exportGrid([name, amount], [rows[0]])).toEqual([["n", "m"], ["Dupont", "1200"]]);
  });
});

describe("gsheetCsvUrl", () => {
  it("turns share and publish links into CSV exports", () => {
    expect(gsheetCsvUrl("https://docs.google.com/spreadsheets/d/1AbC-d_9/edit#gid=123")).toBe(
      "https://docs.google.com/spreadsheets/d/1AbC-d_9/export?format=csv&gid=123");
    expect(gsheetCsvUrl("https://docs.google.com/spreadsheets/d/1AbC/edit?usp=sharing")).toBe(
      "https://docs.google.com/spreadsheets/d/1AbC/export?format=csv");
    expect(gsheetCsvUrl("https://docs.google.com/spreadsheets/d/e/2PACX-1v/pubhtml?gid=0&single=true")).toBe(
      "https://docs.google.com/spreadsheets/d/e/2PACX-1v/pub?output=csv&gid=0");
    expect(gsheetCsvUrl("https://evil.com/spreadsheets/d/x")).toBeNull();
    expect(gsheetCsvUrl("http://docs.google.com/spreadsheets/d/x")).toBeNull();
    expect(gsheetCsvUrl("pas un lien")).toBeNull();
  });
});

describe("rowAddress", () => {
  it("builds an address from the columns", () => {
    const cols = [col("a", "text", { name: "Adresse" }), col("v", "text", { name: "Ville" }), col("n", "text", { name: "Nom" })];
    expect(rowAddress(row("r", { a: "2 bd des Américains", v: "Nantes", n: "X" }), cols)).toBe("2 bd des Américains\nNantes");
    expect(rowAddress(row("r", { n: "X" }), cols)).toBe("");
  });
});
