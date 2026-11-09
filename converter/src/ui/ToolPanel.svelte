<script lang="ts">
  import { getTool, type Field, type Opt } from '../engine';
  import { app, isPinned, togglePin } from '../lib/app.svelte';

  const tool = $derived(getTool(app.tool) ?? getTool('currency')!);
  const values = $derived.by(() => {
    const saved = app.toolValues[tool.id] ?? {};
    const v: Record<string, string> = {};
    for (const f of tool.fields) v[f.id] = saved[f.id] ?? f.default;
    return v;
  });
  const result = $derived(tool.run(values, { decimal: app.decimal, sig: app.sig }));
  let status = $state('');
  let busy = $state(false);
  let copied = $state('');

  const visible = (f: Field) => !f.when || f.when.in.includes(values[f.when.field]);
  const options = (f: Field): Opt[] => (typeof f.options === 'function' ? f.options() : (f.options ?? []));

  function set(id: string, value: string) {
    app.toolValues = { ...app.toolValues, [tool.id]: { ...(app.toolValues[tool.id] ?? {}), [id]: value } };
  }
  function reset() {
    const t = { ...app.toolValues };
    delete t[tool.id];
    app.toolValues = t;
  }
  async function refresh() {
    if (!tool.refresh) return;
    busy = true;
    status = 'Updating…';
    try { status = await tool.refresh(); } catch { status = 'Could not update. Check the connection.'; }
    busy = false;
    app.toolValues = { ...app.toolValues }; // re-run with the new rates
  }
  async function copy(text: string, key: string) {
    try { await navigator.clipboard.writeText(text); copied = key; setTimeout(() => (copied = ''), 1200); } catch { /* clipboard not available */ }
  }
  const pin = $derived({ kind: 'tool' as const, tool: tool.id });
</script>

<section class="tool" aria-label={tool.name}>
  <div class="head">
    <h2>{tool.name}</h2>
    <button type="button" class="pinbtn" aria-pressed={isPinned(pin)} onclick={() => togglePin(pin)}>{isPinned(pin) ? 'Pinned' : 'Pin'}</button>
  </div>
  <p class="blurb">{tool.blurb}</p>

  <div class="fields">
    {#each tool.fields.filter(visible) as f (f.id)}
      <div class="f" class:wide={f.kind === 'text'}>
        <label for="tf-{f.id}">{f.label}</label>
        {#if f.kind === 'select'}
          <select id="tf-{f.id}" value={values[f.id]} onchange={(e) => set(f.id, e.currentTarget.value)}>
            {#each options(f) as o (o.value)}<option value={o.value}>{o.label}</option>{/each}
          </select>
        {:else}
          <input id="tf-{f.id}" class:num={f.kind === 'number'} type="text" inputmode={f.kind === 'number' ? 'decimal' : 'text'} autocomplete="off" autocapitalize="off" spellcheck="false" value={values[f.id]} oninput={(e) => set(f.id, e.currentTarget.value)} />
        {/if}
        {#if f.hint}<small>{f.hint}</small>{/if}
      </div>
    {/each}
  </div>

  <div class="bar">
    {#if tool.refresh}<button type="button" class="act" disabled={busy} onclick={refresh}>Update rates</button>{/if}
    <button type="button" class="link" onclick={reset}>Reset fields</button>
    {#if tool.status}<span class="st mono">{status || tool.status()}</span>{/if}
  </div>

  {#if 'error' in result}
    <p class="err" role="alert">{result.error}</p>
  {:else}
    <ul class="outs" aria-live="polite">
      {#each result.outs as o, i (o.label + i)}
        <li>
          <span class="l">{o.label}</span>
          <button type="button" class="v mono" title="Copy" onclick={() => copy(o.value, o.label + i)}>{o.value}</button>
          {#if copied === o.label + i}<span class="ok mono">copied</span>{/if}
          {#if o.note}<span class="note">{o.note}</span>{/if}
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .tool { display: flex; flex-direction: column; gap: .9rem; min-width: 0; }
  .head { display: flex; align-items: baseline; gap: .8rem; justify-content: space-between; }
  h2 { margin: 0; font: 700 1.6rem/1.1 var(--display); letter-spacing: -.01em; }
  .blurb { margin: 0; color: var(--muted); max-width: 60ch; }
  .fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: .8rem; background: var(--panel); border: 1px solid var(--line); border-radius: var(--r); padding: .9rem; }
  .f { display: flex; flex-direction: column; gap: .3rem; min-width: 0; }
  .f.wide { grid-column: 1 / -1; }
  label { font: 500 .68rem/1 var(--mono); letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }
  input, select { width: 100%; padding: .6rem .7rem; background: var(--bg); border: 1px solid var(--line); border-radius: calc(var(--r) - 2px); min-width: 0; }
  input.num { font: 700 1.2rem/1.2 var(--display); font-variant-numeric: tabular-nums; }
  small { color: var(--muted); font-size: .74rem; }
  .bar { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem 1rem; }
  .act { padding: .6rem 1rem; background: var(--accent); color: var(--accent-ink); border: 0; border-radius: calc(var(--r) - 2px); font-weight: 600; }
  .act:disabled { opacity: .6; }
  .link, .pinbtn { all: unset; cursor: pointer; font: 500 .75rem var(--mono); color: var(--muted); text-decoration: underline; }
  .pinbtn { text-decoration: none; padding: .35rem .6rem; border: 1px solid var(--line); border-radius: calc(var(--r) - 2px); background: var(--panel); }
  .pinbtn[aria-pressed="true"] { border-color: var(--accent); color: var(--accent); }
  .link:focus-visible, .pinbtn:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
  .st { font-size: .72rem; color: var(--muted); }
  .err { margin: 0; color: var(--accent); padding: .7rem .9rem; border: 1px solid var(--accent); border-radius: calc(var(--r) - 2px); }
  .outs { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 21rem), 1fr)); gap: 0 1.4rem; }
  .outs li { display: grid; grid-template-columns: 1fr; gap: .15rem; padding: .6rem .2rem; border-bottom: 1px solid var(--line); position: relative; }
  .l { font: 500 .68rem/1.2 var(--mono); letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }
  .v { all: unset; cursor: copy; font-size: 1.05rem; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; font-family: var(--mono); }
  .v:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
  .v:hover { color: var(--accent); }
  .note { font-size: .74rem; color: var(--muted); }
  .ok { position: absolute; right: .2rem; top: .6rem; font-size: .68rem; color: var(--accent); }
</style>
