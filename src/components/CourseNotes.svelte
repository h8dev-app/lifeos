<script lang="ts">
  import { focusOnMount } from "../lib/ui/focus";
  import { onMount } from "svelte";
  import Icon from "./Icon.svelte";
  import Select from "./Select.svelte";
  import { app, guard, reloadNoteFolders, say } from "../lib/app.svelte";
  import {
    addSection, deleteSection, fileNotes, linkNotesToExam, listExams, listFiled, listSections, updateSection,
  } from "../lib/db/binder";
  import { createFolder, createNote, listNotes, type NoteMeta } from "../lib/db/notes";
  import { setProjectNotesFolder } from "../lib/db/projects";
  import { countdown, examsOfNote, SECTION_COLORS, type BinderSection, type Exam } from "../lib/projects/binder";
  import type { Project } from "../lib/projects/projects";
  import { formatWhen } from "../lib/clock";
  import { today } from "../lib/dates";

  // Course notes of a project, as a list: a category per subject, linked
  // exams shown on each note. `revise` = an exam's notes only.
  let { project, revise = null, reviseTitle = "", onclearrevise, onchange }: {
    project: Project;
    revise?: string[] | null;
    reviseTitle?: string;
    onclearrevise?: () => void;
    onchange?: () => void;
  } = $props();

  type CourseNote = NoteMeta & { sectionId: string | null };
  let notes = $state<CourseNote[]>([]);
  let sections = $state<BinderSection[]>([]);
  let exams = $state<Exam[]>([]);

  async function load() {
    const [secs, filed, all, ex] = await Promise.all([listSections(project.id), listFiled(project.id), listNotes(), listExams(project.id)]);
    sections = secs;
    exams = ex;
    const known = new Set(secs.map((s) => s.id));
    notes = all
      .filter((n) => (project.notesFolder && n.folder === project.notesFolder) || filed.has(n.id))
      .map((n) => {
        const sid = filed.get(n.id)?.sectionId ?? null;
        return { ...n, sectionId: sid && known.has(sid) ? sid : null };
      });
  }
  onMount(() => { guard(load); });

  const run = async (action: () => Promise<unknown>) => {
    await guard(async () => { await action(); await load(); onchange?.(); });
  };

  // ------------------------------------------------------------ categories
  const ALL = "__all__";
  const NONE = "__none__";
  let filter = $state(ALL);
  const sectionOf = (id: string | null) => sections.find((s) => s.id === id);
  const count = (id: string | null) => notes.filter((n) => n.sectionId === id).length;
  const shown = $derived(
    (revise ? notes.filter((n) => revise!.includes(n.id)) : notes)
      .filter((n) => (filter === ALL ? true : filter === NONE ? !n.sectionId : n.sectionId === filter))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  );

  let newCategory = $state("");
  async function createCategory(e: SubmitEvent) {
    e.preventDefault();
    const name = newCategory.trim();
    if (!name) return;
    newCategory = "";
    await run(() => addSection(project.id, name));
  }

  let renaming = $state<string | null>(null);
  let renameValue = $state("");
  let confirmDel = $state<string | null>(null);
  async function saveRename(s: BinderSection) {
    const name = renameValue.trim();
    renaming = null;
    if (name && name !== s.name) await run(() => updateSection(s.id, name, s.color));
  }
  const nextColor = (c: string) => SECTION_COLORS[(SECTION_COLORS.indexOf(c) + 1) % SECTION_COLORS.length];

  // ------------------------------------------------------------ notes
  let newTitle = $state("");
  let newSection = $state("");

  async function ensureFolder(): Promise<string> {
    if (project.notesFolder) return project.notesFolder;
    const folder = await createFolder(project.name);
    await setProjectNotesFolder(project.id, folder);
    await reloadNoteFolders();
    return folder;
  }

  async function addNote(e: SubmitEvent) {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    newTitle = "";
    const section = newSection || (filter !== ALL && filter !== NONE ? filter : "");
    await guard(async () => {
      const folder = await ensureFolder();
      const note = await createNote(title, folder);
      if (section) await fileNotes(project.id, [note.id], section);
      openNote(note.id);
    });
  }

  function openNote(id: string) {
    app.openNoteId = id;
    app.view = "notes";
  }

  const setCategory = (ids: string[], sectionId: string) =>
    run(() => fileNotes(project.id, ids, sectionId || null));

  // ------------------------------------------------------------ selection
  let selected = $state<Set<string>>(new Set());
  function toggle(id: string) {
    const s = new Set(selected);
    if (s.has(id)) s.delete(id); else s.add(id);
    selected = s;
  }
  async function bulkCategory(v: string) {
    const ids = [...selected];
    await setCategory(ids, v);
    say(`${ids.length} note${ids.length > 1 ? "s" : ""} : ${sectionOf(v)?.name ?? "sans catégorie"}.`, "ok");
    selected = new Set();
  }
  async function bulkExam(examId: string) {
    const ids = [...selected];
    await run(() => linkNotesToExam(examId, ids));
    say(`${ids.length} note${ids.length > 1 ? "s" : ""} liée${ids.length > 1 ? "s" : ""} à « ${exams.find((x) => x.id === examId)?.title} ».`, "ok");
    selected = new Set();
  }

  const upcoming = $derived(exams.filter((x) => x.day >= today()));
  const CATEGORY_OPTIONS = $derived([{ value: "", label: "Sans catégorie" }, ...sections.map((s) => ({ value: s.id, label: s.name, color: s.color }))]);
</script>

<div class="head">
  <p class="summary"><strong>{notes.length}</strong> note{notes.length > 1 ? "s" : ""} · <strong>{sections.length}</strong> catégorie{sections.length > 1 ? "s" : ""}</p>
  <span class="grow"></span>
  <form class="inline" onsubmit={createCategory}>
    <input bind:value={newCategory} placeholder="Nouvelle catégorie (matière)…" aria-label="Nouvelle catégorie" />
    <button type="submit" disabled={!newCategory.trim()}><Icon name="plus" size={14} /></button>
  </form>
</div>

{#if revise}
  <div class="revise">
    <Icon name="graduation-cap" size={15} />
    <span>À réviser pour <strong>{reviseTitle}</strong> · {shown.length} note{shown.length > 1 ? "s" : ""}</span>
    <button onclick={() => onclearrevise?.()}>Toutes les notes</button>
  </div>
{/if}

<!-- Categories: filter; double-click to rename, dot to recolour, ✕ to remove (notes are kept). -->
<div class="cats">
  <button class="chip" class:on={filter === ALL} onclick={() => (filter = ALL)}>Toutes <span>{notes.length}</span></button>
  {#each sections as s (s.id)}
    {#if renaming === s.id}
      <input class="rename" bind:value={renameValue} use:focusOnMount onblur={() => saveRename(s)}
        onkeydown={(e) => { if (e.key === "Enter") saveRename(s); if (e.key === "Escape") { e.stopPropagation(); renaming = null; } }} />
    {:else}
      <span class="chip-wrap">
        <button class="chip" class:on={filter === s.id} onclick={() => (filter = s.id)}
          ondblclick={() => { renaming = s.id; renameValue = s.name; }} title="Double-clic pour renommer">
          <i role="presentation" style:background={s.color}
            onclick={(e) => { e.stopPropagation(); run(() => updateSection(s.id, s.name, nextColor(s.color))); }}></i>{s.name} <span>{count(s.id)}</span>
        </button>
        {#if filter === s.id}
          {#if confirmDel === s.id}
            <button class="del confirm" onclick={() => { confirmDel = null; filter = ALL; run(() => deleteSection(s.id)); }}>Supprimer ?</button>
          {:else}
            <button class="del" onclick={() => (confirmDel = s.id)} aria-label="Supprimer la catégorie {s.name}" title="Supprimer la catégorie (les notes restent)"><Icon name="x" size={12} /></button>
          {/if}
        {/if}
      </span>
    {/if}
  {/each}
  {#if sections.length}
    <button class="chip" class:on={filter === NONE} onclick={() => (filter = NONE)}>Sans catégorie <span>{count(null)}</span></button>
  {/if}
</div>

{#if selected.size}
  <div class="selbar anim-drop">
    <strong>{selected.size} note{selected.size > 1 ? "s" : ""}</strong>
    <Select label="Catégorie" mode="action" placeholder="Catégorie…" onchange={bulkCategory} options={CATEGORY_OPTIONS} />
    {#if upcoming.length}
      <Select label="Lier à un examen" mode="action" placeholder="Lier à un examen…" onchange={bulkExam}
        options={upcoming.map((x) => ({ value: x.id, label: `${x.title} · ${countdown(x.day, today())}`, color: sectionOf(x.sectionId)?.color }))} />
    {/if}
    <span class="grow"></span>
    <button class="ghost" onclick={() => (selected = new Set())}>Désélectionner</button>
  </div>
{/if}

<div class="cards">
  {#each shown as n (n.id)}
    {@const s = sectionOf(n.sectionId)}
    {@const linked = examsOfNote(exams, n.id)}
    <div class="card" class:sel={selected.has(n.id)} style:--c={s?.color ?? "var(--border)"}>
      <div class="top">
        <input type="checkbox" checked={selected.has(n.id)} onchange={() => toggle(n.id)} aria-label="Sélectionner {n.title}" />
        <button class="title" onclick={() => openNote(n.id)}>{n.title}</button>
      </div>
      {#if n.excerpt}<p class="excerpt">{n.excerpt}</p>{/if}
      {#if linked.length}
        <p class="exams">{#each linked as x (x.id)}<span><Icon name="graduation-cap" size={11} /> {x.title} · {countdown(x.day, today())}</span>{/each}</p>
      {/if}
      <div class="foot">
        <Select label="Catégorie de {n.title}" value={n.sectionId ?? ""} options={CATEGORY_OPTIONS}
          onchange={(v) => setCategory([n.id], v)} />
        <span class="muted small">{formatWhen(n.updatedAt)}</span>
      </div>
    </div>
  {:else}
    <p class="empty">{revise ? "Aucune note liée à cet examen." : filter === ALL ? "Aucune note de cours. Ajoute la première ci-dessous." : "Aucune note dans cette catégorie."}</p>
  {/each}
</div>

{#if !revise}
  <form class="add" onsubmit={addNote}>
    <input bind:value={newTitle} placeholder="Nouvelle note de cours (titre)…" aria-label="Nouvelle note" />
    {#if sections.length}<Select label="Catégorie" up bind:value={newSection} options={CATEGORY_OPTIONS} />{/if}
    <button type="submit" class="primary" disabled={!newTitle.trim()}><Icon name="plus" size={14} /> Créer et écrire</button>
  </form>
{/if}

<style>
  .head { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }
  .grow { flex: 1; }
  .muted { color: var(--text-muted); }
  .small { font-size: 12px; }
  .summary { margin: 0; font-size: 14px; color: var(--text-muted); }
  .summary strong { color: var(--text); }
  button { font: inherit; cursor: pointer; }
  .inline { display: flex; gap: 6px; }
  .inline input, .add input, .rename {
    background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 7px 10px;
    color: var(--text); font: inherit; font-size: 13px; outline: none;
  }
  .inline input { width: 240px; }
  .inline input:focus, .add input:focus, .rename:focus { border-color: var(--accent); }
  .inline button { display: grid; place-items: center; padding: 6px 10px; border-radius: 8px; background: var(--surface); border: 1px solid var(--border); color: var(--text); }
  .inline button:disabled { opacity: 0.4; cursor: default; }
  .revise {
    display: flex; align-items: center; gap: 10px; padding: 9px 12px; margin-bottom: 12px; border-radius: 9px; font-size: 13px;
    background: var(--accent-faint); border: 1px solid color-mix(in srgb, var(--accent) 40%, transparent);
  }
  .revise span { flex: 1; }
  .revise button { padding: 5px 11px; border-radius: 8px; background: var(--surface); border: 1px solid var(--border); color: var(--text); font-size: 13px; }

  .cats { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-bottom: 14px; }
  .chip-wrap { display: inline-flex; align-items: center; gap: 2px; }
  .chip {
    display: inline-flex; align-items: center; gap: 7px; padding: 5px 12px; border-radius: 999px; font-size: 13px;
    background: var(--surface); border: 1px solid var(--border); color: var(--text-muted);
  }
  .chip span { font: 11px var(--mono); opacity: 0.8; }
  .chip i { width: 10px; height: 10px; border-radius: 50%; cursor: pointer; }
  .chip.on { color: var(--text); border-color: var(--accent); background: var(--accent-faint); }
  .rename { width: 150px; padding: 4px 9px; }
  .del { display: grid; place-items: center; padding: 4px 6px; border-radius: 999px; background: none; border: none; color: var(--text-muted); font-size: 12px; }
  .del:hover, .del.confirm { color: var(--error); }

  .selbar {
    display: flex; align-items: center; gap: 8px; padding: 9px 12px; margin-bottom: 12px; border-radius: 10px;
    background: var(--popup); border: 1px solid var(--accent); box-shadow: var(--shadow);
  }
  .selbar .ghost { background: none; border: none; color: var(--text-muted); padding: 6px 10px; }

  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 10px; }
  .card {
    display: flex; flex-direction: column; gap: 8px; padding: 12px 14px; border-radius: 12px; min-height: 130px;
    background: var(--surface); border: 1px solid var(--border); border-left: 4px solid var(--c);
  }
  .card.sel { border-color: var(--accent); background: var(--accent-faint); border-left-color: var(--c); }
  .top { display: flex; align-items: center; gap: 8px; }
  .top input { accent-color: var(--accent); }
  .title { flex: 1; min-width: 0; text-align: left; background: none; border: none; padding: 0; color: var(--text); font-weight: 600; font-size: 15px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .title:hover { color: var(--accent); }
  .excerpt { margin: 0; flex: 1; color: var(--text-muted); font-size: 13px; line-height: 1.4; display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
  .exams { display: flex; flex-wrap: wrap; gap: 5px; margin: 0; }
  .exams span { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 999px; font-size: 11px; background: var(--accent-soft); }
  .foot { display: flex; align-items: center; gap: 8px; }
  .foot :global(.select) { flex: 1; min-width: 0; }
  .foot :global(.trigger) { padding: 4px 9px; font-size: 12px; }
  .empty { grid-column: 1 / -1; margin: 10px 0; color: var(--text-muted); }
  .add { display: flex; align-items: center; gap: 8px; margin-top: 14px; }
  .add input { flex: 1; min-width: 0; padding: 9px 12px; font-size: 14px; }
  .primary { display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border-radius: 8px; border: none; background: var(--accent); color: var(--on-accent); font-weight: 600; font-size: 14px; }
  .primary:disabled { opacity: 0.4; cursor: default; }
</style>
