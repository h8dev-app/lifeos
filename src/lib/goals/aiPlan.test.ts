import { describe, expect, it } from "vitest";
import { parsePlan, planUserPrompt } from "./aiPlan";

describe("aiPlan", () => {
  it("writes what the goal shows, nothing else", () => {
    const p = planUserPrompt({ name: "10 clients", why: "", value: "2", target: "10", when: "d'ici le 30 juin", source: "Clients · Étape = Signé", steps: [], rhythms: ["Prospection 3 fois par semaine"], today: "2026-12-03" });
    expect(p).toBe("Objectif : 10 clients\nOù j'en suis : 2 sur 10 (d'ici le 30 juin)\nMesuré avec : Clients · Étape = Signé\nAujourd'hui : 2026-12-03\nRythmes déjà prévus : Prospection 3 fois par semaine");
  });
  it("checks the answer", () => {
    const raw = '```json\n{"steps":["  Refaire mon   portfolio ","Refaire mon portfolio","", 3, "Créer une offre"],"rhythms":[{"action":"Prospection","per":"week","count":80},{"action":"Relances","per":"day","count":"2"},{"action":"prospection","per":"week","count":1}],"tip":"Commence petit."}\n```';
    expect(parsePlan(raw, ["Créer une offre"])).toEqual({
      steps: ["Refaire mon portfolio"],
      rhythms: [{ action: "Prospection", per: "week", count: 50 }, { action: "Relances", per: "week", count: 2 }],
      tip: "Commence petit.",
    });
    expect(() => parsePlan("pas du json")).toThrow("illisible");
  });
});
