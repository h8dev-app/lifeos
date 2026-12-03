/**
 * Ctrl+K palette (pure, tested): what to show for a query, grouped.
 * Empty query: go to a view, create something. Otherwise: matching views,
 * tasks, projects, notes, agenda items, then "create a task" and "AI".
 */
import type { IconName } from "../ui/iconNames";
import { KINDS, type LinkItem } from "../links/links";

export type PaletteAction =
  | { kind: "view"; view: string }
  | { kind: "fill"; text: string }
  | { kind: "task"; id: string }
  | { kind: "project"; id: string }
  | { kind: "note"; id: string }
  | { kind: "agenda"; day: string }
  | { kind: "ai"; text: string }
  | { kind: "habits" }
  | { kind: "open"; item: LinkItem };

export interface PaletteItem {
  id: string;
  group: string;
  icon: IconName;
  label: string;
  hint?: string;
  action: PaletteAction;
}

export interface PaletteData {
  views: { view: string; label: string; icon: IconName }[];
  tasks: { id: string; title: string; done: boolean; due: string | null }[];
  projects: { id: string; name: string }[];
  /** Already matched by the full-text search. */
  notes: { id: string; title: string; folder: string }[];
  events: { id: string; title: string; day: string; when: string }[];
  /** Table rows (clients…) and goals. */
  others?: LinkItem[];
}

const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

/** Every word of the query appears in the text. */
export function matches(text: string, query: string): boolean {
  const t = norm(text);
  return norm(query).split(/\s+/).filter(Boolean).every((w) => t.includes(w));
}

export const CREATE: PaletteItem[] = [
  { id: "c-tache", group: "Créer", icon: "square-check", label: "Nouvelle tâche", hint: "/tache", action: { kind: "fill", text: "/tache " } },
  { id: "c-rdv", group: "Créer", icon: "calendar", label: "Rendez-vous", hint: "/rdv", action: { kind: "fill", text: "/rdv " } },
  { id: "c-memo", group: "Créer", icon: "pin", label: "Pense-bête", hint: "/memo", action: { kind: "fill", text: "/memo " } },
  { id: "c-note", group: "Créer", icon: "notebook-pen", label: "Note", hint: "/note", action: { kind: "fill", text: "/note " } },
  { id: "c-depense", group: "Créer", icon: "wallet", label: "Dépense", hint: "/depense", action: { kind: "fill", text: "/depense " } },
];

export function paletteItems(query: string, data: PaletteData): PaletteItem[] {
  const q = query.trim();
  const views = data.views.map((v, i) => ({
    id: `v-${v.view}`, group: "Aller à", icon: v.icon, label: v.label, hint: i < 9 ? `Ctrl ${i + 1}` : undefined,
    action: { kind: "view", view: v.view } as PaletteAction,
  }));
  if (!q) return [...views, ...CREATE];

  const out: PaletteItem[] = [];
  out.push(...views.filter((v) => matches(v.label, q)));
  out.push(...data.tasks
    .filter((t) => matches(t.title, q))
    .sort((a, b) => Number(a.done) - Number(b.done))
    .slice(0, 5)
    .map((t) => ({
      id: `t-${t.id}`, group: "Tâches", icon: (t.done ? "circle-check" : "square") as IconName, label: t.title,
      hint: t.done ? "faite" : t.due ?? undefined, action: { kind: "task", id: t.id } as PaletteAction,
    })));
  out.push(...data.projects.filter((p) => matches(p.name, q)).slice(0, 3)
    .map((p) => ({ id: `p-${p.id}`, group: "Projets", icon: "briefcase" as IconName, label: p.name, action: { kind: "project", id: p.id } as PaletteAction })));
  out.push(...data.notes.slice(0, 4)
    .map((n) => ({ id: `n-${n.id}`, group: "Notes", icon: "file-text" as IconName, label: n.title, hint: n.folder || undefined, action: { kind: "note", id: n.id } as PaletteAction })));
  out.push(...data.events.filter((e) => matches(e.title, q)).slice(0, 3)
    .map((e) => ({ id: `e-${e.id}`, group: "Agenda", icon: "calendar" as IconName, label: e.title, hint: e.when, action: { kind: "agenda", day: e.day } as PaletteAction })));
  out.push(...(data.others ?? []).filter((i) => matches(`${i.title} ${i.hint}`, q)).slice(0, 5)
    .map((i) => ({ id: `o-${i.kind}-${i.id}`, group: i.kind === "goal" ? "Objectifs" : "Tableaux", icon: KINDS[i.kind].icon, label: i.title, hint: i.hint || undefined, action: { kind: "open", item: i } as PaletteAction })));
  out.push({ id: "c-from-text", group: "Créer", icon: "plus", label: `Tâche « ${q} »`, hint: "/tache", action: { kind: "fill", text: `/tache ${q}` } });
  out.push({ id: "ai", group: "IA", icon: "sparkles", label: `Noter avec l'IA : « ${q} »`, hint: "Entrée", action: { kind: "ai", text: q } });
  // Nothing found: the AI entry first (the bar used to send free text to it).
  if (out.length === 2) out.reverse();
  return out;
}
