<script lang="ts">
  import { onMount } from "svelte";
  import Icon from "./Icon.svelte";
  import Select from "./Select.svelte";
  import CategoryIcon from "./CategoryIcon.svelte";
  import { app, guard, reloadEntries, say } from "../lib/app.svelte";
  import { addEntry, listRecentEntries } from "../lib/db/entries";
  import { entryToast } from "../lib/format";
  import { parseDistance, parseDuration, parseMoney, parseNumber } from "../lib/parsing/units";
  import { portal } from "../lib/ui/portal";
  import { addDays, today } from "../lib/dates";
  import type { Category, EntryData } from "../lib/types";

  // Log a habit in two clicks ("je suis allé à la salle"): fields of the
  // habit, all optional, with what was typed before as suggestions.
  let { categoryId = null, onclose }: { categoryId?: string | null; onclose: () => void } = $props();

  // svelte-ignore state_referenced_locally
  let catId = $state(categoryId ?? app.categories.find((c) => !c.isSystem)?.id ?? "");
  const category = $derived<Category | undefined>(app.categories.find((c) => c.id === catId));
  let values = $state<Record<string, string>>({});
  // Sub-habit (Sport › Salle…), chosen with the pills.
  let subId = $state<string | null>(null);
  const subs = $derived(app.habitSubs.filter((s) => s.habitId === catId));
  $effect(() => { if (subId && !subs.some((s) => s.id === subId)) subId = null; });
  let day = $state<"today" | "yesterday">("today");
  let suggestions = $state<Record<string, string[]>>({});
  let first: HTMLElement | undefined = $state();

  onMount(() => first?.focus());

  // Earlier text values of this habit (e.g. "salle", "course") as one-click choices.
  $effect(() => {
    const c = category;
    values = {};
    if (!c) return;
    guard(() => listRecentEntries(80)).then((list) => {
      const out: Record<string, string[]> = {};
      for (const f of c.schema.fields.filter((x) => x.type === "text")) {
        const seen = new Set<string>();
        for (const e of list ?? []) {
          const v = e.categoryId === c.id ? e.data[f.key] : undefined;
          if (typeof v === "string" && v.trim() && !seen.has(v.trim().toLowerCase())) {
            seen.add(v.trim().toLowerCase());
            (out[f.key] ??= []).push(v.trim());
          }
        }
        if (out[f.key]) out[f.key] = out[f.key].slice(0, 6);
      }
      suggestions = out;
    });
  });

  const UNIT_HINT: Record<string, string> = { distance: "ex. 5km", duration: "ex. 1h30", money: "ex. 12€", number: "nombre" };

  function parse(): { data: EntryData } | { error: string } {
    const data: EntryData = {};
    for (const f of category?.schema.fields ?? []) {
      const raw = (values[f.key] ?? "").trim();
      if (!raw) continue;
      if (f.type === "text") { data[f.key] = raw; continue; }
      const v = f.type === "distance" ? parseDistance(raw.replace(/\s+/g, "")) ?? parseDistance(`${raw}km`)
        : f.type === "duration" ? parseDuration(raw.replace(/\s+/g, "")) ?? parseDuration(`${raw}min`)
        : f.type === "money" ? parseMoney(raw.replace(/\s+/g, "")) ?? parseMoney(`${raw}€`)
        : parseNumber(raw, f.unit) ?? (Number.isFinite(Number(raw.replace(",", "."))) ? Number(raw.replace(",", ".")) : null);
      if (v === null) return { error: `${f.label} : « ${raw} » non compris (${UNIT_HINT[f.type]}).` };
      data[f.key] = v;
    }
    return { data };
  }

  async function save(e: SubmitEvent) {
    e.preventDefault();
    if (!category) return;
    const parsed = parse();
    if ("error" in parsed) { say(parsed.error, "error"); return; }
    const data = parsed.data;
    // Yesterday: noon, so it lands on that day whatever the time zone.
    const at = day === "today" ? new Date().toISOString() : new Date(`${addDays(today(), -1)}T12:00:00`).toISOString();
    const c = category;
    const ok = await guard(async () => {
      await addEntry(c.id, data, "manual", at, subId);
      await reloadEntries();
      return true;
    });
    if (ok) {
      const sub = subs.find((s) => s.id === subId);
      say(sub ? `${c.name} › ${sub.name} +1` : entryToast(c, data), "ok");
      onclose();
    }
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onclose(); }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
<div class="backdrop" use:portal onclick={onclose} {onkeydown}>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <div class="dialog glass-strong" role="dialog" aria-modal="true" aria-labelledby="qe-title" tabindex="-1" onclick={(e) => e.stopPropagation()}>
    <form onsubmit={save}>
      <h2 id="qe-title">
        {#if category}<CategoryIcon icon={category.icon} color={category.color} size={18} />{/if}
        Noter une habitude
      </h2>

      {#if !categoryId}
        <div class="field"><span class="label">Habitude</span>
          <Select label="Habitude" bind:value={catId}
            options={app.categories.filter((c) => !c.isSystem).map((c) => ({ value: c.id, label: c.name, color: c.color ?? undefined }))} />
        </div>
      {/if}

      {#if subs.length}
        <div class="field"><span class="label">Quoi</span>
          <div class="sugg">
            <button type="button" class:on={subId === null} onclick={() => (subId = null)}>{category?.name}</button>
            {#each subs as s (s.id)}
              <button type="button" class:on={subId === s.id} onclick={() => (subId = s.id)}>{s.name}</button>
            {/each}
          </div>
        </div>
      {/if}

      <div class="seg" role="radiogroup" aria-label="Quand">
        <button type="button" role="radio" aria-checked={day === "today"} class:on={day === "today"} onclick={() => (day = "today")}>Aujourd'hui</button>
        <button type="button" role="radio" aria-checked={day === "yesterday"} class:on={day === "yesterday"} onclick={() => (day = "yesterday")}>Hier</button>
      </div>

      {#if category}
        {#each category.schema.fields as f, i (f.key)}
          <label class="field">
            <span class="label">{f.label} <small>(facultatif)</small></span>
            {#if i === 0}
              <input bind:this={first} bind:value={values[f.key]} placeholder={f.type === "text" ? (f.key === "activity" ? "ex. salle, course, natation" : "") : UNIT_HINT[f.type]} autocomplete="off" />
            {:else}
              <input bind:value={values[f.key]} placeholder={f.type === "text" ? "" : UNIT_HINT[f.type]} autocomplete="off" />
            {/if}
          </label>
          {#if suggestions[f.key]?.length}
            <div class="sugg">
              {#each suggestions[f.key] as s (s)}
                <button type="button" class:on={values[f.key] === s} onclick={() => (values[f.key] = s)}>{s}</button>
              {/each}
            </div>
          {/if}
        {/each}
        {#if category.schema.fields.length === 0}
          <p class="hint">Cette habitude n'a pas de détails : elle sera simplement notée.</p>
        {/if}
        <p class="hint">
          Depuis la barre aussi : <code>/{category.slug}</code>{#if category.schema.fields.length}{" "}suivi des détails, ex.{" "}<code>/{category.slug} {category.slug === "sport" ? "salle 1h30" : "…"}</code>{/if}
        </p>
      {/if}

      <div class="actions">
        <span class="grow"></span>
        <button type="button" onclick={onclose}>Annuler</button>
        <button type="submit" class="primary" disabled={!category}><Icon name="check" size={14} /> Noter</button>
      </div>
    </form>
  </div>
</div>

<style>
  .backdrop { position: fixed; inset: 0; z-index: var(--z-dialog); background: var(--backdrop); display: flex; align-items: flex-start; justify-content: center; padding-top: 12vh; }
  .dialog { width: min(420px, calc(100% - 32px)); border-radius: var(--radius); padding: 20px; max-height: 80vh; overflow: auto; }
  form { display: flex; flex-direction: column; gap: 8px; }
  h2 { display: flex; align-items: center; gap: 8px; margin: 0 0 6px; font-size: 18px; }
  .label { display: block; color: var(--text-muted); font-size: 13px; margin: 4px 0; }
  .label small { font-size: 11px; }
  .field { display: flex; flex-direction: column; }
  .field :global(.select) { display: flex; }
  .field :global(.trigger) { padding: 8px 11px; }
  input { background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 8px 11px; color: var(--text); font: inherit; outline: none; }
  input:focus { border-color: var(--accent); }
  .seg { display: flex; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; }
  .seg button { flex: 1; border: none; background: transparent; color: var(--text-muted); padding: 7px; font: inherit; cursor: pointer; }
  .seg button.on { background: var(--surface-strong); color: var(--text); }
  .sugg { display: flex; flex-wrap: wrap; gap: 6px; }
  .sugg button { padding: 3px 10px; border-radius: 999px; border: 1px solid var(--border); background: var(--surface); color: var(--text-muted); font: inherit; font-size: 12px; cursor: pointer; }
  .sugg button.on, .sugg button:hover { color: var(--text); border-color: var(--accent); }
  .hint { margin: 2px 0 0; color: var(--text-muted); font-size: 12px; }
  code { font-family: var(--mono); color: var(--text); }
  .actions { display: flex; align-items: center; gap: 8px; margin-top: 10px; }
  .grow { flex: 1; }
  .actions button { display: inline-flex; align-items: center; gap: 6px; background: var(--surface); border: 1px solid var(--border); color: var(--text); border-radius: 8px; padding: 7px 14px; cursor: pointer; font: inherit; font-size: 14px; }
  .primary { border-color: var(--accent) !important; color: var(--accent) !important; }
  .primary:disabled { opacity: 0.4; cursor: default; }
</style>
