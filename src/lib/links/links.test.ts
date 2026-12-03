import { describe, expect, it } from "vitest";
import { goalStep, otherEnd, refKey, searchItems, type LinkItem } from "./links";

const item = (kind: LinkItem["kind"], id: string, title: string, hint = "", done = false): LinkItem => ({ kind, id, title, hint, done });

describe("links", () => {
  it("saves a task and a goal as a plan step", () => {
    expect(goalStep({ kind: "task", id: "t" }, { kind: "goal", id: "g" })).toEqual({ taskId: "t", goalId: "g" });
    expect(goalStep({ kind: "goal", id: "g" }, { kind: "task", id: "t" })).toEqual({ taskId: "t", goalId: "g" });
    expect(goalStep({ kind: "row", id: "r" }, { kind: "task", id: "t" })).toBeNull();
  });
  it("reads a link from either end", () => {
    const l = { aKind: "row", aId: "r", bKind: "task", bId: "t" };
    expect(otherEnd(l, { kind: "row", id: "r" })).toEqual({ kind: "task", id: "t" });
    expect(otherEnd(l, { kind: "task", id: "t" })).toEqual({ kind: "row", id: "r" });
  });
  it("searches every kind, best first", () => {
    const items = [
      item("task", "1", "Relancer Dupont", "", true),
      item("note", "2", "Compte rendu Dupont", "Clients"),
      item("row", "3", "Boulangerie Dupont", "Clients & prospects"),
      item("task", "4", "Appeler la banque"),
      item("task", "5", "Dupont : envoyer devis"),
    ];
    expect(searchItems(items, "dupont", new Set()).map((i) => i.id)).toEqual(["5", "3", "2", "1"]);
    expect(searchItems(items, "dupont clients", new Set([refKey(items[2])])).map((i) => i.id)).toEqual(["2"]);
    expect(searchItems(items, "", new Set(), 2).map((i) => i.id)).toEqual(["3", "4"]);
  });
});
