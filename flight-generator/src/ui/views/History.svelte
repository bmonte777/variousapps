<script lang="ts">
  import { HAULS } from '../../lib/engine/generate.ts';
  import * as U from '../../lib/engine/units.ts';
  import { history, openSet } from '../../lib/state.svelte.ts';
  import Icon from '../Icon.svelte';

  let confirm = $state(false);
  const fmt = (t: number) => new Date(t).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
</script>

<div class="hist">
  <header class="row">
    <div class="grow">
      <span class="label">History</span>
      <h2 class="display">{history.sets.length} saved {history.sets.length === 1 ? 'set' : 'sets'}</h2>
    </div>
    {#if history.sets.length}
      {#if confirm}
        <button class="btn" onclick={() => (confirm = false)}>Keep</button>
        <button class="btn danger" onclick={() => { history.clear(); confirm = false; }}><Icon name="trash" size={16} /> Clear all</button>
      {:else}
        <button class="btn ghost" onclick={() => (confirm = true)}><Icon name="trash" size={16} /> Clear</button>
      {/if}
    {/if}
  </header>

  {#if !history.sets.length}
    <div class="card emptyh"><Icon name="history" size={28} /><p class="muted">Every set you generate is kept here (the last 80). Tap one to open it again, export it or fly it.</p></div>
  {:else}
    <ul>
      {#each history.sets as s (s.id)}
        <li class="card item">
          <button class="open" onclick={() => openSet(s)}>
            <div class="top">
              <span class="tiny muted num">{fmt(s.at)}</span>
              <span class="badge {s.haul === 'mix' ? 'medium' : s.haul}">{s.haul === 'mix' ? 'Mix' : HAULS[s.haul].short}</span>
            </div>
            <div class="t"><b>{s.flights.length} × {s.aircraft}</b> <span class="muted">· {s.route}</span></div>
            <div class="codes num">{s.flights.map((f) => `${f.dep.icao}–${f.arr.icao}`).join('  ')}</div>
            <div class="tiny muted num">{U.nm(s.flights.reduce((a, f) => a + f.distanceNm, 0))} · {U.hmMin(s.flights.reduce((a, f) => a + f.eteMin, 0))}</div>
          </button>
          <button class="btn icon ghost del" aria-label="Delete this set" onclick={() => history.remove(s.id)}><Icon name="close" size={16} /></button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .hist { display: flex; flex-direction: column; gap: 14px; max-width: 900px; }
  h2 { margin: 2px 0 0; font-size: 28px; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 10px; }
  .item { display: flex; align-items: flex-start; }
  .open { flex: 1; min-width: 0; text-align: left; background: transparent; border: 0; padding: 14px 6px 14px 16px; display: flex; flex-direction: column; gap: 4px; }
  .top { display: flex; justify-content: space-between; align-items: center; }
  .t { font-size: 14.5px; }
  .codes { font-size: 12.5px; color: var(--accent2); word-spacing: 2px; line-height: 1.5; }
  .del { margin: 8px 8px 0 0; }
  .emptyh { padding: 30px; display: flex; gap: 14px; align-items: center; color: var(--muted); }
  .emptyh p { margin: 0; }
  :global(.btn.danger) { background: var(--danger); border-color: var(--danger); color: #fff; }
</style>
