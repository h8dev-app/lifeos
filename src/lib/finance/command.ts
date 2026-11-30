/**
 * `/depense`, `/revenu`, `/virement` arguments, in any order:
 *   an amount (12, 12,50, 12,50€), #Catégorie (`_` = space), @date, the rest = label.
 *
 *   /depense 12,50 courses Carrefour #Alimentation @hier
 *   /virement 200 Livret A
 */
import { parseDateWord, today } from "../dates";
import { parseEuros } from "./finance";

export interface ParsedMoney {
  amountCents: number;
  label: string;
  category: string | null;
  day: string;
}

export function parseMoneyArgs(args: string, now: Date = new Date()): ParsedMoney | { error: string } {
  let amountCents: number | null = null;
  let category: string | null = null;
  let day: string | null = null;
  const words: string[] = [];
  const tokens = args.trim().split(/\s+/).filter(Boolean);
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.startsWith("#") && t.length > 1) { category = t.slice(1).replace(/_/g, " ").trim(); continue; }
    if (t.startsWith("@") && t.length > 1) {
      const d = parseDateWord(t.slice(1), now, true);
      if (!d) return { error: `Date « ${t} » non comprise (ex. @hier, @lundi, @28/11).` };
      day = d;
      continue;
    }
    if (amountCents === null) {
      // "12,50 €" written with a space before the euro sign.
      const joined = tokens[i + 1] === "€" ? `${t}€` : t;
      const v = parseEuros(joined);
      if (v !== null) { amountCents = v; if (joined !== t) i++; continue; }
    }
    words.push(t);
  }
  if (amountCents === null) return { error: "Indique un montant, ex. /depense 12,50 courses #Alimentation" };
  return { amountCents, label: words.join(" "), category, day: day ?? today(now) };
}
