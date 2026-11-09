<script lang="ts">
  import { groups } from '../engine';
  import { app, selectCategory } from '../lib/app.svelte';
  const gs = groups();
</script>

<nav class="rail" aria-label="Categories">
  {#each gs as g (g.name)}
    <h3>{g.name}</h3>
    <ul>
      {#each g.categories as c (c.id)}
        <li><button type="button" class:on={c.id === app.cat} aria-current={c.id === app.cat ? 'true' : undefined} onclick={() => selectCategory(c.id)}>{c.name}</button></li>
      {/each}
    </ul>
  {/each}
</nav>

<style>
  .rail { display: flex; flex-direction: column; gap: .2rem; }
  h3 { margin: 1rem 0 .3rem; font: 500 .66rem/1 var(--mono); letter-spacing: .12em; text-transform: uppercase; color: var(--muted); }
  h3:first-child { margin-top: 0; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  button { all: unset; box-sizing: border-box; width: 100%; padding: .45rem .6rem; border-left: 2px solid transparent; cursor: pointer; font-size: .92rem; }
  button:hover { background: var(--panel2); }
  button.on { border-left-color: var(--accent); background: var(--panel); font-weight: 600; }
  button:focus-visible { outline: 2px solid var(--focus); outline-offset: -2px; }
</style>
