/**
 * Monthly review: money (Finance and the quotes / invoices of Pro), time
 * (work sessions, hourly rate), goals, habits, tasks, journal (energy,
 * wins). The numbers are written by LifeOS; the AI only writes the text
 * around them. Pure, tested.
 */
import { formatEuros } from "../finance/finance";

export interface Month {
  year: number;
  /** 1..12 */
  month: number;
}

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const pad = (n: number) => String(n).padStart(2, "0");

export const monthOfDate = (d: Date): Month => ({ year: d.getFullYear(), month: d.getMonth() + 1 });
export const previousMonth = (m: Month): Month => (m.month === 1 ? { year: m.year - 1, month: 12 } : { year: m.year, month: m.month - 1 });
export const monthName = (m: Month) => `${MONTHS[m.month - 1]} ${m.year}`;
export const monthKey = (m: Month) => `${m.year}-${pad(m.month)}`;
export const monthRange = (m: Month) => ({ from: `${monthKey(m)}-01`, to: `${monthKey(m)}-${pad(new Date(m.year, m.month, 0).getDate())}` });
export const monthFileName = (m: Month) => `bilan-${monthKey(m)}.md`;

const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

/**
 * `/bilan mois` → this month; `mois -1`, `mois dernier` → last month;
 * `novembre` (this year, or last year when still to come), `11/2026`.
 * Null when the words are not a month.
 */
export function monthFromArgs(args: string, now = new Date()): Month | null {
  const a = fold(args).replace(/^mois\s*/, "");
  const current = monthOfDate(now);
  if (!a) return current;
  if (["-1", "dernier", "precedent", "passe"].includes(a)) return previousMonth(current);
  const i = MONTHS.map(fold).indexOf(a);
  if (i >= 0) return { year: i + 1 > current.month ? current.year - 1 : current.year, month: i + 1 };
  const m = a.match(/^(\d{1,2})[/-](\d{4})$/);
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 12) return { year: Number(m[2]), month: Number(m[1]) };
  return null;
}

/** Is it a monthly review ("/bilan mois…", "/bilan novembre")? */
export const isMonthArgs = (args: string) => /^mois\b/.test(fold(args)) || MONTHS.map(fold).includes(fold(args)) || /^\d{1,2}[/-]\d{4}$/.test(fold(args));

export interface MonthStats {
  month: Month;
  /** The month is not over yet. */
  partial: boolean;
  money: { income: number; expense: number; balance: number };
  pro: { cashed: number; invoiced: number; invoices: number; quotesSent: number; quotesAccepted: number; acceptedAmount: number } | null;
  time: { minutes: number; sessions: number; top: { title: string; minutes: number; rate: number | null }[] };
  goals: { name: string; value: string; target: string; status: string; pct: number }[];
  habits: { name: string; count: number }[];
  tasks: { done: number; titles: string[] };
  journal: { days: number; energy: number | null; wins: string[]; insights: string[] };
  ideas: { added: number; adopted: number };
}

const hours = (minutes: number) => {
  const m = Math.round(minutes);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${pad(m % 60)}` : ""}`;
};
const eur = (c: number) => formatEuros(c, true);
const fr1 = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

/** The figures of the month, in Markdown. */
export function renderMonthStats(s: MonthStats): string {
  const out: string[] = ["## Les chiffres", ""];
  out.push("### Argent", "");
  out.push(`- Revenus : **${eur(s.money.income)}** · dépenses : ${eur(s.money.expense)} · solde : **${eur(s.money.balance)}**`);
  if (s.pro) {
    out.push(`- Encaissé (factures payées) : **${eur(s.pro.cashed)}** · facturé : ${eur(s.pro.invoiced)} (${s.pro.invoices} facture${s.pro.invoices > 1 ? "s" : ""})`);
    if (s.pro.quotesSent || s.pro.quotesAccepted) out.push(`- Devis envoyés : ${s.pro.quotesSent} · acceptés : ${s.pro.quotesAccepted}${s.pro.acceptedAmount ? ` (${eur(s.pro.acceptedAmount)})` : ""}`);
  }
  out.push("", "### Temps de travail", "");
  if (s.time.sessions) {
    out.push(`- **${hours(s.time.minutes)}** en ${s.time.sessions} séance${s.time.sessions > 1 ? "s" : ""}`);
    for (const t of s.time.top) out.push(`- ${t.title} : ${hours(t.minutes)}${t.rate ? ` · ${eur(t.rate)}/h` : ""}`);
  } else out.push("- Aucune séance de travail notée.");
  if (s.goals.length) {
    out.push("", "### Objectifs", "");
    for (const g of s.goals) out.push(`- ${g.name} : **${g.value}** / ${g.target} (${g.pct} %, ${g.status.toLowerCase()})`);
  }
  out.push("", "### Habitudes et tâches", "");
  if (s.habits.length) out.push(`- ${s.habits.map((h) => `${h.name} : ${h.count}`).join(" · ")}`);
  else out.push("- Aucune habitude notée.");
  out.push(`- Tâches faites : **${s.tasks.done}**`);
  if (s.journal.days || s.ideas.added) {
    out.push("", "### Journal", "");
    if (s.journal.days) out.push(`- ${s.journal.days} jour${s.journal.days > 1 ? "s" : ""} notés${s.journal.energy !== null ? ` · énergie moyenne **${fr1(s.journal.energy)}** / 5` : ""}`);
    for (const i of s.journal.insights) out.push(`- ${i}`);
    if (s.journal.wins.length) out.push(`- Victoires : ${s.journal.wins.map((w) => `« ${w} »`).join(", ")}`);
    if (s.ideas.added) out.push(`- Idées notées : ${s.ideas.added}${s.ideas.adopted ? ` (dont ${s.ideas.adopted} adoptée${s.ideas.adopted > 1 ? "s" : ""})` : ""}`);
  }
  return out.join("\n");
}

export const MONTH_SYSTEM_PROMPT = `Tu es un coach bienveillant, direct et concret. Tu écris le bilan du mois d'une personne qui se prend en main et développe son activité (micro-entreprise), à partir de ses chiffres.

Format (Markdown, en français, tutoiement, 300 mots maximum) :
## En bref
2 ou 3 phrases.
## Ce qui a marché
2 à 4 puces.
## À ajuster
1 à 3 puces, sans culpabiliser.
## Pour le mois prochain
3 objectifs précis et mesurables, en cases à cocher (- [ ] …).

Règles :
- Utilise uniquement les chiffres fournis, tels quels. N'invente rien, ne calcule rien toi-même.
- Si une partie est vide (pas de séances, pas de factures), n'en parle pas ou suggère simplement de commencer.
- Pas de titre de niveau 1, rien en dehors de ces sections.`;

export function monthUserPrompt(s: MonthStats): string {
  return [`Bilan de ${monthName(s.month)}${s.partial ? " (mois en cours, jusqu'à aujourd'hui)" : ""}.`, "", renderMonthStats(s),
    s.tasks.titles.length ? `\nQuelques tâches faites : ${s.tasks.titles.slice(0, 12).join(" ; ")}` : ""].join("\n");
}

/** The whole note. `aiText` null when the AI was not available. */
export function renderMonthNote(s: MonthStats, aiText: string | null, generatedBy: string, now: Date): string {
  const when = now.toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" });
  const name = monthName(s.month);
  const body = aiText?.trim()
    ? aiText.trim().replace(/^#\s.*\n+/, "")
    : "_Pas de texte IA (fournisseur indisponible) : les chiffres sont là. Relance `/bilan mois` plus tard pour le texte._";
  return [
    `# Bilan de ${name}${s.partial ? " (en cours)" : ""}`,
    "",
    `_Généré le ${when}${aiText ? ` par ${generatedBy}` : ""}. Les chiffres sont calculés par LifeOS, le texte par l'IA._`,
    "",
    body,
    "",
    "---",
    "",
    renderMonthStats(s),
    "",
  ].join("\n");
}
