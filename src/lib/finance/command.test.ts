import { describe, expect, it } from "vitest";
import { parseMoneyArgs } from "./command";

const now = new Date(2026, 10, 30, 12); // Monday 30 nov. 2026

describe("money commands", () => {
  it("amount, label, category and date in any order", () => {
    expect(parseMoneyArgs("12,50 courses Carrefour #Alimentation @hier", now)).toEqual({
      amountCents: 1250, label: "courses Carrefour", category: "Alimentation", day: "2026-11-29",
    });
    expect(parseMoneyArgs("Livret A 200", now)).toMatchObject({ amountCents: 20000, label: "Livret A", day: "2026-11-30" });
    expect(parseMoneyArgs("ciné 9,90 € #Sorties_cinéma", now)).toMatchObject({ amountCents: 990, label: "ciné", category: "Sorties cinéma" });
    expect(parseMoneyArgs("1500", now)).toMatchObject({ amountCents: 150000, label: "" });
    // Past dates: last Friday, and 15/12 of last year.
    expect(parseMoneyArgs("8 @vendredi", now)).toMatchObject({ day: "2026-11-27" });
    expect(parseMoneyArgs("8 @15/12", now)).toMatchObject({ day: "2025-12-15" });
  });
  it("errors", () => {
    expect(parseMoneyArgs("courses", now)).toHaveProperty("error");
    expect(parseMoneyArgs("12 @bientot", now)).toHaveProperty("error");
  });
});
