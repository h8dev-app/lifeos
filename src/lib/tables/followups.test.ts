import { describe, expect, it } from "vitest";
import { followupMessage } from "./followups";

describe("followupMessage", () => {
  it("names the rows to follow up", () => {
    expect(followupMessage([{ title: "Dupont", overdue: false }])).toEqual({ title: "Relance : Dupont", body: "Prévue aujourd'hui" });
    expect(followupMessage([{ title: "Dupont", overdue: true }]).body).toBe("En retard");
    expect(followupMessage([
      { title: "A", overdue: true }, { title: "B", overdue: false }, { title: "C", overdue: false }, { title: "D", overdue: true }, { title: "E", overdue: false },
    ])).toEqual({ title: "5 relances aujourd'hui", body: "A, B, C et 2 autres · 2 en retard" });
  });
});
