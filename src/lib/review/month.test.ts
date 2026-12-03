import { describe, expect, it } from "vitest";
import { isMonthArgs, monthFileName, monthFromArgs, monthName, monthRange, renderMonthNote, type MonthStats } from "./month";

const now = new Date(2026, 11, 3, 10);

describe("month review", () => {
  it("reads the month asked", () => {
    expect(monthFromArgs("", now)).toEqual({ year: 2026, month: 12 });
    expect(monthFromArgs("mois", now)).toEqual({ year: 2026, month: 12 });
    expect(monthFromArgs("mois -1", now)).toEqual({ year: 2026, month: 11 });
    expect(monthFromArgs("mois dernier", now)).toEqual({ year: 2026, month: 11 });
    expect(monthFromArgs("Novembre", now)).toEqual({ year: 2026, month: 11 });
    expect(monthFromArgs("février", new Date(2027, 0, 5))).toEqual({ year: 2026, month: 2 });
    expect(monthFromArgs("3/2026", now)).toEqual({ year: 2026, month: 3 });
    expect(monthFromArgs("bof", now)).toBeNull();
    expect(isMonthArgs("mois -1")).toBe(true);
    expect(isMonthArgs("novembre")).toBe(true);
    expect(isMonthArgs("-1")).toBe(false);
    expect(monthRange({ year: 2026, month: 2 })).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(monthFileName({ year: 2026, month: 3 })).toBe("bilan-2026-03.md");
    expect(monthName({ year: 2026, month: 8 })).toBe("août 2026");
  });
  it("writes the note with the figures", () => {
    const s: MonthStats = {
      month: { year: 2026, month: 11 }, partial: false,
      money: { income: 180000, expense: 62000, balance: 118000 },
      pro: { cashed: 120000, invoiced: 150000, invoices: 2, quotesSent: 3, quotesAccepted: 1, acceptedAmount: 90000 },
      time: { minutes: 750, sessions: 14, top: [{ title: "Camping Plein Sud", minutes: 300, rate: 4000 }] },
      goals: [{ name: "10 clients signés", value: "3", target: "10", status: "En avance", pct: 30 }],
      habits: [{ name: "Sport", count: 9 }], tasks: { done: 31, titles: [] },
      journal: { days: 20, energy: 3.6, wins: ["premier devis accepté"], insights: ["Les jours avec Sport : énergie 4,2 contre 3,1"] },
      ideas: { added: 4, adopted: 1 },
    };
    const note = renderMonthNote(s, "## En bref\nBon mois.", "Ollama", now);
    expect(note.startsWith("# Bilan de novembre 2026\n")).toBe(true);
    for (const t of ["Revenus : **1 800 €**", "Encaissé (factures payées) : **1 200 €**", "**12 h 30** en 14 séances", "Camping Plein Sud : 5 h · 40 €/h",
      "10 clients signés : **3** / 10 (30 %, en avance)", "Sport : 9", "Tâches faites : **31**", "énergie moyenne **3,6** / 5", "« premier devis accepté »", "## En bref"]) {
      expect(note, t).toContain(t);
    }
    expect(renderMonthNote({ ...s, partial: true }, null, "", now)).toContain("Pas de texte IA");
  });
});
