import { describe, expect, it } from "vitest";
import { matches, paletteItems, type PaletteData } from "./palette";

const data: PaletteData = {
  views: [{ view: "dashboard", label: "Accueil", icon: "house" }, { view: "tasks", label: "Tâches", icon: "list-checks" }],
  tasks: [
    { id: "1", title: "Rendre le dossier E5", done: false, due: "ven." },
    { id: "2", title: "Dossier de stage", done: true, due: null },
  ],
  projects: [{ id: "p", name: "Projet Dé" }],
  notes: [{ id: "n", title: "Dossier E5 : plan", folder: "Cours" }],
  events: [{ id: "e", title: "Rendez-vous tuteur dossier", day: "2026-12-03", when: "jeu. 10:00" }],
};

describe("palette", () => {
  it("matches every word, accents ignored", () => {
    expect(matches("Tâches", "tache")).toBe(true);
    expect(matches("Rendre le dossier E5", "dossier e5")).toBe(true);
    expect(matches("Rendre le dossier E5", "dossier stage")).toBe(false);
  });
  it("empty query: go to and create", () => {
    const items = paletteItems("", data);
    expect(items.map((i) => i.group)).toEqual(["Aller à", "Aller à", "Aller à", "Créer", "Créer", "Créer", "Créer", "Créer"]);
    expect(items[1].hint).toBe("Ctrl 2");
  });
  it("query: results by kind, open tasks first, then create and AI", () => {
    const items = paletteItems("dossier", data);
    expect(items.map((i) => i.id)).toEqual(["t-1", "t-2", "n-n", "e-e", "c-from-text", "ai"]);
    expect(items[0].action).toEqual({ kind: "task", id: "1" });
  });
  it("nothing found: AI first", () => {
    const items = paletteItems("acheter du pain demain", { ...data, notes: [] });
    expect(items[0].action).toEqual({ kind: "ai", text: "acheter du pain demain" });
  });
});
