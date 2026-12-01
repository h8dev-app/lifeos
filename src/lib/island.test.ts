import { describe, expect, it } from "vitest";
import { enqueue, parseNote, showFor } from "./island";

describe("island notes", () => {
  it("parses notes and ignores the rest", () => {
    expect(parseNote({ id: "a", title: "Rendez-vous : dentiste", body: "14:30", icon: "calendar" })).toEqual({
      id: "a", title: "Rendez-vous : dentiste", body: "14:30", when: undefined, icon: "calendar", view: undefined,
    });
    expect(parseNote({ id: "a", title: "  " })).toBeNull();
    expect(parseNote("x")).toBeNull();
    expect(parseNote({ title: "sans id" })).toBeNull();
  });

  it("queues each note once", () => {
    const n = (id: string) => ({ id, title: id });
    const seen = new Set(["old"]);
    let q = enqueue([], null, n("a"), seen);
    q = enqueue(q, null, n("a"), seen);
    q = enqueue(q, n("b"), n("b"), seen);
    q = enqueue(q, null, n("old"), seen);
    expect(q.map((x) => x.id)).toEqual(["a"]);
  });

  it("long notes stay longer, within limits", () => {
    expect(showFor({ id: "a", title: "Pense-bête" })).toBe(5250);
    expect(showFor({ id: "a", title: "x ".repeat(200) })).toBe(12_000);
  });
});
