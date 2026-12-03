<script lang="ts">
  import { eventHabit } from "../lib/habits/habits";
  import CategoryIcon from "../components/CategoryIcon.svelte";
  import Icon from "../components/Icon.svelte";
  import type { IconName } from "../lib/ui/iconNames";
  import { onMount } from "svelte";
  import EventDialog from "../components/EventDialog.svelte";
  import { app, guard, reloadTasks, say } from "../lib/app.svelte";
  import {
    atMinutes, formatMinutes, layoutDay, minutesOf, monthGrid, snapMinutes, weekDays,
    type AgendaEvent, type EventKind,
  } from "../lib/agenda/agenda";
  import {
    createEvent, deleteEvent, listEvents, listNotesTouchedBetween, listTasksDueBetween, moveEvent,
    setEventNote, updateEvent, type EventInput,
  } from "../lib/db/events";
  import { listEntriesBetween, type RecentEntry } from "../lib/db/entries";
  import { setTaskDone } from "../lib/db/tasks";
  import { createFolder, createNote } from "../lib/db/notes";
  import { addDays, today, toLocalDate } from "../lib/dates";
  import { formatEntryData } from "../lib/format";
  import { priorityOf } from "../lib/tasks/board";
  import { listColumns, listRows, listTables } from "../lib/db/tables";
  import { dueFollowups, type Followup } from "../lib/tables/tables";
  import { listDocs } from "../lib/db/pro";
  import { deadlines, type DeclareMode, type ProDoc } from "../lib/pro/pro";

  const HOUR_PX = 48;
  const DAY_NAMES = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

  let mode = $state<"week" | "month">("week");
  let anchor = $state(app.openAgendaDay ?? today()); // a day inside the shown week/month
  if (app.openAgendaDay) app.openAgendaDay = null;
  let events = $state<AgendaEvent[]>([]);
  let tasks = $state<{ id: string; title: string; due_date: string; status: string; priority: number }[]>([]);
  let notes = $state<{ id: string; title: string | null; day: string }[]>([]);
  let entries = $state<RecentEntry[]>([]);
  let follows = $state<Followup[]>([]);
  let proDue = $state<{ k: string; day: string; label: string; doc?: ProDoc }[]>([]);
  let dialog = $state<{ event: AgendaEvent | null; initial: { kind: EventKind; day: string; start: number | null; end: number | null } } | null>(null);
  let dropDay = $state<string | null>(null);
  let now = $state(new Date());
  let grid: HTMLDivElement | undefined = $state();

  const week = $derived(weekDays(anchor));
  const month = $derived(monthGrid(anchor));
  const range = $derived(mode === "week" ? [week[0], week[6]] : [month[0][0], month[5][6]]);
  const t = $derived(toLocalDate(now));

  const title = $derived.by(() => {
    if (mode === "month") {
      const [y, m] = anchor.split("-").map(Number);
      const s = new Date(y, m - 1, 1).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
      return s.charAt(0).toUpperCase() + s.slice(1);
    }
    const f = (d: string, opts: Intl.DateTimeFormatOptions) => { const [y, m, dd] = d.split("-").map(Number); return new Date(y, m - 1, dd).toLocaleDateString("fr-FR", opts); };
    return `${f(week[0], { day: "numeric", month: "short" })} – ${f(week[6], { day: "numeric", month: "short", year: "numeric" })}`;
  });

  async function load() {
    const [from, to] = range;
    const fromIso = new Date(from + "T00:00").toISOString();
    const toIso = new Date(addDays(to, 1) + "T00:00").toISOString();
    const [ev, tk, nt, en, tb] = await Promise.all([
      guard(() => listEvents(from, to)),
      guard(() => listTasksDueBetween(from, to)),
      guard(() => listNotesTouchedBetween(fromIso, toIso)),
      guard(() => listEntriesBetween(fromIso, toIso)),
      guard(() => Promise.all([listTables(), listColumns(), listRows()])),
    ]);
    // Invoices due and declaration deadlines (Finance › Pro).
    const docs = (await guard(listDocs)) ?? [];
    const s = app.settings;
    proDue = [
      ...docs.filter((d) => d.kind === "invoice" && d.status === "sent" && d.dueOn && d.dueOn >= from && d.dueOn <= to)
        .map((d) => ({ k: d.id, day: d.dueOn!, label: `${d.number} à encaisser${d.client ? ` · ${d.client}` : ""}`, doc: d })),
      ...deadlines(from, s.proDeclare as DeclareMode, s.proCfe, 6).filter((d) => d.due <= to).map((d) => ({ k: d.label, day: d.due, label: d.label })),
    ];
    // Follow-ups of the tables (Prochaine relance) on their day.
    follows = tb ? dueFollowups(tb[0], tb[1], tb[2], today(), to).filter((f) => f.date >= from) : [];
    events = ev ?? [];
    tasks = tk ?? [];
    notes = (nt ?? []).map((n) => ({ id: n.id, title: n.title, day: toLocalDate(new Date(n.updated_at)) }));
    entries = en ?? [];
  }

  // Reload when the range changes or when data changes elsewhere.
  $effect(() => { range; app.tasks; app.recent; app.agendaVersion; app.tablesVersion; app.financeVersion; load(); });

  onMount(() => {
    const timer = setInterval(() => (now = new Date()), 60_000);
    return () => clearInterval(timer);
  });

  // Scroll the hour grid to 7:00 (or just before now) when it appears.
  $effect(() => {
    if (mode === "week" && grid) {
      const h = week.includes(t) ? Math.max(0, now.getHours() - 2) : 7;
      grid.scrollTop = h * HOUR_PX;
    }
  });

  function shift(step: number) {
    if (mode === "week") anchor = addDays(anchor, 7 * step);
    else {
      const [y, m] = anchor.split("-").map(Number);
      anchor = toLocalDate(new Date(y, m - 1 + step, 1));
    }
  }

  // ----- per-day content
  const timedOf = (day: string) => events.filter((e) => e.day === day && !e.allDay && e.startAt);
  const allDayOf = (day: string) => events.filter((e) => e.day === day && (e.allDay || !e.startAt));
  const tasksOf = (day: string) => tasks.filter((x) => x.due_date === day);
  const notesOf = (day: string) => notes.filter((n) => n.day === day);
  const followsOf = (day: string) => follows.filter((f) => f.date === day);
  const proOf = (day: string) => proDue.filter((p) => p.day === day);
  function openPro(p: { doc?: ProDoc }) {
    if (p.doc) app.openDoc = { kind: p.doc.kind, docId: p.doc.id };
    app.financeTab = "pro";
    app.view = "finance";
  }
  function openFollow(f: Followup) {
    app.openTable = { tableId: f.table.id, rowId: f.row.id };
    app.view = "tables";
  }
  const entriesOf = (day: string) => entries.filter((e) => toLocalDate(new Date(e.occurredAt)) === day);
  const catOf = (id: string) => app.categories.find((c) => c.id === id);

  function placed(day: string) {
    return layoutDay(timedOf(day).map((e) => {
      const start = minutesOf(e.startAt!);
      const end = e.endAt ? minutesOf(e.endAt) : start + (e.kind === "memo" ? 20 : 60);
      return { item: e, start, end };
    }));
  }

  const dayLabel = (d: string, i: number) => `${DAY_NAMES[i]} ${Number(d.slice(8))}`;

  // ----- dialog
  function openNew(kind: EventKind, day = week.includes(t) || mode === "month" ? t : anchor, start: number | null = kind === "event" ? 9 * 60 : null) {
    dialog = { event: null, initial: { kind, day, start, end: start === null ? null : start + 60 } };
  }

  function slotClick(e: MouseEvent, day: string) {
    if ((e.target as HTMLElement).closest(".event")) return;
    const y = e.offsetY;
    const start = snapMinutes((y / HOUR_PX) * 60, 30);
    dialog = { event: null, initial: { kind: "event", day, start, end: start + 60 } };
  }

  async function save(input: EventInput) {
    const ev = dialog?.event;
    dialog = null;
    await guard(async () => {
      if (ev) await updateEvent(ev.id, input);
      else await createEvent(input);
    });
    say(`${input.kind === "memo" ? "Pense-bête" : "Rendez-vous"} enregistré.`, "ok");
    await load();
  }

  async function remove() {
    const ev = dialog?.event;
    dialog = null;
    if (ev) await guard(() => deleteEvent(ev.id));
    await load();
  }

  /** Linked note: created in the "Agenda" category the first time, then opened. */
  async function openNote() {
    const ev = dialog?.event;
    if (!ev) return;
    dialog = null;
    let noteId = ev.noteId;
    if (!noteId) {
      const [y, m, d] = ev.day.split("-").map(Number);
      const date = new Date(y, m - 1, d).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
      const note = await guard(async () => {
        await createFolder("Agenda");
        return createNote(`${ev.title} (${date})`, "Agenda");
      });
      if (!note) return;
      noteId = note.id;
      await guard(() => setEventNote(ev.id, note.id));
    }
    app.openNoteId = noteId;
    app.view = "notes";
  }

  function openNoteById(id: string) {
    app.openNoteId = id;
    app.view = "notes";
  }

  async function toggleTask(id: string, done: boolean) {
    await guard(() => setTaskDone(id, done));
    await reloadTasks();
  }

  // ----- drag and drop (week view)
  let grab = 0; // minutes between the event top and the mouse

  function dragStart(e: DragEvent, ev: AgendaEvent) {
    if (ev.startAt) {
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      grab = ((e.clientY - rect.top) / HOUR_PX) * 60;
    } else grab = 0;
    e.dataTransfer?.setData("text/plain", ev.id);
    if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
  }

  async function dropOnHours(e: DragEvent, day: string) {
    e.preventDefault();
    dropDay = null;
    const ev = events.find((x) => x.id === e.dataTransfer?.getData("text/plain"));
    if (!ev) return;
    const col = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const start = snapMinutes(((e.clientY - col.top) / HOUR_PX) * 60 - grab);
    const duration = ev.startAt && ev.endAt ? minutesOf(ev.endAt) - minutesOf(ev.startAt) : ev.kind === "event" ? 60 : 0;
    const end = Math.min(start + duration, 24 * 60 - 1);
    await guard(() => moveEvent(ev.id, day, atMinutes(day, start), duration > 0 ? atMinutes(day, end) : null));
    await load();
  }

  async function dropOnAllDay(e: DragEvent, day: string) {
    e.preventDefault();
    dropDay = null;
    const ev = events.find((x) => x.id === e.dataTransfer?.getData("text/plain"));
    if (!ev) return;
    await guard(() => moveEvent(ev.id, day, null, null));
    await load();
  }

  /** Habit entries of a day, one chip per habit with its count. */
  function habitGroups(d: string) {
    const out: { cat: NonNullable<ReturnType<typeof catOf>>; n: number }[] = [];
    for (const en of entriesOf(d)) {
      const cat = catOf(en.categoryId);
      if (!cat) continue;
      const g = out.find((x) => x.cat.id === cat.id);
      if (g) g.n++; else out.push({ cat, n: 1 });
    }
    return out;
  }

  /** "Sport › Salle" when the item counts for a habit once over. */
  function habitOf(e: AgendaEvent): string | null {
    const ref = eventHabit(e, app.categories.filter((c) => !c.isSystem), app.habitSubs);
    if (!ref) return null;
    const h = app.categories.find((c) => c.id === ref.habitId);
    const s = app.habitSubs.find((x) => x.id === ref.subId);
    return h ? `${h.name}${s ? ` › ${s.name}` : ""}` : null;
  }

  const nowTop = $derived((now.getHours() * 60 + now.getMinutes()) / 60 * HOUR_PX);
</script>

<section class="agenda">
  <div class="toolbar glass">
    <div class="nav">
      <button class="ui-btn icon" onclick={() => shift(-1)} aria-label="Précédent" title="Précédent"><Icon name="chevron-left" size={16} /></button>
      <button class="ui-btn icon" onclick={() => shift(1)} aria-label="Suivant" title="Suivant"><Icon name="chevron-right" size={16} /></button>
    </div>
    <h2>{title}</h2>
    {#if !(mode === "week" ? week.includes(t) : anchor.slice(0, 7) === t.slice(0, 7))}
      <button class="ui-btn sm" onclick={() => (anchor = t)}>Aujourd'hui</button>
    {/if}
    <span class="grow"></span>
    <span class="ui-seg" role="group" aria-label="Vue">
      <button aria-pressed={mode === "week"} onclick={() => (mode = "week")}>Semaine</button>
      <button aria-pressed={mode === "month"} onclick={() => (mode = "month")}>Mois</button>
    </span>
    <button class="ui-btn" onclick={() => openNew("memo")}><Icon name="pin" size={15} /> Pense-bête</button>
    <button class="ui-btn primary" onclick={() => openNew("event")}><Icon name="plus" size={15} /> Rendez-vous</button>
  </div>

  {#if mode === "week"}
    <div class="week glass anim-fade">
      <!-- Day headers + all-day row -->
      <div class="head">
        <div class="gutter"></div>
        {#each week as d, i (d)}
          <div class="dayhead" class:today={d === t}>
            <button class="daylabel" onclick={() => { mode = "week"; anchor = d; }}>{dayLabel(d, i)}</button>
            <div class="allday" class:drop={dropDay === `all-${d}`} role="list"
              ondragover={(e) => { e.preventDefault(); dropDay = `all-${d}`; }}
              ondragleave={() => (dropDay = null)}
              ondrop={(e) => dropOnAllDay(e, d)}>
              {#each allDayOf(d) as ev (ev.id)}
                <button class="chip {ev.kind}" draggable="true" ondragstart={(e) => dragStart(e, ev)}
                  onclick={() => (dialog = { event: ev, initial: { kind: ev.kind, day: ev.day, start: null, end: null } })}>
                  <Icon name={ev.kind === "memo" ? "pin" : "calendar"} size={12} /> <span>{ev.title}</span>
                </button>
              {/each}
              {#each tasksOf(d) as tk (tk.id)}
                <label class="chip task" class:done={tk.status === "done"} title="Tâche (échéance)">
                  <input type="checkbox" checked={tk.status === "done"} onchange={(e) => toggleTask(tk.id, e.currentTarget.checked)} />
                  <span class="pdot" style:background={priorityOf(tk.priority).color}></span><span>{tk.title}</span>
                </label>
              {/each}
              {#each followsOf(d) as f (f.row.id + f.column.id)}
                <button class="chip follow" class:late={f.overdue} onclick={() => openFollow(f)} title="Relance ({f.table.name}) : ouvrir la fiche">
                  <Icon name="bell" size={12} /> <span>Relancer {f.title}</span>
                </button>
              {/each}
              {#each proOf(d) as p (p.k)}
                <button class="chip pro" onclick={() => openPro(p)} title="Finance › Pro"><Icon name="wallet" size={12} /> <span>{p.label}</span></button>
              {/each}
              {#each notesOf(d) as n (n.id)}
                <button class="chip note" onclick={() => openNoteById(n.id)} title="Note modifiée ce jour"><Icon name="file-text" size={12} /> <span>{n.title ?? "Sans titre"}</span></button>
              {/each}
              {#each habitGroups(d) as g (g.cat.id)}
                <button class="chip entry" title="{g.cat.name} : {g.n} fois ce jour-là (détails)" style:border-color={g.cat.color ?? "var(--border)"}
                  onclick={() => { app.openHabitId = g.cat.id; app.view = "habits"; }}>
                  <CategoryIcon icon={g.cat.icon} color={g.cat.color} size={12} /> <span>{g.cat.name}{g.n > 1 ? ` ×${g.n}` : ""}</span>
                </button>
              {/each}
            </div>
          </div>
        {/each}
      </div>

      <!-- Hour grid -->
      <div class="hours" bind:this={grid}>
        <div class="inner" style:height="{24 * HOUR_PX}px">
          <div class="gutter">
            {#each Array.from({ length: 24 }, (_, h) => h) as h (h)}
              <span class="hour" style:top="{h * HOUR_PX}px">{h ? `${h}h` : ""}</span>
            {/each}
          </div>
          {#each week as d (d)}
            <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
            <div class="col" class:today={d === t} class:drop={dropDay === d}
              onclick={(e) => slotClick(e, d)}
              ondragover={(e) => { e.preventDefault(); dropDay = d; }}
              ondragleave={() => (dropDay = null)}
              ondrop={(e) => dropOnHours(e, d)}>
              {#each placed(d) as p (p.item.id)}
                <button class="event {p.item.kind}" draggable="true" ondragstart={(e) => dragStart(e, p.item)}
                  style:top="{(p.start / 60) * HOUR_PX}px"
                  style:height="{Math.max(((p.end - p.start) / 60) * HOUR_PX - 2, 18)}px"
                  style:left="calc({(p.col / p.cols) * 100}% + 2px)"
                  style:width="calc({100 / p.cols}% - 4px)"
                  onclick={(e) => { e.stopPropagation(); dialog = { event: p.item, initial: { kind: p.item.kind, day: p.item.day, start: null, end: null } }; }}>
                  <span class="time">{formatMinutes(p.start)}{p.item.endAt ? `–${formatMinutes(p.end)}` : ""}</span>
                  <span class="etitle">{#if p.item.kind === "memo"}<Icon name="pin" size={11} />{/if} {p.item.title}{#if p.item.noteId} <Icon name="file-text" size={11} />{/if}</span>
                  {#if habitOf(p.item)}<span class="ehab" title="Compte pour cette habitude une fois passé"><Icon name="flame" size={10} /> {habitOf(p.item)}</span>{/if}
                  {#if p.item.location}<span class="loc">{p.item.location}</span>{/if}
                </button>
              {/each}
              {#if d === t}<div class="now" style:top="{nowTop}px"></div>{/if}
            </div>
          {/each}
        </div>
      </div>
    </div>
  {:else}
    <div class="month glass scrolls anim-fade">
      {#each DAY_NAMES as n (n)}<div class="mname">{n}</div>{/each}
      {#each month as row, w (w)}
        {#each row as d (d)}
          {@const items = [
            ...allDayOf(d).map((e) => ({ k: e.id, icon: (e.kind === "memo" ? "pin" : "calendar") as IconName, label: e.title })),
            ...timedOf(d).map((e) => ({ k: e.id, icon: null, label: `${formatMinutes(minutesOf(e.startAt!))} ${e.title}` })),
            ...tasksOf(d).map((x) => ({ k: x.id, icon: (x.status === "done" ? "square-check" : "square") as IconName, label: x.title })),
            ...followsOf(d).map((f) => ({ k: `f-${f.row.id}`, icon: "bell" as IconName, label: `Relancer ${f.title}` })),
            ...proOf(d).map((p) => ({ k: `p-${p.k}`, icon: "wallet" as IconName, label: p.label })),
          ]}
          {@const extra = notesOf(d).length + entriesOf(d).length}
          <button class="cell" class:other={d.slice(0, 7) !== anchor.slice(0, 7)} class:today={d === t}
            onclick={() => { anchor = d; mode = "week"; }}>
            <span class="num">{Number(d.slice(8))}</span>
            {#each items.slice(0, 3) as it (it.k)}<span class="mitem">{#if it.icon}<Icon name={it.icon} size={11} />{/if} {it.label}</span>{/each}
            {#if items.length > 3}<span class="more">+{items.length - 3}</span>{/if}
            {#if extra}<span class="more"><Icon name="file-text" size={11} /> {extra}</span>{/if}
          </button>
        {/each}
      {/each}
    </div>
  {/if}
</section>

{#if dialog}
  <EventDialog event={dialog.event} initial={dialog.initial} onsave={save} ondelete={remove} onnote={openNote}
    oncancel={() => (dialog = null)} />
{/if}

<style>
  .agenda { display: flex; flex-direction: column; gap: 12px; height: 100%; min-height: 0; max-width: var(--view-max); width: 100%; margin: 0 auto; }
  .toolbar { display: flex; align-items: center; gap: var(--sp-2); flex-wrap: wrap; padding: 6px 8px; border-radius: var(--radius); }
  .toolbar h2 { margin: 0 6px; font-size: var(--fs-lg); font-weight: 600; text-transform: capitalize; }
  .nav { display: flex; gap: 4px; }
  button { font: inherit; cursor: pointer; }
  .grow { flex: 1; }

  /* week */
  .week { display: flex; flex-direction: column; flex: 1; min-height: 0; border-radius: var(--radius); overflow: hidden; }
  .head { display: grid; grid-template-columns: 48px repeat(7, 1fr); border-bottom: 1px solid var(--border); }
  .dayhead { border-left: 1px solid var(--border); min-width: 0; }
  .dayhead.today .daylabel { color: var(--accent); font-weight: 700; }
  .daylabel {
    display: block; width: calc(100% - 8px); margin: 4px; background: none; border: none; border-radius: var(--r-sm); padding: 5px;
    text-align: center; color: var(--text-2); font-size: var(--fs-sm); text-transform: capitalize;
  }
  .daylabel:hover { background: var(--surface); color: var(--text); }
  .dayhead.today .daylabel { background: var(--accent-soft); }
  .allday { display: flex; flex-direction: column; gap: 3px; padding: 4px; min-height: 30px; max-height: 120px; overflow: auto; }
  .allday.drop { background: var(--accent-soft); }
  .pdot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
  .chip span { overflow: hidden; text-overflow: ellipsis; }
  .chip {
    display: flex; align-items: center; gap: 4px; text-align: left; width: 100%;
    font-size: var(--fs-xs); padding: 3px 6px; border-radius: var(--r-xs); border: 1px solid var(--border); border-left-width: 3px;
    background: var(--surface-strong); color: var(--text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .chip span { overflow: hidden; text-overflow: ellipsis; }
  .chip.memo { border-color: var(--warn); }
  .chip.event { border-color: var(--accent); }
  .chip.task input { margin: 0; accent-color: var(--accent); }
  .chip.task.done span { text-decoration: line-through; color: var(--text-muted); }
  .chip.note { color: var(--text-muted); }
  .chip.follow { border-color: var(--warn); }
  .chip.pro { border-color: var(--ok); }
  .chip.follow.late { border-color: var(--error); }
  .chip.entry { color: var(--text-muted); cursor: default; }
  .hours { flex: 1; overflow: auto; min-height: 0; }
  .inner { position: relative; display: grid; grid-template-columns: 48px repeat(7, 1fr); }
  .gutter { position: relative; }
  .hour { position: absolute; right: 6px; transform: translateY(-50%); font: var(--fs-2xs) var(--mono); color: var(--text-muted); }
  .col {
    position: relative; border-left: 1px solid var(--border); cursor: cell;
    background-image: repeating-linear-gradient(to bottom, var(--border) 0, var(--border) 1px, transparent 1px, transparent 48px);
  }
  .col.today { background-color: var(--accent-faint); }
  .col.drop { background-color: var(--accent-soft); }
  /* Appointments: tinted block with a solid left edge. */
  .event {
    position: absolute; display: flex; flex-direction: column; align-items: flex-start; gap: 1px;
    padding: 4px 7px; border-radius: var(--r-sm); overflow: hidden; text-align: left; cursor: grab; color: var(--text);
    background: color-mix(in srgb, var(--accent) 20%, var(--panel)); border: none; border-left: 3px solid var(--accent);
    font-size: var(--fs-xs); box-shadow: var(--e-1); transition: transform var(--dur-1), box-shadow var(--dur-2);
  }
  .event:hover { box-shadow: var(--e-2); transform: translateY(-1px); }
  .event.memo { background: color-mix(in srgb, var(--warn) 20%, var(--panel)); border-left-color: var(--warn); }
  .event .time { color: var(--text-2); font: var(--fs-2xs) var(--mono); }
  .etitle { font-weight: 600; line-height: 1.2; }
  .loc { color: var(--text-muted); font-size: 11px; }
  .now { position: absolute; left: 0; right: 0; height: 2px; background: var(--error); pointer-events: none; z-index: 2; }
  .now::before { content: ""; position: absolute; left: -5px; top: -4px; width: 10px; height: 10px; border-radius: 50%; background: var(--error); }

  /* month */
  .month { display: grid; grid-template-columns: repeat(7, 1fr); grid-auto-rows: auto; gap: 4px; flex: 1; min-height: 0; overflow: auto; padding: 8px; border-radius: var(--radius); }
  .mname { text-align: center; color: var(--text-muted); font-size: 12px; padding: 4px; }
  .cell {
    display: flex; flex-direction: column; align-items: stretch; gap: 2px; min-height: 96px; text-align: left; color: var(--text);
    background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-sm); padding: 6px; overflow: hidden;
    transition: border-color var(--dur-2);
  }
  .cell:hover { border-color: color-mix(in srgb, var(--text) 25%, transparent); }
  .cell.other { opacity: 0.45; }
  .cell.today { border-color: color-mix(in srgb, var(--accent) 60%, transparent); background: var(--accent-faint); }
  .num { align-self: flex-start; min-width: 22px; padding: 1px 6px; border-radius: var(--r-pill); font-size: var(--fs-sm); font-weight: 600; text-align: center; }
  .cell.today .num { background: var(--accent); color: var(--on-accent); }
  .mitem { font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--text); }
  .more { font-size: 11px; color: var(--text-muted); }
  .ehab { display: inline-flex; align-items: center; gap: 3px; font-size: var(--fs-2xs); color: var(--text-2); }
</style>
