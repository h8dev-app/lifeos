import { describe, expect, it } from "vitest";
import {
  backlogTotals, blockers, categoryColor, dependents, recommendedOrder, storyCategories, suffixCategories, wouldCreateCycle,
  type Story, type StoryPriority,
} from "./backlog";

let n = 0;
const s = (id: string, priority: StoryPriority, dependsOn: string[] = [], o: Partial<Story> = {}): Story => ({
  id, projectId: "p", number: ++n, title: id, story: null, criteria: null, priority, estimateHours: 4, startDate: null, category: null,
  status: "todo", position: n, dependsOn, ...o,
});

describe("backlog", () => {
  it("dependencies first, then priority", () => {
    // login (Should) is needed by profile (Must): login comes first even with a lower priority.
    const login = s("login", 2);
    const profile = s("profile", 1, ["login"]);
    const search = s("search", 1);
    const theme = s("theme", 3);
    const { order, cyclic } = recommendedOrder([theme, profile, search, login]);
    expect(order.map((x) => x.id)).toEqual(["search", "login", "profile", "theme"]);
    expect(cyclic).toEqual([]);
  });

  it("done stories leave the order and no longer block", () => {
    const a = s("a", 2, [], { status: "done" });
    const b = s("b", 1, ["a"]);
    expect(recommendedOrder([a, b]).order.map((x) => x.id)).toEqual(["b"]);
    expect(blockers(b, [a, b])).toEqual([]);
    const c = s("c", 1, ["b"]);
    expect(blockers(c, [a, b, c]).map((x) => x.id)).toEqual(["b"]);
  });

  it("manual rank breaks ties inside a priority", () => {
    const a = s("a", 2, [], { position: 5 });
    const b = s("b", 2, [], { position: 1 });
    expect(recommendedOrder([a, b]).order.map((x) => x.id)).toEqual(["b", "a"]);
  });

  it("cycles are reported, the rest is still ordered", () => {
    const x = s("x", 1, ["y"]);
    const y = s("y", 1, ["x"]);
    const z = s("z", 2);
    const r = recommendedOrder([x, y, z]);
    expect(r.order.map((t) => t.id)).toEqual(["z"]);
    expect(r.cyclic.map((t) => t.id).sort()).toEqual(["x", "y"]);
  });

  it("detects a dependency that would close a loop", () => {
    const a = s("a", 1);
    const b = s("b", 1, ["a"]);
    const c = s("c", 1, ["b"]);
    const all = [a, b, c];
    expect(wouldCreateCycle(all, "a", "c")).toBe(true); // c → b → a
    expect(wouldCreateCycle(all, "c", "a")).toBe(false);
    expect(wouldCreateCycle(all, "a", "a")).toBe(true);
    expect(dependents(all, "a").map((x) => x.id)).toEqual(["b"]);
  });

  it("totals", () => {
    const all = [s("a", 1, [], { estimateHours: 7 }), s("b", 1, [], { estimateHours: 14, status: "done" }), s("c", 1, [], { estimateHours: null })];
    expect(backlogTotals(all)).toEqual({ open: 2, done: 1, hoursLeft: 7, hoursDone: 14, unestimated: 1 });
  });

  it("categories: list, colors, suffixes in titles", () => {
    const all = [
      s("a", 1, [], { title: "Coût du matériel - CDP" }),
      s("b", 1, [], { title: "Budget du projet – CDP" }),
      s("c", 1, [], { title: "Soudure - Dev" }),
      s("d", 1, [], { title: "Language - Dev" }),
      s("e", 1, [], { title: "Une seule - Test" }),
      s("f", 1, [], { title: "Déjà classée - Dev", category: "dev" }),
      s("g", 1, [], { title: "Sans suffixe" }),
    ];
    expect(suffixCategories(all)).toEqual([{ category: "CDP", ids: ["a", "b"] }, { category: "Dev", ids: ["c", "d"] }]);
    expect(storyCategories([s("x", 1, [], { category: "Dev" }), s("y", 1, [], { category: "cdp" }), s("z", 1, [], { category: "dev" })]))
      .toEqual(["cdp", "Dev"]);
    expect(categoryColor("DEV", ["cdp", "Dev"])).toBe(categoryColor("Dev", ["cdp", "Dev"]));
    expect(categoryColor(null, [])).toBe("var(--text-muted)");
  });
});
