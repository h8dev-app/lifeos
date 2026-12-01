<script lang="ts">
  import Icon from "./Icon.svelte";
  import CategoryIcon from "./CategoryIcon.svelte";
  import type { RecentEntry } from "../lib/db/entries";
  import type { Category } from "../lib/types";
  import { formatEntryData } from "../lib/format";
  import { formatWhen } from "../lib/clock";
  import { app } from "../lib/app.svelte";

  let {
    entries,
    categories,
    ondelete,
    bare = false,
  }: { entries: RecentEntry[]; categories: Category[]; ondelete: (id: string) => void; bare?: boolean } = $props();

  const byId = $derived(new Map(categories.map((c) => [c.id, c])));
  const subName = (id: string) => app.habitSubs.find((s) => s.id === id)?.name;
</script>

<section>
  {#if !bare}<h2>Dernières entrées</h2>{/if}
  {#if entries.length === 0}
    <p class="empty">Rien de noté pour l'instant. Essaie <code>/sport course 5km 28min</code>.</p>
  {:else}
    <ul>
      {#each entries as e (e.id)}
        {@const cat = byId.get(e.categoryId)}
        <li>
          <CategoryIcon icon={cat?.icon} color={cat?.color} />
          <span class="name">{cat?.name ?? "?"}{#if e.subId && subName(e.subId)} › {subName(e.subId)}{/if}</span>
          <span class="data">{cat ? formatEntryData(cat, e.data) : ""}</span>
          <span class="when">{formatWhen(e.occurredAt)}</span>
          <button title="Retirer du journal" aria-label="Retirer {cat?.name ?? ''} du {formatWhen(e.occurredAt)}" onclick={() => ondelete(e.id)}><Icon name="trash-2" size={14} /></button>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  section { min-width: 0; }
  h2 { font-size: 13px; font-weight: 600; color: var(--text-muted); }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  li {
    display: grid;
    grid-template-columns: 18px minmax(110px, auto) 1fr auto 24px;
    align-items: center;
    gap: 10px;
    padding: 8px 12px;
    background: var(--surface);
    border-radius: 8px;
  }
  .name { font-weight: 600; }
  .data { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .when { color: var(--text-muted); font-size: 13px; font-variant-numeric: tabular-nums; }
  button {
    display: grid; place-items: center; width: 24px; height: 24px; padding: 0; border-radius: 6px;
    background: none; border: none; color: var(--text-muted); cursor: pointer;
    opacity: 0.35; transition: opacity 0.15s;
  }
  li:hover button, button:focus-visible { opacity: 1; }
  button:hover { color: var(--error); }
  .empty { color: var(--text-muted); }
  code { font-family: var(--mono); color: var(--text); }
</style>
