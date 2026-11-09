<script lang="ts">
  import { groups, toolsByGroup, getCategory, getUnit, getTool } from '../engine';
  import { app, selectCategory, selectTool, openPin, pinKey, togglePin, type Pin } from '../lib/app.svelte';

  let q = $state('');
  const gs = groups();
  const tg = toolsByGroup();
  const needle = $derived(q.trim().toLowerCase());
  const hit = (s: string) => !needle || s.toLowerCase().includes(needle);

  const pinLabel = (p: Pin) => (p.kind === 'tool' ? (getTool(p.tool ?? '')?.name ?? '?') : `${getUnit(p.from ?? '')?.symbol ?? '?'} → ${getUnit(p.to ?? '')?.symbol ?? '?'}`);
  const pinSub = (p: Pin) => (p.kind === 'tool' ? 'tool' : (getCategory(p.cat ?? '')?.name ?? ''));
  const pinOn = (p: Pin) => (p.kind === 'tool' ? app.view === 'tool' && app.tool === p.tool : app.view === 'cat' && app.from === p.from && app.to === p.to);
</script>

<nav class="rail" aria-label="Categories and tools">
  <label class="sr" for="rs">Search categories and tools</label>
  <input id="rs" type="search" placeholder="Search…" bind:value={q} autocomplete="off" />

  {#if !needle}
    <button type="button" class="batchbtn" class:on={app.view === 'batch'} onclick={() => (app.view = 'batch')}>Batch mode</button>
  {/if}

  {#if app.pins.length && !needle}
    <h3>Pinned</h3>
    <ul>
      {#each app.pins as p (pinKey(p))}
        <li class="pinrow">
          <button type="button" class:on={pinOn(p)} onclick={() => openPin(p)}><span>{pinLabel(p)}</span><em class="mono">{pinSub(p)}</em></button>
          <button type="button" class="x" aria-label="Unpin {pinLabel(p)}" onclick={() => togglePin(p)}>×</button>
        </li>
      {/each}
    </ul>
  {/if}

  <h2 class="sec">Units</h2>
  {#each gs as g (g.name)}
    {@const cs = g.categories.filter((c) => hit(c.name) || hit(g.name))}
    {#if cs.length}
      <details open={!!needle || g.categories.some((c) => c.id === app.cat && app.view === 'cat')}>
        <summary>{g.name}<span class="n mono">{g.categories.length}</span></summary>
        <ul>
          {#each cs as c (c.id)}
            <li><button type="button" class:on={app.view === 'cat' && c.id === app.cat} aria-current={app.view === 'cat' && c.id === app.cat ? 'true' : undefined} onclick={() => selectCategory(c.id)}>{c.name}</button></li>
          {/each}
        </ul>
      </details>
    {/if}
  {/each}

  <h2 class="sec">Tools</h2>
  {#each tg as g (g.group)}
    {@const ts = g.tools.filter((t) => hit(t.name) || hit(g.group) || hit(t.blurb))}
    {#if ts.length}
      <details open={!!needle || g.tools.some((t) => t.id === app.tool && app.view === 'tool')}>
        <summary>{g.group}<span class="n mono">{g.tools.length}</span></summary>
        <ul>
          {#each ts as t (t.id)}
            <li><button type="button" class:on={app.view === 'tool' && t.id === app.tool} aria-current={app.view === 'tool' && t.id === app.tool ? 'true' : undefined} onclick={() => selectTool(t.id)}>{t.name}</button></li>
          {/each}
        </ul>
      </details>
    {/if}
  {/each}
</nav>

<style>
  .rail { display: flex; flex-direction: column; gap: .15rem; }
  input[type="search"] { width: 100%; padding: .55rem .7rem; margin-bottom: .5rem; background: var(--panel); border: 1px solid var(--line); border-radius: calc(var(--r) - 2px); }
  h3, .sec { margin: 1rem 0 .3rem; font: 500 .66rem/1 var(--mono); letter-spacing: .12em; text-transform: uppercase; color: var(--muted); }
  .sec { color: var(--ink); border-top: 1px solid var(--line); padding-top: .8rem; font-size: .7rem; }
  summary { cursor: pointer; list-style: none; padding: .4rem .2rem; font-weight: 600; font-size: .85rem; display: flex; justify-content: space-between; align-items: baseline; }
  summary::-webkit-details-marker { display: none; }
  summary::before { content: "▸"; color: var(--muted); margin-right: .45rem; font-size: .7rem; }
  details[open] > summary::before { content: "▾"; }
  summary:focus-visible { outline: 2px solid var(--focus); outline-offset: -2px; }
  .n { font-size: .66rem; color: var(--muted); margin-left: auto; }
  ul { list-style: none; margin: 0 0 .3rem; padding: 0; display: flex; flex-direction: column; }
  button { all: unset; box-sizing: border-box; width: 100%; padding: .4rem .6rem; border-left: 2px solid transparent; cursor: pointer; font-size: .9rem; }
  button:hover { background: var(--panel2); }
  button.on { border-left-color: var(--accent); background: var(--panel); font-weight: 600; }
  button:focus-visible { outline: 2px solid var(--focus); outline-offset: -2px; }
  .batchbtn { border: 1px solid var(--line); border-radius: calc(var(--r) - 2px); border-left-width: 1px; text-align: center; margin-bottom: .3rem; }
  .pinrow { display: flex; }
  .pinrow button:first-child { display: flex; justify-content: space-between; gap: .5rem; }
  .pinrow em { font-style: normal; font-size: .64rem; color: var(--muted); }
  .pinrow .x { width: 2rem; text-align: center; color: var(--muted); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
