<script lang="ts">
  import { onMount } from "svelte";
  import Icon from "./Icon.svelte";
  import ExamDialog from "./ExamDialog.svelte";
  import { guard, say } from "../lib/app.svelte";
  import { addExam, deleteExam, listExams, listFiled, listSections, updateExam, type ExamInput } from "../lib/db/binder";
  import { listNotes } from "../lib/db/notes";
  import { countdown, sortExams, type BinderNote, type BinderSection, type Exam } from "../lib/projects/binder";
  import type { Project } from "../lib/projects/projects";
  import { formatDay, today } from "../lib/dates";

  // Exams of a project: subject (binder divider), linked course notes,
  // countdown; "Réviser" opens the binder on the linked pages.
  let { project, onrevise, onchange }: {
    project: Project;
    onrevise: (exam: Exam) => void;
    onchange?: () => void;
  } = $props();

  let exams = $state<Exam[]>([]);
  let sections = $state<BinderSection[]>([]);
  let notes = $state<BinderNote[]>([]);
  let dialog = $state<{ exam: Exam | null } | null>(null);

  async function load() {
    const [ex, secs, filed, all] = await Promise.all([listExams(project.id), listSections(project.id), listFiled(project.id), listNotes()]);
    exams = ex;
    sections = secs;
    notes = all
      .filter((n) => (project.notesFolder && n.folder === project.notesFolder) || filed.has(n.id))
      .map((n) => ({ id: n.id, title: n.title, sectionId: filed.get(n.id)?.sectionId ?? null, position: filed.get(n.id)?.position ?? 0 }));
  }
  onMount(() => { guard(load); });

  const run = async (action: () => Promise<unknown>) => {
    await guard(async () => { await action(); await load(); onchange?.(); });
  };

  const sorted = $derived(sortExams(exams, today()));
  const sectionOf = (id: string | null) => sections.find((s) => s.id === id);
  const noteTitle = (id: string) => notes.find((n) => n.id === id)?.title ?? "?";

  async function save(input: ExamInput) {
    const e = dialog?.exam;
    dialog = null;
    await run(() => (e ? updateExam(e.id, input) : addExam(project.id, input)));
    say(e ? "Examen enregistré." : `Examen « ${input.title} » ajouté.`, "ok");
  }

  async function remove() {
    const e = dialog?.exam;
    dialog = null;
    if (e) await run(() => deleteExam(e.id));
  }

  /** Urgency colour of the countdown. */
  const urgency = (day: string) => {
    const days = Math.round((Date.parse(`${day}T12:00:00`) - Date.parse(`${today()}T12:00:00`)) / 86_400_000);
    return days <= 3 ? "hot" : days <= 10 ? "warm" : "";
  };
</script>

<div class="head">
  <p class="summary"><strong>{sorted.upcoming.length}</strong> à venir{sorted.upcoming[0] ? ` · prochain ${countdown(sorted.upcoming[0].day, today())}` : ""}</p>
  <span class="grow"></span>
  <button class="primary" onclick={() => (dialog = { exam: null })}><Icon name="plus" size={14} /> Examen</button>
</div>

{#if exams.length === 0}
  <div class="empty">
    <Icon name="graduation-cap" size={28} />
    <p>Ajoute tes examens : date, matière, et les cours du classeur à réviser. « Réviser » ouvrira le classeur sur ces pages.</p>
  </div>
{/if}

<div class="list">
  {#each sorted.upcoming as e, i (e.id)}
    {@const s = sectionOf(e.sectionId)}
    <article class="exam anim-rise" style:animation-delay="{i * 40}ms" style:--c={s?.color ?? "var(--accent)"}>
      <div class="when {urgency(e.day)}">
        <span class="cd">{countdown(e.day, today())}</span>
        <span class="date">{formatDay(e.day)}{e.time ? ` · ${e.time}` : ""}</span>
      </div>
      <div class="body">
        <button class="title" onclick={() => (dialog = { exam: e })}>{e.title}</button>
        <p class="meta">
          {#if s}<span class="subject"><i></i>{s.name}</span>{/if}
          {#if e.details}<span class="muted">{e.details}</span>{/if}
        </p>
        {#if e.noteIds.length}
          <p class="pages">{#each e.noteIds.slice(0, 6) as id (id)}<span>{noteTitle(id)}</span>{/each}{#if e.noteIds.length > 6}<span>+{e.noteIds.length - 6}</span>{/if}</p>
        {:else}
          <p class="muted small">Aucun cours lié. <button class="link" onclick={() => (dialog = { exam: e })}>Lier des cours</button></p>
        {/if}
      </div>
      <button class="revise" disabled={!e.noteIds.length} onclick={() => onrevise(e)} title="Ouvrir le classeur sur les cours liés">
        <Icon name="book-open" size={15} /> Réviser
      </button>
    </article>
  {/each}
</div>

{#if sorted.past.length}
  <h4>Passés</h4>
  <div class="list past">
    {#each sorted.past as e (e.id)}
      {@const s = sectionOf(e.sectionId)}
      <button class="past-row" onclick={() => (dialog = { exam: e })}>
        <span class="date">{formatDay(e.day)}</span>
        <span class="pt">{e.title}</span>
        {#if s}<span class="subject" style:--c={s.color}><i></i>{s.name}</span>{/if}
        <span class="grade">{e.grade ?? "note ?"}</span>
      </button>
    {/each}
  </div>
{/if}

{#if dialog}
  <ExamDialog exam={dialog.exam} {sections} {notes} onsave={save} ondelete={dialog.exam ? remove : undefined} oncancel={() => (dialog = null)} />
{/if}

<style>
  .head { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }
  .grow { flex: 1; }
  .summary { margin: 0; font-size: 14px; color: var(--text-muted); }
  .summary strong { color: var(--text); }
  .muted { color: var(--text-muted); }
  .small { font-size: 12px; }
  button { font: inherit; cursor: pointer; }
  .primary { display: inline-flex; align-items: center; gap: 6px; padding: 7px 14px; border-radius: 8px; border: none; background: var(--accent); color: var(--on-accent); font-weight: 600; font-size: 14px; }
  .empty { display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 40px; color: var(--text-muted); text-align: center; }
  .empty p { max-width: 480px; }
  .list { display: flex; flex-direction: column; gap: 10px; }
  .exam {
    display: grid; grid-template-columns: 130px 1fr auto; gap: 16px; align-items: center; padding: 14px 16px; border-radius: 12px;
    background: var(--surface); border: 1px solid var(--border); border-left: 4px solid var(--c);
  }
  .when { display: flex; flex-direction: column; gap: 2px; }
  .cd { font-size: 18px; font-weight: 700; }
  .when.warm .cd { color: var(--warn); }
  .when.hot .cd { color: var(--error); }
  .date { font-size: 12px; color: var(--text-muted); }
  .body { min-width: 0; display: flex; flex-direction: column; gap: 5px; }
  .title { align-self: flex-start; background: none; border: none; padding: 0; color: var(--text); font-size: 16px; font-weight: 600; text-align: left; }
  .title:hover { color: var(--accent); }
  .meta { display: flex; flex-wrap: wrap; gap: 12px; margin: 0; font-size: 13px; }
  .subject { display: inline-flex; align-items: center; gap: 6px; }
  .subject i { width: 9px; height: 9px; border-radius: 3px; background: var(--c); }
  .pages { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; }
  .pages span { padding: 2px 9px; border-radius: 999px; font-size: 12px; background: var(--surface-strong); color: var(--text-muted); }
  .link { background: none; border: none; padding: 0; color: var(--accent); font-size: 12px; }
  .revise {
    display: inline-flex; align-items: center; gap: 7px; padding: 8px 14px; border-radius: 9px;
    background: var(--accent-soft); border: 1px solid color-mix(in srgb, var(--accent) 40%, transparent); color: var(--text); font-weight: 600;
  }
  .revise:disabled { opacity: 0.35; cursor: default; }
  h4 { margin: 22px 0 8px; font-size: 13px; color: var(--text-muted); }
  .past-row {
    display: grid; grid-template-columns: 120px 1fr auto auto; gap: 14px; align-items: center; padding: 10px 14px; border-radius: 10px;
    background: var(--surface); border: 1px solid var(--border); color: var(--text-muted); text-align: left;
  }
  .past-row .pt { color: var(--text); }
  .grade { font: 600 14px var(--mono); color: var(--text); }
</style>
