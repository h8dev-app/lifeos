import { describe, expect, it } from "vitest";
import { iceScore, sortIdeas, type Idea } from "./ideas";

const idea = (id: string, more: Partial<Idea>): Idea => ({ id, title: id, note: "", impact: 3, confidence: 3, ease: 3, status: "new", firstTest: "", createdAt: "2026-12-01", ...more });

describe("ideas", () => {
  it("scores out of 10", () => {
    expect(iceScore({ impact: 5, confidence: 5, ease: 5 })).toBe(10);
    expect(iceScore({ impact: 3, confidence: 3, ease: 3 })).toBe(6);
    expect(iceScore({ impact: 5, confidence: 2, ease: 4 })).toBe(7.3);
    expect(iceScore({ impact: 9, confidence: 0, ease: 3 })).toBe(6);
  });
  it("sorts by status then score", () => {
    const list = [idea("a", {}), idea("b", { impact: 5 }), idea("c", { status: "testing", impact: 1 }), idea("d", { status: "dropped", impact: 5 }), idea("e", { status: "adopted" })];
    expect(sortIdeas(list).map((i) => i.id)).toEqual(["c", "b", "a", "e", "d"]);
  });
});
