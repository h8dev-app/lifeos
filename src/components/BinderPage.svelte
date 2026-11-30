<script lang="ts">
  import { onMount } from "svelte";
  import { marked } from "marked";
  import DOMPurify from "dompurify";
  import Icon from "./Icon.svelte";
  import Select from "./Select.svelte";
  import { app, guard, reloadNoteFolders, say } from "../lib/app.svelte";
  import {
    addSection, deleteSection, fileNotes, listExams, listFiled, listSections, swapSections, updateSection,
  } from "../lib/db/binder";
  import { createFolder, createNote, listNotes, readNoteBody } from "../lib/db/notes";
  import { setProjectNotesFolder } from "../lib/db/projects";
  import {
    binderPages, countdown, examsOfNote, examPages, SECTION_COLORS, sectionPageIndex, spreadCount, spreadOf, UNFILED,
    type BinderNote, type BinderPage, type BinderSection, type Exam,
  } from "../lib/projects/binder";
  import type { Project } from "../lib/projects/projects";
  import { formatDay, today } from "../lib/dates";

  // Course binder of a project: a ring binder with one tab divider per
  // subject and the course notes as pages, two by two; pages turn in 3D.
  // "Ranger" files the notes behind the dividers (drag and drop, several
  // at once). `revise` = note ids of an exam: only those pages are browsed.
  let { project, revise = null, reviseTitle = "", onclearrevise, onchange }: {
    project: Project;
    revise?: string[] | null;
    reviseTitle?: string;
    onclearrevise?: () => void;
    onchange?: () => void;
  } = $props();

  let sections = $state<BinderSection[]>([]);
  let notes = $state<BinderNote[]>([]);
  let exams = $state<Exam[]>([]);
  let view = $state<"book" | "sort">("book");
  let opened = $state(false);
  let spread = $state(0);
  const html = $state<Record<string, string>>({});

  async function load() {
    const [secs, filed, all, ex] = await Promise.all([
      listSections(project.id), listFiled(project.id), listNotes(), listExams(project.id),
    ]);
    const folder = project.notesFolder;
    sections = secs;
    exams = ex;
    notes = all
      .filter((n) => (folder && n.folder === folder) || filed.has(n.id))
      .map((n) => ({ id: n.id, title: n.title, sectionId: filed.get(n.id)?.sectionId ?? null, position: filed.get(n.id)?.position ?? 0 }));
  }
  onMount(() => { guard(load); });

  const run = async (action: () => Promise<unknown>) => {
    await guard(async () => {
      await action();
      await load();
      onchange?.();
    });
  };

  const pages = $derived(binderPages(sections, notes));
  // Revision: the exam's pages only (in binder order).
  const revisePages = $derived(revise ? examPages(pages, { noteIds: revise }) : null);
  const shownPages = $derived(revisePages ? revisePages.map((i) => pages[i]) : pages);
  const spreads = $derived(spreadCount(shownPages.length));
  $effect(() => { if (spread >= spreads) spread = Math.max(0, spreads - 1); });
  $effect(() => { void revise; spread = 0; if (revise) opened = true; });

  // Load the text of the pages around the current spread.
  $effect(() => {
    for (let i = spread * 2 - 2; i <= spread * 2 + 3; i++) {
      const p = shownPages[i];
      if (p?.kind === "note" && html[p.note.id] === undefined) {
        html[p.note.id] = "";
        readNoteBody(p.note.id).then((n) => {
          html[p.note.id] = n?.body.trim() ? DOMPurify.sanitize(marked.parse(n.body, { async: false })) : "<p class=\"blank\">Page vide.</p>";
        });
      }
    }
  });

  // ------------------------------------------------------------ page turning
  type Flip = { dir: 1 | -1; to: number };
  let flip = $state<Flip | null>(null);
  const FLIP_MS = 760;
  const reduced = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  /** Pages drawn on each side, and on the turning leaf, during a flip. */
  const leftIndex = $derived(flip ? (flip.dir === 1 ? spread * 2 : flip.to * 2) : spread * 2);
  const rightIndex = $derived(flip ? (flip.dir === 1 ? flip.to * 2 + 1 : spread * 2 + 1) : spread * 2 + 1);
  const frontIndex = $derived(flip ? (flip.dir === 1 ? spread * 2 + 1 : spread * 2) : -1);
  const backIndex = $derived(flip ? (flip.dir === 1 ? flip.to * 2 : flip.to * 2 + 1) : -1);

  function goTo(target: number) {
    if (!opened) { opened = true; spread = Math.max(0, Math.min(target, spreads - 1)); return; }
    const to = Math.max(0, Math.min(target, spreads - 1));
    if (to === spread || flip) return;
    if (reduced) { spread = to; return; }
    flip = { dir: to > spread ? 1 : -1, to };
    setTimeout(() => { if (flip) { spread = flip.to; flip = null; } }, FLIP_MS);
  }
  const next = () => goTo(spread + 1);
  const prev = () => goTo(spread - 1);
  const jumpToPage = (i: number) => goTo(spreadOf(i));

  function onkeydown(e: KeyboardEvent) {
    if (view !== "book" || !opened) return;
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    if (e.key === "ArrowRight" || e.key === "PageDown") { e.preventDefault(); next(); }
    else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); prev(); }
  }

  const activeSection = $derived(shownPages[spread * 2]?.sectionId ?? shownPages[spread * 2 + 1]?.sectionId ?? null);
  const tabs = $derived([...sections, ...(notes.some((n) => !n.sectionId || !sections.some((s) => s.id === n.sectionId))
    ? [{ id: UNFILED, projectId: project.id, name: "Non classées", color: "#9a9ca3", position: 999 }] : [])]);

  // ------------------------------------------------------------ pages and dividers
  let newPageFor = $state<string | null>(null);
  let newPageTitle = $state("");

  async function ensureFolder(): Promise<string> {
    if (project.notesFolder) return project.notesFolder;
    const folder = await createFolder(project.name);
    await setProjectNotesFolder(project.id, folder);
    await reloadNoteFolders();
    return folder;
  }

  async function addPage(e: SubmitEvent, sectionId: string) {
    e.preventDefault();
    const title = newPageTitle.trim();
    if (!title) return;
    newPageTitle = "";
    newPageFor = null;
    await run(async () => {
      const folder = await ensureFolder();
      const note = await createNote(title, folder);
      await fileNotes(project.id, [note.id], sectionId === UNFILED ? null : sectionId);
    });
    say(`Page « ${title} » ajoutée. « Modifier » pour l'écrire.`, "ok");
  }

  function openNote(id: string) {
    app.openNoteId = id;
    app.view = "notes";
  }

  let newSection = $state("");
  async function createSection(e: SubmitEvent) {
    e.preventDefault();
    const name = newSection.trim();
    if (!name) return;
    newSection = "";
    await run(() => addSection(project.id, name));
  }

  // ------------------------------------------------------------ sort view (drag and drop, selection)
  let selected = $state<Set<string>>(new Set());
  let dropOn = $state<string | null>(null);
  let renaming = $state<string | null>(null);
  let renameValue = $state("");
  let confirmDel = $state<string | null>(null);

  const columnNotes = (id: string) =>
    notes.filter((n) => (id === UNFILED ? !n.sectionId || !sections.some((s) => s.id === n.sectionId) : n.sectionId === id))
      .sort((a, b) => a.position - b.position || a.title.localeCompare(b.title));

  function toggle(id: string) {
    const s = new Set(selected);
    if (s.has(id)) s.delete(id); else s.add(id);
    selected = s;
  }

  async function fileTo(ids: string[], sectionId: string) {
    if (!ids.length) return;
    await run(() => fileNotes(project.id, ids, sectionId === UNFILED ? null : sectionId));
    const name = sectionId === UNFILED ? "Non classées" : sections.find((s) => s.id === sectionId)?.name;
    say(`${ids.length} page${ids.length > 1 ? "s" : ""} rangée${ids.length > 1 ? "s" : ""} dans « ${name} ».`, "ok");
    selected = new Set();
  }

  function dragStart(e: DragEvent, id: string) {
    const ids = selected.has(id) ? [...selected] : [id];
    e.dataTransfer?.setData("text/x-lifeos-notes", JSON.stringify(ids));
    if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
  }
  async function drop(e: DragEvent, sectionId: string) {
    e.preventDefault();
    dropOn = null;
    try { await fileTo(JSON.parse(e.dataTransfer?.getData("text/x-lifeos-notes") ?? "[]"), sectionId); } catch { /* not ours */ }
  }

  async function saveRename(s: BinderSection) {
    const name = renameValue.trim();
    renaming = null;
    if (name && name !== s.name) await run(() => updateSection(s.id, name, s.color));
  }
  const nextColor = (c: string) => SECTION_COLORS[(SECTION_COLORS.indexOf(c) + 1) % SECTION_COLORS.length];
  async function move(s: BinderSection, dir: -1 | 1) {
    const sorted = [...sections].sort((a, b) => a.position - b.position);
    const other = sorted[sorted.indexOf(s) + dir];
    if (other) await run(() => swapSections(s, other));
  }

  const examsOf = (sectionId: string) => exams.filter((x) => x.sectionId === sectionId && x.day >= today());
</script>

<svelte:window {onkeydown} />

<div class="head">
  <div class="seg" role="tablist" aria-label="Vue">
    <button role="tab" aria-selected={view === "book"} class:on={view === "book"} onclick={() => (view = "book")}><Icon name="book-open" size={14} /> Classeur</button>
    <button role="tab" aria-selected={view === "sort"} class:on={view === "sort"} onclick={() => (view = "sort")}><Icon name="folder" size={14} /> Ranger</button>
  </div>
  <p class="summary"><strong>{notes.length}</strong> page{notes.length > 1 ? "s" : ""} · <strong>{sections.length}</strong> matière{sections.length > 1 ? "s" : ""}</p>
  <span class="grow"></span>
  <form class="inline" onsubmit={createSection}>
    <input bind:value={newSection} placeholder="Nouvel intercalaire (matière)…" aria-label="Nouvel intercalaire" />
    <button type="submit" disabled={!newSection.trim()}><Icon name="plus" size={14} /></button>
  </form>
</div>

{#if revise}
  <div class="revise">
    <Icon name="graduation-cap" size={15} />
    <span>Révision : <strong>{reviseTitle}</strong> · {revisePages?.length ?? 0} page{(revisePages?.length ?? 0) > 1 ? "s" : ""} à revoir</span>
    <button onclick={() => onclearrevise?.()}>Tout le classeur</button>
  </div>
{/if}

{#if view === "book"}
  <!-- ------------------------------------------------------------ the binder -->
  <div class="desk">
    <div class="book" class:opened class:flipping={!!flip}>
      {#if !opened}
        <!-- Closed binder: the cover; a click (or a tab) opens it. -->
        <button class="cover" onclick={() => (opened = true)} style:--c={project.color} aria-label="Ouvrir le classeur">
          <span class="label-card">
            <span class="lc-title">{project.name}</span>
            <span class="lc-sub">{sections.length ? sections.map((s) => s.name).join(" · ") : "Classeur de cours"}</span>
          </span>
          <span class="open-hint">Ouvrir</span>
        </button>
      {:else}
        <div class="sheet left">{@render page(leftIndex, "left")}</div>
        <div class="sheet right">{@render page(rightIndex, "right")}</div>
        <div class="rings" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
        {#if flip}
          <div class="leaf" class:fwd={flip.dir === 1} class:bwd={flip.dir === -1} style:--ms="{FLIP_MS}ms" aria-hidden="true">
            <div class="face front">{@render page(frontIndex, flip.dir === 1 ? "right" : "left")}</div>
            <div class="face back">{@render page(backIndex, flip.dir === 1 ? "left" : "right")}</div>
          </div>
        {/if}
      {/if}
      <!-- Tab dividers on the edge. -->
      {#if !revise}
        <div class="tabs">
          {#each tabs as s, i (s.id)}
            <button class="tab" class:active={opened && activeSection === s.id} style:--c={s.color} style:--i={i}
              onclick={() => jumpToPage(Math.max(0, sectionPageIndex(pages, s.id)))} title={s.name}>
              <span>{s.name}</span>
            </button>
          {/each}
        </div>
      {/if}
    </div>
    {#if opened}
      <div class="pager">
        <button onclick={prev} disabled={spread === 0 || !!flip} aria-label="Page précédente"><Icon name="chevron-left" size={18} /></button>
        <span>{shownPages.length ? `${Math.min(spread * 2 + 1, shownPages.length)}–${Math.min(spread * 2 + 2, shownPages.length)} / ${shownPages.length}` : "Classeur vide"}</span>
        <button onclick={next} disabled={spread >= spreads - 1 || !!flip} aria-label="Page suivante"><Icon name="chevron-right" size={18} /></button>
        <span class="muted small">← → pour tourner les pages</span>
        <button class="close-book" onclick={() => { opened = false; spread = 0; }}>Fermer le classeur</button>
      </div>
    {/if}
  </div>

{:else}
  <!-- ------------------------------------------------------------ sort view -->
  {#if selected.size}
    <div class="selbar anim-drop">
      <strong>{selected.size} page{selected.size > 1 ? "s" : ""}</strong>
      <Select label="Ranger dans" mode="action" placeholder="Ranger dans…" onchange={(v) => fileTo([...selected], v)}
        options={[...sections.map((s) => ({ value: s.id, label: s.name, color: s.color })), { value: UNFILED, label: "Non classées" }]} />
      <span class="grow"></span>
      <button class="ghost" onclick={() => (selected = new Set())}>Désélectionner</button>
    </div>
  {/if}
  <p class="muted small">Glisse les pages d'une matière à l'autre (ou coche-en plusieurs). Les notes du dossier « {project.notesFolder ?? project.name} » apparaissent ici.</p>
  <div class="columns">
    {#each tabs as s (s.id)}
      {@const list = columnNotes(s.id)}
      {@const real = sections.find((x) => x.id === s.id)}
      <div class="column" class:drop={dropOn === s.id} role="list" aria-label={s.name}
        ondragover={(e) => { e.preventDefault(); dropOn = s.id; }}
        ondragleave={(e) => { if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) dropOn = null; }}
        ondrop={(e) => drop(e, s.id)}>
        <div class="col-head" style:--c={s.color}>
          {#if real && renaming === real.id}
            <!-- svelte-ignore a11y_autofocus -->
            <input class="rename" bind:value={renameValue} autofocus onblur={() => saveRename(real)}
              onkeydown={(e) => { if (e.key === "Enter") saveRename(real); if (e.key === "Escape") { e.stopPropagation(); renaming = null; } }} />
          {:else}
            <button class="swatch" disabled={!real} onclick={() => real && run(() => updateSection(real.id, real.name, nextColor(real.color)))}
              title="Changer la couleur" aria-label="Changer la couleur de {s.name}"></button>
            <button class="cname" disabled={!real} onclick={() => { if (real) { renaming = real.id; renameValue = real.name; } }} title={real ? "Renommer" : ""}>{s.name}</button>
          {/if}
          <span class="n">{list.length}</span>
          {#if real}
            <button class="mini" onclick={() => move(real, -1)} aria-label="Avancer {s.name}"><Icon name="chevron-left" size={13} /></button>
            <button class="mini" onclick={() => move(real, 1)} aria-label="Reculer {s.name}"><Icon name="chevron-right" size={13} /></button>
            {#if confirmDel === real.id}
              <button class="mini danger" onclick={() => { confirmDel = null; run(() => deleteSection(real.id)); }}>Supprimer ?</button>
            {:else}
              <button class="mini" onclick={() => (confirmDel = real.id)} aria-label="Supprimer l'intercalaire {s.name}" title="Supprimer l'intercalaire (les pages restent, non classées)"><Icon name="x" size={13} /></button>
            {/if}
          {/if}
        </div>
        <div class="cards">
          {#each list as n (n.id)}
            <div class="card" class:sel={selected.has(n.id)} draggable="true" ondragstart={(e) => dragStart(e, n.id)} role="listitem">
              <input type="checkbox" checked={selected.has(n.id)} onchange={() => toggle(n.id)} aria-label="Sélectionner {n.title}" />
              <button class="ctitle" onclick={() => { view = "book"; jumpToPage(pages.findIndex((p) => p.kind === "note" && p.note.id === n.id)); }}>{n.title}</button>
            </div>
          {:else}
            <p class="drop-hint">Glisse des pages ici</p>
          {/each}
        </div>
      </div>
    {/each}
  </div>
{/if}

<!-- One page of the binder: blank, a divider, or a course note. -->
{#snippet page(i: number, side: "left" | "right")}
  {@const p = shownPages[i]}
  <div class="paper {side}" class:divider={p?.kind === "divider"} style:--c={p?.color ?? "transparent"}>
    <span class="holes" aria-hidden="true"><i></i><i></i><i></i></span>
    {#if !p}
      <div class="blank-page">
        {#if i === 0 && !shownPages.length}
          <p>Classeur vide.</p>
          <p class="small">Crée un intercalaire par matière (en haut), puis ajoute des pages.</p>
        {/if}
      </div>
    {:else if p.kind === "divider"}
      <div class="div-page">
        <span class="div-band"></span>
        <h3>{p.name}</h3>
        <p class="div-count">{p.notes.length} page{p.notes.length > 1 ? "s" : ""}</p>
        {#if p.sectionId !== UNFILED && examsOf(p.sectionId).length}
          <ul class="div-exams">
            {#each examsOf(p.sectionId) as x (x.id)}
              <li><Icon name="graduation-cap" size={13} /> {x.title} · {formatDay(x.day)} <em>({countdown(x.day, today())})</em></li>
            {/each}
          </ul>
        {/if}
        <ol class="toc">
          {#each p.notes as n (n.id)}
            <li><button onclick={() => jumpToPage(shownPages.findIndex((q) => q.kind === "note" && q.note.id === n.id))}>{n.title}</button>
              <span>p. {shownPages.findIndex((q) => q.kind === "note" && q.note.id === n.id) + 1}</span></li>
          {/each}
        </ol>
        {#if !revise}
          {#if newPageFor === p.sectionId}
            <form class="new-page" onsubmit={(e) => addPage(e, p.sectionId)}>
              <!-- svelte-ignore a11y_autofocus -->
              <input bind:value={newPageTitle} placeholder="Titre du cours…" autofocus aria-label="Titre de la nouvelle page" />
              <button type="submit" disabled={!newPageTitle.trim()}>Ajouter</button>
            </form>
          {:else}
            <button class="add-page" onclick={() => { newPageFor = p.sectionId; newPageTitle = ""; }}><Icon name="plus" size={13} /> Nouvelle page</button>
          {/if}
        {/if}
      </div>
    {:else}
      {@const linked = examsOfNote(exams, p.note.id)}
      <div class="note-page">
        <header>
          <span class="chip" style:background={p.color}></span>
          <h4>{p.note.title}</h4>
          <button class="edit" onclick={() => openNote(p.note.id)} title="Écrire dans cette page (Notes)"><Icon name="notebook-pen" size={13} /> Modifier</button>
        </header>
        {#if linked.length}
          <p class="linked">{#each linked as x (x.id)}<span><Icon name="graduation-cap" size={11} /> {x.title} · {countdown(x.day, today())}</span>{/each}</p>
        {/if}
        <!-- Sanitized with DOMPurify. -->
        <div class="content">{@html html[p.note.id] ?? ""}</div>
      </div>
    {/if}
    <span class="folio">{p ? i + 1 : ""}</span>
  </div>
{/snippet}

<style>
  .head { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
  .grow { flex: 1; }
  .muted { color: var(--text-muted); }
  .small { font-size: 12px; }
  .summary { margin: 0; font-size: 14px; color: var(--text-muted); }
  .summary strong { color: var(--text); }
  button { font: inherit; cursor: pointer; }
  .seg { display: flex; border: 1px solid var(--border); border-radius: 9px; overflow: hidden; }
  .seg button { display: inline-flex; align-items: center; gap: 6px; border: none; background: transparent; color: var(--text-muted); padding: 7px 14px; font-size: 14px; }
  .seg button.on { background: var(--surface-strong); color: var(--text); }
  .inline { display: flex; gap: 6px; }
  .inline input {
    width: 240px; background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 7px 10px;
    color: var(--text); font: inherit; font-size: 13px; outline: none;
  }
  .inline input:focus { border-color: var(--accent); }
  .inline button, .selbar button, .revise button {
    display: inline-flex; align-items: center; gap: 6px; padding: 6px 11px; border-radius: 8px; font-size: 13px;
    background: var(--surface); border: 1px solid var(--border); color: var(--text);
  }
  .inline button:disabled { opacity: 0.4; cursor: default; }
  .revise {
    display: flex; align-items: center; gap: 10px; padding: 9px 12px; margin-bottom: 12px; border-radius: 9px; font-size: 13px;
    background: var(--accent-faint); border: 1px solid color-mix(in srgb, var(--accent) 40%, transparent);
  }
  .revise span { flex: 1; }

  /* ------------------------------------------------------------ binder */
  .desk { display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 8px 0 4px; }
  .book {
    --paper: #fbf8f1; --ink: #2b2722; --ink-soft: #7d7468; --rule: rgba(80, 120, 200, 0.14);
    /* As large as the window allows, without overflowing it (3:2 open book). */
    position: relative; width: min(1180px, calc(100% - 120px), calc((100vh - 390px) * 1.5)); aspect-ratio: 1.5;
    perspective: 2600px;
  }
  /* closed: the cover */
  .cover {
    position: absolute; inset: 0 auto 0 25%; width: 50%; border: none; border-radius: 6px 14px 14px 6px; padding: 0;
    background:
      linear-gradient(90deg, rgba(0,0,0,0.35), rgba(0,0,0,0) 7%, rgba(255,255,255,0.06) 8%, rgba(0,0,0,0) 30%),
      linear-gradient(160deg, color-mix(in srgb, var(--c) 85%, #fff), color-mix(in srgb, var(--c) 70%, #000));
    box-shadow: 0 30px 60px rgba(0,0,0,0.45), inset 0 0 0 1px rgba(255,255,255,0.12);
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 18px;
    transform-origin: left center; transition: transform 500ms var(--ease);
    animation: cover-in 500ms var(--ease) backwards;
  }
  .cover:hover { transform: rotateY(-8deg); }
  .label-card {
    display: flex; flex-direction: column; gap: 6px; width: 62%; padding: 18px 20px; border-radius: 6px;
    background: var(--paper); color: var(--ink); box-shadow: 0 2px 8px rgba(0,0,0,0.25); text-align: center;
  }
  .lc-title { font: 600 22px Georgia, "Times New Roman", serif; }
  .lc-sub { font-size: 12px; color: var(--ink-soft); }
  .open-hint { color: rgba(255,255,255,0.85); font-size: 13px; letter-spacing: 1px; }
  @keyframes cover-in { from { opacity: 0; transform: translateY(14px) rotateY(-12deg); } }

  /* open: two sheets, rings in the middle */
  .sheet { position: absolute; top: 0; bottom: 0; width: 50%; }
  .sheet.left { left: 0; }
  .sheet.right { right: 0; }
  .opened .sheet.left { animation: open-left 650ms var(--ease) backwards; transform-origin: right center; }
  @keyframes open-left { from { transform: rotateY(110deg); opacity: 0.4; } }
  .rings { position: absolute; left: 50%; top: 0; bottom: 0; width: 0; display: flex; flex-direction: column; justify-content: space-evenly; z-index: 4; pointer-events: none; }
  .rings i {
    display: block; width: 46px; height: 20px; margin-left: -23px; border-radius: 12px;
    background: linear-gradient(180deg, #e7e9ee, #9aa0aa 55%, #d9dce2);
    box-shadow: 0 2px 4px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.8);
  }
  .leaf {
    position: absolute; top: 0; bottom: 0; width: 50%; z-index: 5; transform-style: preserve-3d;
    animation-duration: var(--ms); animation-timing-function: cubic-bezier(0.45, 0.05, 0.25, 1); animation-fill-mode: forwards;
  }
  .leaf.fwd { left: 50%; transform-origin: left center; animation-name: turn-fwd; }
  .leaf.bwd { left: 0; transform-origin: right center; animation-name: turn-bwd; }
  @keyframes turn-fwd { from { transform: rotateY(0deg); } to { transform: rotateY(-180deg); } }
  @keyframes turn-bwd { from { transform: rotateY(0deg); } to { transform: rotateY(180deg); } }
  .face { position: absolute; inset: 0; backface-visibility: hidden; -webkit-backface-visibility: hidden; }
  .face.back { transform: rotateY(180deg); }
  /* shading while the leaf turns */
  .face::after {
    content: ""; position: absolute; inset: 0; pointer-events: none; border-radius: inherit;
    animation: shade var(--ms) ease-in-out forwards;
  }
  .fwd .front::after { background: linear-gradient(90deg, rgba(0,0,0,0.25), rgba(0,0,0,0) 40%); }
  .fwd .back::after { background: linear-gradient(270deg, rgba(0,0,0,0.25), rgba(0,0,0,0) 40%); }
  .bwd .front::after { background: linear-gradient(270deg, rgba(0,0,0,0.25), rgba(0,0,0,0) 40%); }
  .bwd .back::after { background: linear-gradient(90deg, rgba(0,0,0,0.25), rgba(0,0,0,0) 40%); }
  @keyframes shade { 0% { opacity: 0; } 50% { opacity: 1; } 100% { opacity: 0; } }

  /* paper */
  .paper {
    position: relative; height: 100%; overflow: hidden; color: var(--ink);
    background:
      linear-gradient(transparent 0 0),
      repeating-linear-gradient(180deg, transparent 0 27px, var(--rule) 27px 28px),
      var(--paper);
    background-position: 0 64px;
    box-shadow: 0 18px 40px rgba(0,0,0,0.35);
  }
  .paper.left { border-radius: 10px 2px 2px 10px; box-shadow: 0 18px 40px rgba(0,0,0,0.35), inset -18px 0 24px -14px rgba(0,0,0,0.25); }
  .paper.right { border-radius: 2px 10px 10px 2px; box-shadow: 0 18px 40px rgba(0,0,0,0.35), inset 18px 0 24px -14px rgba(0,0,0,0.25); }
  /* red margin line near the spine side */
  .paper.right::before, .paper.left::before { content: ""; position: absolute; top: 0; bottom: 0; width: 1px; background: rgba(220, 80, 80, 0.35); }
  .paper.right::before { left: 64px; }
  .paper.left::before { right: 64px; }
  .holes { position: absolute; top: 0; bottom: 0; display: flex; flex-direction: column; justify-content: space-evenly; pointer-events: none; }
  .paper.right .holes { left: 16px; }
  .paper.left .holes { right: 16px; }
  .holes i { width: 14px; height: 14px; border-radius: 50%; background: rgba(0,0,0,0.55); box-shadow: inset 0 2px 3px rgba(0,0,0,0.6); }
  .folio { position: absolute; bottom: 12px; font: 12px Georgia, serif; color: var(--ink-soft); }
  .paper.right .folio { right: 22px; }
  .paper.left .folio { left: 22px; }
  .blank-page { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; color: var(--ink-soft); font-family: Georgia, serif; }

  .note-page, .div-page { position: absolute; inset: 26px 34px 34px; display: flex; flex-direction: column; min-height: 0; }
  .paper.right .note-page, .paper.right .div-page { left: 84px; }
  .paper.left .note-page, .paper.left .div-page { right: 84px; }
  .note-page header { display: flex; align-items: center; gap: 10px; padding-bottom: 8px; border-bottom: 2px solid color-mix(in srgb, var(--c) 60%, transparent); }
  .note-page .chip { width: 12px; height: 12px; border-radius: 3px; flex-shrink: 0; }
  .note-page h4 { flex: 1; margin: 0; font: 600 20px Georgia, "Times New Roman", serif; }
  .edit {
    display: inline-flex; align-items: center; gap: 5px; padding: 4px 9px; border-radius: 7px; font-size: 12px;
    background: rgba(0,0,0,0.05); border: 1px solid rgba(0,0,0,0.12); color: var(--ink-soft);
  }
  .edit:hover { color: var(--ink); background: rgba(0,0,0,0.09); }
  .linked { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0 0; }
  .linked span { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 999px; font-size: 11px; background: color-mix(in srgb, var(--c) 20%, transparent); }
  .content { flex: 1; overflow: auto; padding-top: 12px; font: 15px/28px Georgia, "Times New Roman", serif; }
  .content :global(h1), .content :global(h2), .content :global(h3) { font-size: 17px; line-height: 28px; margin: 0; }
  .content :global(p), .content :global(ul), .content :global(ol) { margin: 0 0 0; }
  .content :global(ul), .content :global(ol) { padding-left: 22px; }
  .content :global(code) { font: 13px var(--mono); background: rgba(0,0,0,0.06); padding: 0 4px; border-radius: 3px; }
  .content :global(a) { color: #2f5fd0; }
  .content :global(.blank) { color: var(--ink-soft); font-style: italic; }

  .div-page { gap: 10px; }
  .div-band { position: absolute; top: -26px; left: -34px; right: -34px; height: 10px; background: var(--c); }
  .paper.divider { background: color-mix(in srgb, var(--c) 14%, var(--paper)); }
  .div-page h3 { margin: 18px 0 0; font: 600 34px Georgia, "Times New Roman", serif; color: color-mix(in srgb, var(--c) 70%, var(--ink)); }
  .div-count { margin: 0; color: var(--ink-soft); font-size: 13px; }
  .div-exams { list-style: none; margin: 4px 0; padding: 8px 10px; border-radius: 8px; background: rgba(0,0,0,0.05); font-size: 13px; display: flex; flex-direction: column; gap: 4px; }
  .div-exams li { display: flex; align-items: center; gap: 6px; }
  .div-exams em { color: var(--ink-soft); }
  .toc { margin: 6px 0 0; padding: 0; list-style: none; flex: 1; overflow: auto; counter-reset: toc; }
  .toc li { display: flex; align-items: baseline; gap: 8px; padding: 4px 0; border-bottom: 1px dotted rgba(0,0,0,0.2); font: 15px Georgia, serif; }
  .toc li button { flex: 1; text-align: left; background: none; border: none; padding: 0; color: var(--ink); }
  .toc li button:hover { text-decoration: underline; }
  .toc li span { color: var(--ink-soft); font-size: 12px; }
  .add-page, .new-page button {
    align-self: flex-start; display: inline-flex; align-items: center; gap: 5px; padding: 6px 12px; border-radius: 8px; font-size: 13px;
    background: rgba(0,0,0,0.06); border: 1px dashed rgba(0,0,0,0.25); color: var(--ink);
  }
  .new-page { display: flex; gap: 6px; }
  .new-page input { flex: 1; padding: 6px 10px; border-radius: 8px; border: 1px solid rgba(0,0,0,0.2); background: #fff; color: var(--ink); font: inherit; font-size: 14px; outline: none; }

  /* tab dividers sticking out of the right edge */
  .tabs { position: absolute; top: 18px; right: -86px; width: 92px; display: flex; flex-direction: column; gap: 6px; z-index: 6; }
  .tab {
    position: relative; height: 34px; padding: 0 12px 0 16px; text-align: left; border: none; border-radius: 0 9px 9px 0;
    background: linear-gradient(90deg, color-mix(in srgb, var(--c) 75%, #000) 0, var(--c) 18%);
    color: #fff; font-size: 12px; font-weight: 600; text-shadow: 0 1px 2px rgba(0,0,0,0.35);
    box-shadow: 0 2px 6px rgba(0,0,0,0.3); transform: translateX(-10px); transition: transform 180ms var(--ease);
    overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
    animation: tab-in 400ms var(--ease) backwards; animation-delay: calc(var(--i) * 50ms + 200ms);
  }
  .tab span { display: block; overflow: hidden; text-overflow: ellipsis; }
  .tab:hover, .tab.active { transform: translateX(0); }
  .tab.active { box-shadow: 0 2px 10px rgba(0,0,0,0.45), inset 0 0 0 2px rgba(255,255,255,0.5); }
  @keyframes tab-in { from { transform: translateX(-60px); opacity: 0; } }

  .pager { display: flex; align-items: center; gap: 12px; font-size: 14px; }
  .pager button {
    display: grid; place-items: center; width: 36px; height: 32px; padding: 0; border-radius: 9px;
    background: var(--surface); border: 1px solid var(--border); color: var(--text);
  }
  .pager button:disabled { opacity: 0.3; cursor: default; }
  .pager .close-book { width: auto; padding: 0 12px; font-size: 13px; color: var(--text-muted); }

  /* ------------------------------------------------------------ sort view */
  .selbar {
    display: flex; align-items: center; gap: 8px; padding: 9px 12px; margin-bottom: 10px; border-radius: 10px;
    background: var(--popup); border: 1px solid var(--accent); box-shadow: var(--shadow);
  }
  .selbar .ghost { background: none; border-color: transparent; color: var(--text-muted); }
  .columns { display: flex; gap: 12px; overflow-x: auto; padding: 8px 0; align-items: flex-start; }
  .column {
    flex: 0 0 260px; display: flex; flex-direction: column; border-radius: 12px; border: 1px solid var(--border);
    background: var(--surface); min-height: 200px; transition: border-color 120ms, background 120ms;
  }
  .column.drop { border-color: var(--accent); background: var(--accent-faint); }
  .col-head { display: flex; align-items: center; gap: 6px; padding: 10px 10px 8px; border-bottom: 3px solid var(--c); }
  .swatch { width: 14px; height: 14px; border-radius: 4px; border: none; background: var(--c); padding: 0; flex-shrink: 0; }
  .cname { flex: 1; min-width: 0; text-align: left; background: none; border: none; padding: 0; color: var(--text); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rename { flex: 1; min-width: 0; padding: 3px 6px; border-radius: 6px; border: 1px solid var(--accent); background: var(--surface); color: var(--text); font: inherit; outline: none; }
  .n { font: 12px var(--mono); color: var(--text-muted); }
  .mini { display: grid; place-items: center; padding: 3px; background: none; border: none; color: var(--text-muted); border-radius: 6px; font-size: 11px; }
  .mini:hover { color: var(--text); background: var(--surface-strong); }
  .mini.danger { color: var(--error); }
  .cards { display: flex; flex-direction: column; gap: 6px; padding: 8px; }
  .card {
    display: flex; align-items: center; gap: 8px; padding: 9px 10px; border-radius: 9px; cursor: grab;
    background: var(--panel-bg); border: 1px solid var(--border);
  }
  .card.sel { border-color: var(--accent); background: var(--accent-soft); }
  .card input { accent-color: var(--accent); }
  .ctitle { flex: 1; min-width: 0; text-align: left; background: none; border: none; padding: 0; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ctitle:hover { color: var(--accent); }
  .drop-hint { margin: 0; padding: 18px 6px; text-align: center; font-size: 12px; color: var(--text-muted); border: 1px dashed var(--border); border-radius: 9px; }
</style>
