import { describe, expect, it } from "vitest";
import { countdown, examsOfNote, sortExams, type Exam } from "./binder";

const exam = (id: string, day: string, noteIds: string[] = [], time: string | null = null): Exam =>
  ({ id, projectId: "p", title: id, day, time, sectionId: null, details: null, grade: null, noteIds });

describe("binder", () => {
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
