import { describe, expect, it } from "vitest";
import {
  binderPages, countdown, examPages, examsOfNote, sectionPageIndex, sortExams, spreadCount, spreadOf, UNFILED,
  type BinderNote, type BinderSection, type Exam,
} from "./binder";

const sec = (id: string, position: number): BinderSection => ({ id, projectId: "p", name: id.toUpperCase(), color: "#fff", position });
const note = (id: string, sectionId: string | null, position = 0): BinderNote => ({ id, title: id, sectionId, position });
const exam = (id: string, day: string, noteIds: string[] = [], time: string | null = null): Exam =>
  ({ id, projectId: "p", title: id, day, time, sectionId: null, details: null, grade: null, noteIds });

describe("binder", () => {
  const sections = [sec("maths", 2), sec("cge", 1)];
  const notes = [note("m2", "maths", 2), note("m1", "maths", 1), note("c1", "cge"), note("x", null), note("ghost", "deleted")];
  const pages = binderPages(sections, notes);

  it("dividers in order, each followed by its notes; unfiled at the end", () => {
    expect(pages.map((p) => (p.kind === "divider" ? `[${p.name}]` : p.note.id))).toEqual(
      ["[CGE]", "c1", "[MATHS]", "m1", "m2", "[Non classées]", "ghost", "x"],
    );
    expect(pages[5]).toMatchObject({ kind: "divider", sectionId: UNFILED });
    expect(binderPages([], [])).toEqual([]);
  });

  it("spreads and tabs", () => {
    expect(spreadOf(0)).toBe(0);
    expect(spreadOf(3)).toBe(1);
    expect(spreadCount(0)).toBe(1);
    expect(spreadCount(5)).toBe(3);
    expect(sectionPageIndex(pages, "maths")).toBe(2);
    expect(sectionPageIndex(pages, "nope")).toBe(-1);
  });

  it("exam pages follow the binder order", () => {
    expect(examPages(pages, { noteIds: ["m2", "c1"] })).toEqual([1, 4]);
  });

  it("countdown and exam order", () => {
    expect(countdown("2026-12-01", "2026-12-01")).toBe("aujourd'hui");
    expect(countdown("2026-12-02", "2026-12-01")).toBe("demain");
    expect(countdown("2026-12-13", "2026-12-01")).toBe("dans 12 j");
    expect(countdown("2026-11-28", "2026-12-01")).toBe("il y a 3 j");
    const all = [exam("late", "2026-12-20"), exam("old", "2026-11-02"), exam("soon-pm", "2026-12-05", [], "14:00"),
      exam("soon-am", "2026-12-05", [], "08:00"), exam("older", "2026-10-01")];
    const r = sortExams(all, "2026-12-01");
    expect(r.upcoming.map((e) => e.id)).toEqual(["soon-am", "soon-pm", "late"]);
    expect(r.past.map((e) => e.id)).toEqual(["old", "older"]);
    expect(examsOfNote([exam("a", "2026-12-05", ["n1"]), exam("b", "2026-12-06", ["n2"])], "n1").map((e) => e.id)).toEqual(["a"]);
  });
});
