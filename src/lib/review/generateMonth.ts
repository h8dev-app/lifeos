/** Monthly review: collect the month's figures, ask the AI for the text, save a note (Notes › Bilans). */
import { app } from "../app.svelte";
import { getProvider } from "../ai/registry";
import { listEntriesBetween } from "../db/entries";
import { listRecurring, listTxns } from "../db/finance";
import { listIdeas } from "../db/ideas";
import { listJournal } from "../db/journal";
import { noteFileExists, upsertNoteFile, type NoteMeta } from "../db/notes";
import { listDocs } from "../db/pro";
import { listSessions } from "../db/sessions";
import { listTasksDoneBetween } from "../db/tasks";
import { today as dayOf } from "../dates";
import { monthItems, summarize } from "../finance/finance";
import { isMoneyGoal, unitOf } from "../goals/describe";
import { formatGoalValue, goalPace, STATUS_LABELS } from "../goals/goals";
import { loadGoals } from "../goals/values";
import { insights } from "../journal/journal";
import { linkMap } from "../links/index";
import { cashedBetween } from "../pro/pro";
import { hourlyRate, minutesOn, totalsByTarget } from "../work/sessions";
import { monthFileName, monthKey, monthOfDate, monthRange, monthUserPrompt, MONTH_SYSTEM_PROMPT, previousMonth, renderMonthNote, type Month, type MonthStats } from "./month";

const startIso = (day: string) => { const [y, m, d] = day.split("-").map(Number); return new Date(y, m - 1, d).toISOString(); };

async function collect(m: Month): Promise<MonthStats> {
  const { from, to } = monthRange(m);
  const fromIso = startIso(from);
  const toIso = new Date(m.year, m.month, 1).toISOString();
  const t = dayOf();
  const end = to < t ? to : t;
  const [txns, rec, docs, sessions, entries, done, journal, ideas, items, goalsData] = await Promise.all([
    listTxns(), listRecurring(), listDocs(), listSessions(fromIso), listEntriesBetween(fromIso, toIso), listTasksDoneBetween(fromIso, toIso),
    listJournal(from), listIdeas(), linkMap(),
    loadGoals(end, { categories: app.categories, subs: app.habitSubs, projects: app.projects }),
  ]);

  const money = summarize(monthItems(monthKey(m), txns, rec, t).filter((x) => !x.upcoming));

  const inMonth = (day: string) => day >= from && day <= to;
  const invoices = docs.filter((d) => d.kind === "invoice" && (d.status === "sent" || d.status === "paid") && inMonth(d.issuedOn));
  const quotes = docs.filter((d) => d.kind === "quote" && d.status !== "draft" && inMonth(d.issuedOn));
  const accepted = quotes.filter((q) => q.status === "accepted");
  const pro = docs.length ? {
    cashed: cashedBetween(docs, from, to),
    invoiced: invoices.reduce((s, d) => s + d.amountCents, 0), invoices: invoices.length,
    quotesSent: quotes.length, quotesAccepted: accepted.length, acceptedAmount: accepted.reduce((s, d) => s + d.amountCents, 0),
  } : null;

  // Time: sessions of the month, the 5 targets with the most time, their hourly rate (all time).
  const now = Date.now();
  // Sessions of the month, a minute or more (a start stopped at once does not count).
  const monthSessions = sessions.filter((s) => s.startedAt < toIso && (s.endedAt ? Date.parse(s.endedAt) : now) - Date.parse(s.startedAt) >= 60_000);
  const all = await listSessions();
  const paidFor = (kind: string | null, id: string | null) => docs
    .filter((d) => d.kind === "invoice" && d.status === "paid" && ((kind === "row" && d.rowId === id) || (kind === "project" && d.projectId === id)))
    .reduce((s, d) => s + d.amountCents, 0);
  const totals = totalsByTarget(monthSessions, fromIso, toIso, now);
  const time = {
    minutes: totals.reduce((s, x) => s + x.minutes, 0),
    sessions: monthSessions.length,
    top: totals.slice(0, 5).map((x) => {
      const s = x.session;
      const title = (s.targetKind && s.targetId ? items.get(`${s.targetKind}:${s.targetId}`)?.title : null) ?? (s.label || "Sans sujet");
      const rate = s.targetKind && s.targetId ? hourlyRate(paidFor(s.targetKind, s.targetId), minutesOn(all, s.targetKind, s.targetId, now)) : null;
      return { title, minutes: x.minutes, rate };
    }),
  };

  const { goals, values, ctx } = goalsData;
  const goalList = goals.filter((g) => !g.parentId).map((g) => {
    const v = values[g.id] ?? 0;
    const p = goalPace(g, v, end);
    const money = isMoneyGoal(g.metric, ctx);
    const unit = unitOf(g.metric, ctx);
    return { name: g.name, value: formatGoalValue(v, money, unit), target: formatGoalValue(g.target, money, unit), status: STATUS_LABELS[p.status], pct: p.pct };
  });

  const habits = app.categories.filter((c) => !c.isSystem)
    .map((c) => ({ name: c.name, count: entries.filter((e) => e.categoryId === c.id).length }))
    .filter((h) => h.count > 0).sort((a, b) => b.count - a.count);

  const days = journal.filter((d) => d.day <= to);
  const energies = days.map((d) => d.energy).filter((e): e is number => e !== null);
  const factors = [
    ...app.categories.filter((c) => !c.isSystem).map((c) => ({ what: c.name, days: new Set(entries.filter((e) => e.categoryId === c.id).map((e) => dayOf(new Date(e.occurredAt)))) })),
    { what: "une séance de travail", days: new Set(monthSessions.map((s) => dayOf(new Date(s.startedAt)))) },
  ];
  const fr = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
  const journalStats = {
    days: days.filter((d) => d.intention.trim() || d.win.trim() || d.energy !== null).length,
    energy: energies.length ? Math.round((energies.reduce((a, b) => a + b, 0) / energies.length) * 10) / 10 : null,
    wins: days.map((d) => d.win.trim()).filter(Boolean).slice(0, 8),
    insights: insights(days, factors).slice(0, 3).map((i) => `Les jours avec ${i.what} : énergie ${fr(i.with)} contre ${fr(i.without)} sans`),
  };
  const newIdeas = ideas.filter((i) => i.createdAt >= fromIso && i.createdAt < toIso);

  return {
    month: m, partial: t <= to, money: { income: money.income, expense: money.expense, balance: money.balance }, pro, time,
    goals: goalList, habits, tasks: { done: done.length, titles: done }, journal: journalStats,
    ideas: { added: newIdeas.length, adopted: newIdeas.filter((i) => i.status === "adopted").length },
  };
}

export type MonthResult = { note: NoteMeta; ai: boolean; reason?: string };

export async function generateMonthReview(m: Month): Promise<MonthResult> {
  const stats = await collect(m);
  const provider = getProvider(app.settings);
  let aiText: string | null = null;
  let reason: string | undefined;
  const status = await provider.status();
  if (status.ok) {
    try {
      aiText = await provider.write(MONTH_SYSTEM_PROMPT, monthUserPrompt(stats));
    } catch (e) {
      reason = e instanceof Error ? e.message : String(e);
    }
  } else reason = status.reason;
  const note = await upsertNoteFile(monthFileName(m), renderMonthNote(stats, aiText, provider.label, new Date()));
  return { note, ai: aiText !== null, reason };
}

/** Last month's review is still to write (the first 7 days of a month). */
export async function autoMonthDue(now = new Date()): Promise<boolean> {
  return now.getDate() <= 7 && !(await noteFileExists(monthFileName(previousMonth(monthOfDate(now)))));
}

export async function autoMonthIfDue(): Promise<MonthResult | null> {
  if (!(await autoMonthDue())) return null;
  return generateMonthReview(previousMonth(monthOfDate(new Date())));
}
