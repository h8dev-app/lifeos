/**
 * A plan proposed by the AI for a goal: one-off steps and regular rhythms.
 * Only what the user sees in the goal is sent (name, why, numbers, dates,
 * steps and rhythms already there), and only when they ask. Pure, tested.
 */

export interface PlanInput {
  name: string;
  why: string;
  value: string;
  target: string;
  /** "d'ici le 30 juin 2027", "par semaine"… */
  when: string;
  /** Where the number comes from ("Clients & prospects · Étape = Signé"). */
  source: string;
  steps: string[];
  rhythms: string[];
  today: string;
}

export interface PlanSuggestion {
  steps: string[];
  rhythms: { action: string; per: "week" | "month"; count: number }[];
  tip: string;
}

export const PLAN_SYSTEM_PROMPT = `Tu aides une personne à atteindre un objectif personnel ou d'entrepreneur.
Propose un plan court et concret, en français, tutoiement :
- "steps" : 3 à 6 actions à faire une seule fois, précises et faisables (verbe à l'infinitif, moins de 70 caractères).
- "rhythms" : 1 à 3 actions à répéter chaque semaine ou chaque mois qui font avancer le chiffre ("action" = un nom court d'habitude, 1 à 3 mots, ex. "Prospection" ; "per" = "week" ou "month" ; "count" = nombre de fois réaliste).
- "tip" : un conseil d'une phrase.
Ne répète pas ce qui est déjà dans le plan. Pas de généralités.`;

export const PLAN_SCHEMA = {
  type: "object",
  properties: {
    steps: { type: "array", items: { type: "string" } },
    rhythms: {
      type: "array",
      items: {
        type: "object",
        properties: { action: { type: "string" }, per: { type: "string", enum: ["week", "month"] }, count: { type: "integer" } },
        required: ["action", "per", "count"],
      },
    },
    tip: { type: "string" },
  },
  required: ["steps", "rhythms", "tip"],
};

export function planUserPrompt(p: PlanInput): string {
  return [
    `Objectif : ${p.name}`,
    p.why ? `Pourquoi : ${p.why}` : "",
    `Où j'en suis : ${p.value} sur ${p.target} (${p.when})`,
    `Mesuré avec : ${p.source}`,
    `Aujourd'hui : ${p.today}`,
    p.rhythms.length ? `Rythmes déjà prévus : ${p.rhythms.join(" ; ")}` : "",
    p.steps.length ? `Étapes déjà prévues : ${p.steps.join(" ; ")}` : "",
  ].filter(Boolean).join("\n");
}

const clean = (s: unknown, max: number) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** The AI's answer, checked: strings trimmed, counts 1..50, at most 6 steps and 3 rhythms, duplicates of the plan dropped. */
export function parsePlan(raw: string, existing: string[] = []): PlanSuggestion {
  let j: unknown;
  try {
    j = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    throw new Error("Réponse de l'IA illisible.");
  }
  const o = (j && typeof j === "object" ? j : {}) as Record<string, unknown>;
  const seen = new Set(existing.map((s) => s.toLowerCase()));
  const fresh = (s: string) => {
    const k = s.toLowerCase();
    if (!s || seen.has(k)) return false;
    seen.add(k);
    return true;
  };
  const steps = (Array.isArray(o.steps) ? o.steps : []).map((s) => clean(s, 80)).filter(fresh).slice(0, 6);
  const rhythms = (Array.isArray(o.rhythms) ? o.rhythms : [])
    .map((r) => {
      const x = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
      const count = Math.round(Number(x.count));
      return { action: clean(x.action, 40), per: x.per === "month" ? "month" as const : "week" as const, count: Number.isFinite(count) ? Math.min(50, Math.max(1, count)) : 1 };
    })
    .filter((r) => fresh(r.action))
    .slice(0, 3);
  return { steps, rhythms, tip: clean(o.tip, 240) };
}
