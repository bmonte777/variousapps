<script lang="ts">
  import { getUnit } from '../engine';
  import { app, type HistoryItem } from '../lib/app.svelte';

  function restore(h: HistoryItem) {
    if (!getUnit(h.from) || !getUnit(h.to)) return;
    app.cat = h.cat; app.from = h.from; app.to = h.to; app.text = h.text;
  }
  const sym = (uid: string) => getUnit(uid)?.symbol ?? '';
</script>

{#if app.history.length}
  <section class="hist" aria-label="History">
    <div class="row"><h3>History</h3><button type="button" class="clear" onclick={() => (app.history = [])}>Clear</button></div>
    <ul>
      {#each app.history as h (h.t)}
        <li><button type="button" onclick={() => restore(h)}>
          <span class="mono">{h.text} {sym(h.from)}</span><span class="eq">=</span><span class="mono r">{h.result} {sym(h.to)}</span>
        </button></li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  .hist { margin-top: 1.6rem; }
  .row { display: flex; justify-content: space-between; align-items: baseline; }
  h3 { margin: 0 0 .4rem; font: 500 .72rem/1 var(--mono); letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }
  .clear { all: unset; font: 500 .72rem var(--mono); color: var(--muted); cursor: pointer; text-decoration: underline; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { border-bottom: 1px solid var(--line); }
  li button { all: unset; box-sizing: border-box; display: flex; gap: .6rem; width: 100%; padding: .45rem .2rem; cursor: pointer; font-size: .82rem; flex-wrap: wrap; }
  li button:focus-visible { outline: 2px solid var(--focus); outline-offset: -2px; }
  .eq { color: var(--muted); }
  .r { margin-left: auto; font-variant-numeric: tabular-nums; }
</style>
