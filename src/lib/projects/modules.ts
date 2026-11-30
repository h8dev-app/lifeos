/**
 * Project modules (pure, tested): a project is made of the sections the user
 * picks, in their order, with their own names. Templates give a start
 * (development, sport, studies…). Goals are computed from habit entries.
 */
import type { IconName } from "../ui/iconNames";
import type { Category, EntryData } from "../types";

export type ModuleType =
  | "binder" | "exams" | "backlog" | "tasks" | "milestones" | "goals" | "habits" | "agenda" | "notes" | "time" | "github"
  | "links" | "claude";

export type GoalPeriod = "total" | "week" | "month";

/** "Courir 100 km": sum (or count) of a habit's entries over a period. */
export interface Goal {
  id: string;
  label: string;
  categoryId: string;
  /** Numeric field key of the category, or "count" (number of entries). */
  field: string;
  target: number;
  period: GoalPeriod;
}

export interface ProjectLink {
  label: string;
  url: string;
}

export interface ProjectModule {
  type: ModuleType;
  /** Name chosen by the user ("Séances", "Examens"…); null = the default one. */
  title: string | null;
  goals?: Goal[];
  /** Habits followed by the "habits" module. */
  categoryIds?: string[];
  links?: ProjectLink[];
  /** Backlog planning: maximum hours of user stories per day, week-ends worked. */
  hoursPerDay?: number;
  weekends?: boolean;
}

export const MODULE_TYPES: Record<ModuleType, { label: string; icon: IconName; desc: string; side: boolean }> = {
  binder: {
    label: "Classeur", icon: "book-open", side: false,
    desc: "Tes notes de cours rangées par matière, dans un classeur dont les pages tournent.",
  },
  exams: {
    label: "Examens", icon: "graduation-cap", side: false,
    desc: "Les examens par matière, avec les notes de cours à réviser et le compte à rebours.",
  },
  backlog: {
    label: "Backlog", icon: "list-ordered", side: false,
    desc: "User stories : priorité, estimation, dépendances, et l'ordre conseillé pour les faire.",
  },
  tasks: { label: "Tâches", icon: "list-checks", desc: "Ce qu'il y a à faire, par statut.", side: false },
  milestones: { label: "Jalons", icon: "flag", desc: "Les grandes étapes datées.", side: false },
  goals: { label: "Objectifs", icon: "target", desc: "Des objectifs chiffrés suivis avec tes habitudes (ex. 100 km).", side: false },
  habits: { label: "Habitudes", icon: "flame", desc: "Les habitudes liées : séries, saisies de la semaine.", side: false },
  agenda: { label: "Agenda", icon: "calendar", desc: "Rendez-vous et échéances du projet.", side: true },
  notes: { label: "Notes", icon: "notebook-pen", desc: "Un dossier de notes pour le projet.", side: true },
  time: { label: "Temps passé", icon: "activity", desc: "Le temps sur l'ordinateur (ActivityWatch, par mots-clés).", side: true },
  github: { label: "GitHub", icon: "code", desc: "Les derniers commits du dépôt lié.", side: true },
  links: { label: "Liens", icon: "link", desc: "Des liens utiles (doc, plan, inscription…).", side: true },
  claude: { label: "Dossier & Claude", icon: "square-terminal", desc: "Un dossier sur l'ordinateur, ouvert dans Claude.", side: true },
};

export const MODULE_TYPE_IDS = Object.keys(MODULE_TYPES) as ModuleType[];

export const moduleTitle = (m: Pick<ProjectModule, "type" | "title">) => m.title?.trim() || MODULE_TYPES[m.type].label;

const mod = (type: ModuleType, title: string | null = null): ProjectModule => ({ type, title });

export interface ProjectTemplate {
  id: string;
  label: string;
  icon: IconName;
  desc: string;
  modules: ProjectModule[];
}

export const TEMPLATES: ProjectTemplate[] = [
  {
    id: "dev", label: "Développement", icon: "code", desc: "Backlog de user stories, tâches, jalons, temps, GitHub, Claude.",
    modules: [mod("backlog"), mod("tasks"), mod("milestones"), mod("time"), mod("agenda"), mod("notes"), mod("github"), mod("claude")],
  },
  {
    id: "sport", label: "Sport", icon: "dumbbell", desc: "Objectifs chiffrés, habitudes, étapes, séances.",
    modules: [mod("goals"), mod("habits"), mod("milestones", "Étapes"), mod("agenda", "Séances et compétitions"), mod("notes", "Carnet")],
  },
  {
    id: "studies", label: "Cours", icon: "graduation-cap", desc: "Classeur de cours par matière, examens liés, révisions.",
    modules: [mod("binder", "Cours"), mod("exams"), mod("tasks", "Révisions"), mod("agenda"), mod("time", "Temps de travail")],
  },
  {
    id: "perso", label: "Perso", icon: "heart", desc: "Tâches, étapes, agenda, notes et liens.",
    modules: [mod("tasks"), mod("milestones", "Étapes"), mod("agenda"), mod("notes"), mod("links")],
  },
  { id: "empty", label: "Vide", icon: "sparkles", desc: "Aucun module : tu choisis tout.", modules: [] },
];

/** Projects created before modules existed: the development set. */
export const legacyModules = (): ProjectModule[] => TEMPLATES[0].modules.map((m) => ({ ...m }));

export const templateModules = (id: string): ProjectModule[] =>
  (TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0]).modules.map((m) => ({ ...m }));

export const hasModule = (modules: ProjectModule[], type: ModuleType) => modules.some((m) => m.type === type);

const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

/** Validate saved modules (JSON): unknown types, duplicates and bad goals are dropped. Null = older project. */
export function normalizeModules(raw: unknown): ProjectModule[] {
  if (raw === null || raw === undefined) return legacyModules();
  if (!Array.isArray(raw)) return legacyModules();
  const out: ProjectModule[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const type = o.type as ModuleType;
    if (!(type in MODULE_TYPES) || out.some((m) => m.type === type)) continue;
    const m: ProjectModule = { type, title: str(o.title, 40) };
    if (type === "goals") {
      m.goals = (Array.isArray(o.goals) ? o.goals : []).flatMap((g): Goal[] => {
        const x = g as Record<string, unknown>;
        const label = str(x.label, 60), categoryId = str(x.categoryId, 64), field = str(x.field, 40), id = str(x.id, 64);
        const target = typeof x.target === "number" && x.target > 0 ? x.target : null;
        const period = (["total", "week", "month"] as const).find((p) => p === x.period) ?? "total";
        return label && categoryId && field && id && target ? [{ id, label, categoryId, field, target, period }] : [];
      });
    }
    if (type === "habits") {
      m.categoryIds = (Array.isArray(o.categoryIds) ? o.categoryIds : []).filter((c): c is string => typeof c === "string").slice(0, 12);
    }
    if (type === "backlog") {
      const h = Number(o.hoursPerDay);
      if (Number.isFinite(h) && h >= 0.5 && h <= 12) m.hoursPerDay = h;
      if (o.weekends === true) m.weekends = true;
    }
    if (type === "links") {
      m.links = (Array.isArray(o.links) ? o.links : []).flatMap((l): ProjectLink[] => {
        const x = l as Record<string, unknown>;
        const url = str(x.url, 500);
        return url && /^https?:\/\//i.test(url) ? [{ label: str(x.label, 60) ?? url, url }] : [];
      });
    }
    out.push(m);
  }
  return out;
}

// ------------------------------------------------------------------ goals

/** Start of the period a goal counts on: project creation (total), Monday, 1st of the month. */
export function goalStart(period: GoalPeriod, now: Date, projectStart: Date): Date {
  if (period === "week") {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d;
  }
  if (period === "month") return new Date(now.getFullYear(), now.getMonth(), 1);
  return projectStart;
}

/** Current value of a goal: number of entries, or sum of a numeric field. */
export function goalValue(
  goal: Goal,
  entries: { categoryId: string; occurredAt: string; data: EntryData }[],
  since: Date,
): number {
  const mine = entries.filter((e) => e.categoryId === goal.categoryId && Date.parse(e.occurredAt) >= since.getTime());
  if (goal.field === "count") return mine.length;
  const sum = mine.reduce((s, e) => s + (typeof e.data[goal.field] === "number" ? (e.data[goal.field] as number) : 0), 0);
  return Math.round(sum * 100) / 100;
}

export const goalPct = (value: number, target: number) => (target > 0 ? Math.min(100, Math.round((value / target) * 100)) : 0);

/** What a goal can measure for a habit: its count, and each numeric field (with unit). */
export function goalMetrics(category: Category): { field: string; label: string; unit: string }[] {
  const units: Record<string, string> = { distance: "km", duration: "min", money: "€" };
  return [
    { field: "count", label: "Nombre de saisies", unit: "fois" },
    ...category.schema.fields
      .filter((f) => f.type !== "text")
      .map((f) => ({ field: f.key, label: f.label, unit: f.type === "number" ? (f.unit ?? "") : units[f.type] ?? "" })),
  ];
}

export const PERIOD_LABELS: Record<GoalPeriod, string> = {
  total: "depuis le début du projet",
  week: "cette semaine",
  month: "ce mois-ci",
};

// ------------------------------------------------------------ course projects made before the binder

/** A project from the older "Études" template: notes named "Cours" or milestones named "Examens", no binder yet. */
export function needsCourseUpgrade(modules: ProjectModule[]): boolean {
  if (hasModule(modules, "binder")) return false;
  return modules.some((m) => (m.type === "notes" && /cours/i.test(m.title ?? "")) || (m.type === "milestones" && /exam/i.test(m.title ?? "")));
}

/**
 * Same project with the course binder and exams: the "Cours" notes module
 * becomes the binder (same notes, same name), "Examens" milestones become
 * the exams module. Other modules are kept as they are.
 */
export function upgradeToCourses(modules: ProjectModule[]): ProjectModule[] {
  const out = modules.map((m): ProjectModule => {
    if (m.type === "notes" && /cours/i.test(m.title ?? "")) return { type: "binder", title: m.title };
    if (m.type === "milestones" && /exam/i.test(m.title ?? "") && !hasModule(modules, "exams")) return { type: "exams", title: null };
    return m;
  });
  if (!hasModule(out, "binder")) out.unshift({ type: "binder", title: "Cours" });
  if (!hasModule(out, "exams")) out.splice(out.findIndex((m) => m.type === "binder") + 1, 0, { type: "exams", title: null });
  return out;
}
