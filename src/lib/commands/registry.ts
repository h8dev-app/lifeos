/**
 * Command catalogue for autocompletion and /help (pure, tested).
 * Built-in commands + one command per habit category (from its fields).
 */
import type { Category, FieldDef } from "../types";
import { slugify } from "../parsing/slash";
import { categoryIcon, type IconName } from "../ui/iconNames";

export interface ParamDef {
  /** How it is written: `@date`, `#catégorie`, `<titre>`… */
  token: string;
  desc: string;
  /** Prefix that triggers suggestions for this param (`@`, `#`, `!`, `*`). */
  prefix?: string;
}

export interface CommandDef {
  name: string;
  aliases?: string[];
  group: "Saisir" | "Organiser" | "Outils";
  summary: string;
  syntax: string;
  params: ParamDef[];
  examples: string[];
  /** Can be run without arguments (Enter on the bare command submits). */
  bare?: boolean;
  icon?: IconName | null;
  /** Icon color (habit categories). */
  color?: string | null;
}

const PROJECT: ParamDef = { token: "+projet", prefix: "+", desc: "projet lié (voir l'onglet Projets)" };

const DATE: ParamDef = { token: "@date", prefix: "@", desc: "@auj, @demain, @après-demain, @lundi…@dimanche, @28/11, @28/11/2026" };

export const BUILTIN_COMMANDS: CommandDef[] = [
  {
    name: "tache", aliases: ["tâche", "todo"], group: "Organiser", icon: "square-check",
    summary: "Ajouter une tâche au kanban",
    syntax: "/tache <titre> [#catégorie] [!priorité] [@échéance] [+projet]",
    params: [
      { token: "<titre>", desc: "ce qu'il faut faire" },
      { token: "#catégorie", prefix: "#", desc: "catégorie de tâche (créée si besoin, _ = espace)" },
      { token: "!priorité", prefix: "!", desc: "!haute, !moyenne, !basse" },
      { ...DATE, token: "@échéance" },
      PROJECT,
    ],
    examples: ["/tache rendre le dossier #Cours !haute @vendredi", "/tache corriger le login +lifeos", "/tache faire les courses"],
  },
  {
    name: "rdv", group: "Organiser", icon: "calendar",
    summary: "Ajouter un rendez-vous à l'agenda",
    syntax: "/rdv <titre> [@date] <heure | 9h-10h30> [*lieu] [+projet]",
    params: [
      { token: "<titre>", desc: "nom du rendez-vous" },
      DATE,
      { token: "<heure>", desc: "14h30, 9h, 14:30 ou une plage 9h-10h30 (1 h par défaut)" },
      { token: "*lieu", prefix: "*", desc: "lieu (_ = espace), optionnel" },
      PROJECT,
    ],
    examples: ["/rdv Dentiste @demain 14h30 *Cabinet_Dupont", "/rdv Réunion projet @lundi 9h-10h30"],
  },
  {
    name: "memo", aliases: ["mémo", "pensebete"], group: "Organiser", icon: "pin",
    summary: "Ajouter un pense-bête (rappel à 9 h ou à l'heure donnée)",
    syntax: "/memo <texte> [@date] [heure] [+projet]",
    params: [{ token: "<texte>", desc: "ce qu'il ne faut pas oublier" }, DATE, { token: "[heure]", desc: "18h, 9h30… (sinon toute la journée)" }, PROJECT],
    examples: ["/memo payer le loyer @vendredi", "/memo appeler maman 18h"],
  },
  {
    name: "projet", aliases: ["projets"], group: "Organiser", icon: "briefcase", bare: true,
    summary: "Créer un projet ou l'ouvrir (sans argument : la liste)",
    syntax: "/projet [nom] [@échéance]",
    params: [{ token: "[nom]", desc: "nom du projet (ouvert s'il existe déjà)" }, { ...DATE, token: "@échéance" }],
    examples: ["/projet LifeOS", "/projet Rénovation cuisine @31/12", "/projet"],
  },
  {
    name: "focus", aliases: ["seance", "séance"], group: "Organiser", icon: "alarm-clock", bare: true,
    summary: "Démarrer une séance de travail (minuteur, notifications en pause)",
    syntax: "/focus [minutes] [sur quoi]",
    params: [{ token: "[minutes]", desc: "25, 50, 90… (50 par défaut)" }, { token: "[sur quoi]", desc: "quelques mots ; sans rien : la fenêtre pour choisir un projet ou un client" }],
    examples: ["/focus", "/focus 25 compta", "/focus 90 maquette Dupont"],
  },
  {
    name: "idee", aliases: ["idée"], group: "Saisir", icon: "sparkles", bare: true,
    summary: "Noter une idée (Projets › Idées, notée ensuite sur impact, confiance, facilité)",
    syntax: "/idee <idée>",
    params: [{ token: "<idée>", desc: "en quelques mots ; sans rien : ouvrir la boîte à idées" }],
    examples: ["/idee offre site + fiche Google pour les campings", "/idee"],
  },
  {
    name: "intention", group: "Saisir", icon: "book-open", bare: true,
    summary: "L'intention du jour (journal)",
    syntax: "/intention <ce qui compte aujourd'hui>",
    params: [{ token: "<texte>", desc: "une ligne ; sans rien : ouvrir le journal" }],
    examples: ["/intention finir la maquette du camping"],
  },
  {
    name: "victoire", group: "Saisir", icon: "trophy", bare: true,
    summary: "La victoire du jour (journal)",
    syntax: "/victoire <ce qui a marché>",
    params: [{ token: "<texte>", desc: "une ligne" }],
    examples: ["/victoire premier devis accepté"],
  },
  {
    name: "energie", aliases: ["énergie"], group: "Saisir", icon: "activity",
    summary: "L'énergie du jour, de 1 (épuisé) à 5 (au top)",
    syntax: "/energie <1 à 5>",
    params: [{ token: "<1 à 5>", desc: "1 épuisé, 2 fatigué, 3 moyen, 4 en forme, 5 au top" }],
    examples: ["/energie 4"],
  },
  {
    name: "depense", aliases: ["dépense"], group: "Saisir", icon: "wallet",
    summary: "Noter une dépense (onglet Finance)",
    syntax: "/depense <montant> [libellé] [#catégorie] [@date]",
    params: [
      { token: "<montant>", desc: "12, 12,50, 12,50€" },
      { token: "[libellé]", desc: "ce que c'était, ex. courses Carrefour" },
      { token: "#catégorie", prefix: "#", desc: "catégorie de dépense (créée si besoin, _ = espace)" },
      { ...DATE, desc: "@hier, @avant-hier, @lundi (le dernier), @28/11 (sinon aujourd'hui)" },
    ],
    examples: ["/depense 12,50 courses #Alimentation", "/depense 9,90 ciné #Loisirs @hier"],
  },
  {
    name: "revenu", group: "Saisir", icon: "arrow-down-left",
    summary: "Noter un revenu ponctuel (onglet Finance)",
    syntax: "/revenu <montant> [libellé] [#catégorie] [@date]",
    params: [
      { token: "<montant>", desc: "ex. 150 ou 49,90€" },
      { token: "[libellé]", desc: "d'où il vient, ex. vente Vinted" },
      { token: "#catégorie", prefix: "#", desc: "catégorie de revenu (créée si besoin)" },
      { ...DATE, desc: "@hier, @lundi (le dernier), @28/11 (sinon aujourd'hui)" },
    ],
    examples: ["/revenu 35 vente Vinted", "/revenu 150 #Aides_et_bourses @lundi"],
  },
  {
    name: "virement", group: "Saisir", icon: "arrow-left-right",
    summary: "Noter un virement effectué (épargne, autre compte)",
    syntax: "/virement <montant> [vers] [@date]",
    params: [
      { token: "<montant>", desc: "ex. 200" },
      { token: "[vers]", desc: "destination, ex. Livret A" },
      { ...DATE, desc: "@hier, @lundi (le dernier), @28/11 (sinon aujourd'hui)" },
    ],
    examples: ["/virement 200 Livret A", "/virement 50 compte commun @hier"],
  },
  {
    name: "note", group: "Organiser", icon: "notebook-pen", bare: true,
    summary: "Créer une note (ou ouvrir les notes sans argument)",
    syntax: "/note [titre] [#catégorie]",
    params: [{ token: "[titre]", desc: "titre de la note" }, { token: "#catégorie", prefix: "#", desc: "catégorie de notes (dossier)" }],
    examples: ["/note Révisions réseau #Cours", "/note"],
  },
  {
    name: "cat", group: "Saisir", icon: "folder-plus", bare: false,
    summary: "Créer une catégorie d'habitude",
    syntax: "/cat <nom> [icone:nom] [champ:type …]",
    params: [
      { token: "<nom>", desc: "nom de la catégorie (devient la commande /nom)" },
      { token: "[icone:nom]", desc: "icône Lucide (lucide.dev), ex. icone:book-open, icone:music, icone:dumbbell" },
      { token: "champ:type", desc: "types : texte, distance, durée, euros, nombre" },
    ],
    examples: ["/cat lecture icone:book-open livre:texte pages:nombre durée:durée"],
  },
  {
    name: "bilan", group: "Outils", icon: "chart-column", bare: true,
    summary: "Bilan IA de la semaine ou du mois (enregistré dans Notes)",
    syntax: "/bilan [-1] · /bilan mois [-1 | novembre]",
    params: [
      { token: "[-1]", desc: "-1 = semaine dernière (sinon semaine en cours)" },
      { token: "mois", desc: "bilan du mois : argent, factures, heures, taux horaire, objectifs, habitudes, journal" },
    ],
    examples: ["/bilan", "/bilan -1", "/bilan mois", "/bilan mois -1", "/bilan novembre"],
  },
  {
    name: "claude", group: "Outils", icon: "square-terminal", bare: true,
    summary: "Ouvrir Claude Code dans un terminal",
    syntax: "/claude [dossier]",
    params: [{ token: "[dossier]", desc: "dossier de travail (~/projets par défaut)" }],
    examples: ["/claude ~/projets/lifeos"],
  },
  {
    name: "help", aliases: ["aide"], group: "Outils", icon: "circle-question-mark", bare: true,
    summary: "Afficher l'aide des commandes",
    syntax: "/help [commande]",
    params: [{ token: "[commande]", desc: "détail d'une commande, ex. /help tache" }],
    examples: ["/help", "/help rdv"],
  },
];

const FIELD_HINT: Record<FieldDef["type"], string> = {
  text: "texte",
  distance: "5km, 500m",
  duration: "28min, 1h20",
  money: "18€, 18,50€",
  number: "nombre",
};

/** `/sport [activité] [distance] [durée]` from the category fields. */
export function categoryCommand(c: Category, subs: { name: string }[] = []): CommandDef {
  const fields = c.schema.fields;
  const params: ParamDef[] = [];
  if (subs.length) params.push({ token: `[${subs.map((s) => s.name.toLowerCase()).join(" | ")}]`, desc: "sous-habitude (sinon l'habitude elle-même)" });
  params.push(...fields.map((f) => ({
    token: `[${f.label.toLowerCase()}]`,
    desc: f.type === "number" && f.unit ? `ex. 30${f.unit}` : f.type === "text" ? (f.take === "word" ? "un mot" : "texte") : `ex. ${FIELD_HINT[f.type]}`,
  })));
  if (!fields.some((f) => f.key === "note")) params.push({ token: "[note]", desc: "le reste du texte" });
  const sample = fields
    .map((f) => (f.type === "text" ? "…" : f.type === "number" && f.unit ? `3${f.unit}` : FIELD_HINT[f.type].split(",")[0]))
    .join(" ");
  return {
    name: c.slug,
    group: "Saisir",
    icon: categoryIcon(c.icon),
    color: c.color,
    summary: `${c.name} +1 (habitude)`,
    syntax: `/${c.slug} ${params.map((p) => p.token).join(" ")}`,
    params,
    examples: subs.length ? [`/${c.slug} ${subs[0].name.toLowerCase()}`, `/${slugify(subs[0].name)}`]
      : c.slug === "sport" ? ["/sport course 5km 28min"]
      : c.slug === "commande" ? ["/commande ubereats 18,50€"]
      : c.slug === "devoirs" ? ["/devoirs maths 45min exercices p.12"]
      : c.slug === "cuisine" ? ["/cuisine pâtes carbo"]
      : [`/${c.slug} ${sample}`.trim()],
  };
}

export function allCommands(categories: Category[], subs: { id: string; habitId: string; name: string }[] = []): CommandDef[] {
  const habits = categories.filter((c) => !c.isSystem);
  const own = habits.map((c) => categoryCommand(c, subs.filter((s) => s.habitId === c.id)));
  // Each sub-habit is a command too: /salle → Sport › Salle +1 (unless the name is taken).
  const taken = new Set([...own, ...BUILTIN_COMMANDS].flatMap((c) => [c.name, ...(c.aliases ?? [])].map((n) => slugify(n))));
  const subCmds: CommandDef[] = [];
  for (const s of subs) {
    const habit = habits.find((h) => h.id === s.habitId);
    const name = slugify(s.name);
    if (!habit || !name || taken.has(name)) continue;
    taken.add(name);
    subCmds.push({
      name, group: "Saisir", icon: categoryIcon(habit.icon), color: habit.color,
      summary: `${habit.name} › ${s.name} +1`, syntax: `/${name} [détails]`,
      params: [{ token: "[détails]", desc: `comme /${habit.slug} (durée, distance…), optionnel` }],
      examples: [`/${name}`], bare: true,
    });
  }
  return [...own, ...subCmds, ...BUILTIN_COMMANDS];
}

const norm = (s: string) => slugify(s);

/** Commands whose name/alias starts with the query first, then those containing it. */
export function matchCommands(query: string, commands: CommandDef[]): CommandDef[] {
  const q = norm(query);
  if (!q) return commands;
  const names = (c: CommandDef) => [c.name, ...(c.aliases ?? [])].map(norm);
  const starts = commands.filter((c) => names(c).some((n) => n.startsWith(q)));
  // Inside the name, or (3+ letters) in the description: "/agenda" finds /rdv.
  const contains = commands.filter((c) => !starts.includes(c)
    && (names(c).some((n) => n.includes(q)) || (q.length >= 3 && norm(c.summary).includes(q))));
  return [...starts, ...contains];
}

export function findCommand(name: string, commands: CommandDef[]): CommandDef | undefined {
  const n = norm(name);
  return commands.find((c) => norm(c.name) === n || (c.aliases ?? []).some((a) => norm(a) === n));
}

// ------------------------------------------------------------- input context

export type InputContext =
  | { kind: "none" }
  | { kind: "command"; query: string }
  | { kind: "params"; command: string; token: string; tokenStart: number };

/** Where the cursor is: typing the command name, or a parameter (last word). */
export function inputContext(input: string): InputContext {
  if (!input.startsWith("/")) return { kind: "none" };
  const space = input.search(/\s/);
  if (space === -1) return { kind: "command", query: input.slice(1) };
  const command = input.slice(1, space);
  const lastSpace = Math.max(input.lastIndexOf(" "), input.lastIndexOf("\t"));
  return { kind: "params", command, token: input.slice(lastSpace + 1), tokenStart: lastSpace + 1 };
}

/** Replace the word being typed (`tokenStart` → end) by `text` and add a space. */
export function applyToken(input: string, tokenStart: number, text: string): string {
  return `${input.slice(0, tokenStart)}${text} `;
}

export interface Suggestion {
  insert: string;
  label: string;
  hint?: string;
}

const DATE_WORDS: Suggestion[] = [
  { insert: "@auj", label: "@auj", hint: "aujourd'hui" },
  { insert: "@demain", label: "@demain" },
  { insert: "@après-demain", label: "@après-demain" },
  ...["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"].map((d) => ({ insert: `@${d}`, label: `@${d}`, hint: "le prochain" })),
];

const PRIORITY_WORDS: Suggestion[] = [
  { insert: "!haute", label: "!haute", hint: "priorité haute" },
  { insert: "!moyenne", label: "!moyenne", hint: "priorité moyenne" },
  { insert: "!basse", label: "!basse", hint: "priorité basse" },
];

/** Suggestions for the word being typed (`@`, `#`, `!`). */
export function tokenSuggestions(
  command: CommandDef | undefined,
  token: string,
  data: { taskCategories: string[]; noteFolders: string[]; projects?: { slug: string; name: string }[]; financeCategories?: string[] },
): Suggestion[] {
  if (!command || !token) return [];
  const prefix = token[0];
  if (!command.params.some((p) => p.prefix === prefix)) return [];
  const typed = norm(token.slice(1));
  const keep = (list: Suggestion[]) => list.filter((s) => norm(s.insert.slice(1)).startsWith(typed) && s.insert !== token);
  if (prefix === "@") return keep(DATE_WORDS);
  if (prefix === "!") return keep(PRIORITY_WORDS);
  if (prefix === "+") {
    return keep((data.projects ?? []).map((p) => ({ insert: `+${p.slug}`, label: `+${p.slug}`, hint: p.name })));
  }
  if (prefix === "#") {
    const names = command.name === "note" ? data.noteFolders
      : command.name === "depense" || command.name === "revenu" ? data.financeCategories ?? []
      : data.taskCategories;
    return keep(names.map((n) => ({ insert: `#${n.replace(/ /g, "_")}`, label: `#${n}` })));
  }
  return [];
}
