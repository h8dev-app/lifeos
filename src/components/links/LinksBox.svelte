<script lang="ts">
  import Icon from "../Icon.svelte";
  import LinkPicker from "./LinkPicker.svelte";
  import { app, done, guard, reloadTasks, say } from "../../lib/app.svelte";
  import { addLink, listLinksOf, removeLink } from "../../lib/db/links";
  import { addTask } from "../../lib/db/tasks";
  import { parseTaskArgs } from "../../lib/parsing/task";
  import { today } from "../../lib/dates";
  import { invalidateLinkIndex, linkIndex } from "../../lib/links/index";
  import { KINDS, KIND_ORDER, refKey, type LinkItem, type LinkKind, type LinkRef } from "../../lib/links/links";
  import { openItem } from "../../lib/links/open";
  import { focusOnMount } from "../../lib/ui/focus";

  // "Liens" of an item: what it is connected to in the other tabs (a click
  // opens it), "Lier…" to connect anything, "Tâche liée" to create a task
  // already connected ("Relancer Dupont @lundi").
  let { self, hide = [], onnavigate }: {
    self: LinkRef;
    /** Kinds shown elsewhere on the page (a goal's steps). */
    hide?: LinkKind[];
    /** Before opening a linked item (close the dialog). */
    onnavigate?: () => void;
  } = $props();

  let refs = $state<LinkRef[]>([]);
  let items = $state<LinkItem[]>([]);
  let picking = $state<DOMRect | null>(null);
  let taskText = $state<string | null>(null);

  async function load() {
    const s = self;
    invalidateLinkIndex();
    const [r, idx] = await Promise.all([guard(() => listLinksOf(s)), guard(() => linkIndex())]);
    if (r) refs = r;
    if (idx) items = idx;
  }
  $effect(() => {
    void self.id;
    void app.linksVersion;
    void load();
  });

  const byKey = $derived(new Map(items.map((i) => [refKey(i), i])));
  const shown = $derived(
    refs.filter((r) => !hide.includes(r.kind)).map((r) => byKey.get(refKey(r))).filter((i): i is LinkItem => !!i)
      .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || Number(!!a.done) - Number(!!b.done)),
  );
  const exclude = $derived(new Set([refKey(self), ...refs.map(refKey)]));

  async function pick(i: LinkItem) {
    picking = null;
    if (await done(() => addLink(self, i))) {
      app.linksVersion++;
      if (i.kind === "task" || self.kind === "task") app.goalsVersion++;
    }
  }
  async function unlink(i: LinkItem) {
    if (!(await done(() => removeLink(self, i)))) return;
    app.linksVersion++;
    app.goalsVersion++;
    say(`Lien avec « ${i.title} » retiré.`, "ok", { label: "Annuler", run: async () => { await addLink(self, i); app.linksVersion++; app.goalsVersion++; } });
  }
  function open(i: LinkItem) {
    onnavigate?.();
    openItem(i);
  }
  async function createTask() {
    const text = taskText?.trim();
    if (!text) { taskText = null; return; }
    const ok = await done(async () => {
      const p = parseTaskArgs(text);
      if ("error" in p) throw new Error(p.error);
      const id = await addTask({
        title: p.title, dueDate: p.dueDate, plannedFor: p.dueDate ?? today(),
        goalId: self.kind === "goal" ? self.id : null, projectId: self.kind === "project" ? self.id : null,
      });
      if (self.kind !== "goal" && self.kind !== "project") await addLink({ kind: "task", id }, self);
      await reloadTasks();
    });
    if (!ok) return;
    taskText = null;
    invalidateLinkIndex();
    app.linksVersion++;
    app.goalsVersion++;
    say("Tâche liée créée.", "ok");
  }
</script>

<div class="links">
  <span class="label"><Icon name="link" size={13} /> Liens</span>
  <div class="chips">
    {#each shown as i (i.kind + i.id)}
      <span class="chip" class:done={i.done}>
        <button type="button" class="go" onclick={() => open(i)} title="{KINDS[i.kind].label} · ouvrir">
          <Icon name={KINDS[i.kind].icon} size={13} /><span class="t">{i.title}</span>{#if i.hint}<small>{i.hint}</small>{/if}
        </button>
        <button type="button" class="x" onclick={() => unlink(i)} aria-label="Retirer le lien avec {i.title}" title="Retirer le lien"><Icon name="x" size={11} /></button>
      </span>
    {/each}
    <button type="button" class="add" onclick={(e) => (picking = e.currentTarget.getBoundingClientRect())}><Icon name="plus" size={12} /> Lier…</button>
    {#if self.kind !== "task"}
      {#if taskText === null}
        <button type="button" class="add" onclick={() => (taskText = "")}><Icon name="square-check" size={12} /> Tâche liée</button>
      {:else}
        <input class="tin" bind:value={taskText} use:focusOnMount placeholder="Relancer, envoyer le devis… @lundi"
          onkeydown={(e) => { if (e.key === "Enter") { e.preventDefault(); createTask(); } if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); taskText = null; } }}
          onblur={() => { if (!taskText?.trim()) taskText = null; }} aria-label="Nouvelle tâche liée" />
      {/if}
    {/if}
  </div>
</div>

{#if picking}
  <LinkPicker {items} {exclude} anchor={picking} onpick={pick} onclose={() => (picking = null)}
    only={hide.length ? KIND_ORDER.filter((k) => !hide.includes(k)) : null} />
{/if}

<style>
  .links { display: flex; align-items: flex-start; gap: 10px; }
  .label { display: inline-flex; align-items: center; gap: 5px; margin-top: 5px; font-size: var(--fs-xs); color: var(--text-muted); white-space: nowrap; }
  .chips { display: flex; flex-wrap: wrap; gap: 5px; min-width: 0; flex: 1; }
  .chip { display: inline-flex; align-items: center; max-width: 100%; border-radius: var(--r-pill); border: 1px solid var(--border); background: var(--surface); }
  .chip.done { opacity: 0.6; }
  .go { display: inline-flex; align-items: center; gap: 5px; min-width: 0; padding: 3px 4px 3px 9px; border: none; background: none; color: var(--text); font: inherit; font-size: var(--fs-xs); cursor: pointer; }
  .go:hover .t { color: var(--accent); }
  .go :global(svg) { flex-shrink: 0; color: var(--text-muted); }
  .t { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 200px; }
  .go small { color: var(--text-muted); font-size: var(--fs-2xs); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 110px; }
  .x { display: grid; place-items: center; padding: 3px 7px 3px 3px; border: none; background: none; color: var(--text-muted); cursor: pointer; }
  .x:hover { color: var(--error); }
  .add { display: inline-flex; align-items: center; gap: 4px; padding: 3px 9px; border-radius: var(--r-pill); border: 1px dashed var(--border); background: none; color: var(--text-2); font: inherit; font-size: var(--fs-xs); cursor: pointer; }
  .add:hover { color: var(--text); border-color: var(--accent); }
  .tin { min-width: 220px; padding: 3px 10px; border-radius: var(--r-pill); border: 1px solid var(--accent); background: var(--surface); color: var(--text); font: inherit; font-size: var(--fs-xs); outline: none; }
</style>
