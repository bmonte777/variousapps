<script lang="ts">
  import { groups, toolsByGroup } from './engine';
  import { app, persist, selectCategory, selectTool, effectiveTheme, STYLES } from './lib/app.svelte';
  import { platform, setAlwaysOnTop, pasteConvert, initPlatform } from './lib/platform';
  import TypeGo from './ui/TypeGo.svelte';
  import Rail from './ui/Rail.svelte';
  import Converter from './ui/Converter.svelte';
  import ToolPanel from './ui/ToolPanel.svelte';
  import Batch from './ui/Batch.svelte';
  import History from './ui/History.svelte';

  const gs = groups();
  const tg = toolsByGroup();
  let theme = $state(effectiveTheme());
  let onTop = $state(false);

  $effect(() => {
    const root = document.documentElement;
    root.setAttribute('data-style', app.style);
    if (app.theme) root.setAttribute('data-theme', app.theme);
    else root.removeAttribute('data-theme');
    theme = effectiveTheme();
  });
  $effect(() => {
    JSON.stringify(app); // track every field
    persist();
  });
  $effect(() => { void initPlatform(); });
  function toggleTheme() {
    app.theme = effectiveTheme() === 'dark' ? 'light' : 'dark';
  }
  const pickValue = $derived(app.view === 'batch' ? 'batch' : app.view === 'tool' ? `tool:${app.tool}` : `cat:${app.cat}`);
  function pick(v: string) {
    if (v === 'batch') app.view = 'batch';
    else if (v.startsWith('tool:')) selectTool(v.slice(5));
    else selectCategory(v.slice(4));
  }
  async function toggleTop() {
    onTop = !onTop;
    await setAlwaysOnTop(onTop);
  }
  const styleInfo = $derived(STYLES.find((s) => s.id === app.style)!);
</script>

<div class="shell">
  <header class="top">
    <h1>Converter</h1>
    <TypeGo />
    <details class="set">
      <summary aria-label="Settings">Settings</summary>
      <div class="pop">
        <label for="lk">Look</label>
        <select id="lk" bind:value={app.style}>
          {#each STYLES as s (s.id)}<option value={s.id}>{s.name}</option>{/each}
        </select>
        <p class="hint">{styleInfo.blurb}</p>
        <label for="dm">Decimal mark</label>
        <select id="dm" bind:value={app.decimal}>
          <option value="comma">Comma (1 234,5)</option>
          <option value="point">Point (1,234.5)</option>
        </select>
        <label for="sg">Significant digits</label>
        <select id="sg" bind:value={app.sig}>
          {#each [4, 6, 8, 10, 12, 15] as n}<option value={n}>{n}</option>{/each}
        </select>
        {#if platform.desktop}
          <button type="button" class="wide" aria-pressed={onTop} onclick={toggleTop}>{onTop ? 'Stop keeping on top' : 'Keep window on top'}</button>
          <button type="button" class="wide" onclick={() => pasteConvert()}>Convert clipboard</button>
          <p class="hint">Global shortcut: Ctrl + Alt + C shows or hides this window. Closing it keeps the app in the tray.</p>
        {/if}
        <p class="ver mono">Version {__APP_VERSION__}</p>
      </div>
    </details>
    <button class="mode" type="button" onclick={toggleTheme}>{theme === 'dark' ? 'Day mode' : 'Night mode'}</button>
  </header>

  <div class="body">
    <aside class="side"><Rail /></aside>
    <main>
      <div class="pick">
        <label for="cat" class="sr">Category or tool</label>
        <select id="cat" value={pickValue} onchange={(e) => pick(e.currentTarget.value)}>
          <option value="batch">Batch mode</option>
          {#each gs as g (g.name)}
            <optgroup label="Units · {g.name}">
              {#each g.categories as c (c.id)}<option value="cat:{c.id}">{c.name}</option>{/each}
            </optgroup>
          {/each}
          {#each tg as g (g.group)}
            <optgroup label="Tools · {g.group}">
              {#each g.tools as t (t.id)}<option value="tool:{t.id}">{t.name}</option>{/each}
            </optgroup>
          {/each}
        </select>
      </div>

      {#if app.quick}
        <div class="quick" role="status">
          <span class="mono">{app.quick}</span>
          <button type="button" aria-label="Dismiss" onclick={() => (app.quick = '')}>×</button>
        </div>
      {/if}

      {#if app.view === 'tool'}
        <ToolPanel />
      {:else if app.view === 'batch'}
        <Batch />
      {:else}
        <Converter />
        <History />
      {/if}
    </main>
  </div>
</div>

<style>
  .shell { min-height: 100dvh; display: flex; flex-direction: column;
    padding-left: env(safe-area-inset-left, 0px); padding-right: env(safe-area-inset-right, 0px); }
  .top { display: flex; flex-wrap: wrap; align-items: center; gap: .7rem 1rem; padding: calc(.8rem + env(safe-area-inset-top, 0px)) 1rem .8rem; border-bottom: 1px solid var(--line); background: var(--bg); position: sticky; top: 0; z-index: 5; }
  h1 { margin: 0; font: 700 1.35rem/1 var(--display); letter-spacing: -.01em; }
  .mode, summary { font: 500 .78rem/1 var(--mono); padding: .7rem .9rem; border: 1px solid var(--line); background: var(--panel); border-radius: calc(var(--r) - 2px); cursor: pointer; list-style: none; }
  summary::-webkit-details-marker { display: none; }
  .mode:hover, summary:hover { border-color: var(--accent); }
  .set { position: relative; }
  .pop { position: absolute; right: 0; top: calc(100% + .4rem); z-index: 10; width: 17rem; max-width: calc(100vw - 2rem); background: var(--panel); border: 1px solid var(--line); border-radius: var(--r); padding: .9rem; display: flex; flex-direction: column; gap: .35rem; box-shadow: 0 8px 24px rgb(0 0 0 / .18); }
  .pop label { font: 500 .66rem/1 var(--mono); letter-spacing: .1em; text-transform: uppercase; color: var(--muted); margin-top: .4rem; }
  .pop select, .pop .wide { padding: .5rem; background: var(--bg); border: 1px solid var(--line); border-radius: calc(var(--r) - 2px); }
  .pop .wide { margin-top: .4rem; text-align: center; }
  .pop .wide[aria-pressed="true"] { border-color: var(--accent); color: var(--accent); }
  .hint { margin: .2rem 0 0; font-size: .76rem; color: var(--muted); line-height: 1.4; }
  .ver { margin: .6rem 0 0; font-size: .7rem; color: var(--muted); }
  .body { flex: 1; display: grid; grid-template-columns: 14rem minmax(0, 1fr); gap: 1.6rem; padding: 1.2rem 1rem calc(2rem + env(safe-area-inset-bottom, 0px)); max-width: 1240px; width: 100%; margin: 0 auto; }
  .side { position: sticky; top: 5.2rem; align-self: start; max-height: calc(100dvh - 6.5rem); overflow-y: auto; padding-right: .3rem; }
  .pick { display: none; }
  .pick select { width: 100%; padding: .7rem; background: var(--panel); border: 1px solid var(--line); border-radius: calc(var(--r) - 2px); margin-bottom: 1rem; font-weight: 600; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .quick { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 1rem; padding: .9rem 1rem; background: var(--panel); border: 1px solid var(--accent); border-radius: var(--r); font-size: 1.1rem; overflow-wrap: anywhere; }
  .quick button { all: unset; cursor: pointer; padding: 0 .4rem; color: var(--muted); font-size: 1.3rem; }
  .quick button:focus-visible { outline: 2px solid var(--focus); }
  @media (max-width: 860px) {
    .body { grid-template-columns: 1fr; }
    .side { display: none; }
    .pick { display: block; }
  }
</style>
