<script lang="ts">
  import { parseQuery, formatDecimal, findUnit, convert } from '../engine';
  import { app } from '../lib/app.svelte';

  interface Row { src: string; out: string; ok: boolean }
  let copied = $state('');
  let dragging = $state(false);

  const targetUnit = $derived(app.batchTarget ? findUnit(app.batchTarget)?.unit : undefined);
  const rows = $derived.by<Row[]>(() => {
    const res: Row[] = [];
    for (const line of app.batch.split(/\r?\n/)) {
      const src = line.trim();
      if (!src) continue;
      const opts = { sig: app.sig, decimal: app.decimal };
      // a bare "value unit" line uses the chosen target unit
      let r = parseQuery(src, app.decimal, app.cat);
      if (r.ok && r.parsed && !r.parsed.to && targetUnit) r = parseQuery(`${src} to ${targetUnit.symbol}`, app.decimal, app.cat);
      if (!r.ok) {
        res.push({ src, out: r.error || 'Not understood', ok: false });
        continue;
      }
      if (r.compound) {
        res.push(r.compound.result ? { src, out: `${formatDecimal(r.compound.result, opts)} ${r.compound.to!.text}`, ok: true } : { src, out: 'Add "to" and a unit', ok: false });
        continue;
      }
      const { value, from, to } = r.parsed;
      if (!to) { res.push({ src, out: 'Add "to" and a unit, or choose a target unit above', ok: false }); continue; }
      res.push({ src, out: `${formatDecimal(convert(value, from, to), opts)} ${to.symbol}`, ok: true });
    }
    return res;
  });
  const asText = (sep: string) => rows.map((r) => `${r.src}${sep}${r.out}`).join('\n');
  async function copy(kind: string, text: string) {
    try { await navigator.clipboard.writeText(text); copied = kind; setTimeout(() => (copied = ''), 1200); } catch { /* clipboard unavailable */ }
  }
  function download() {
    const csv = ['input;result', ...rows.map((r) => `"${r.src.replace(/"/g, '""')}";"${r.out.replace(/"/g, '""')}"`)].join('\r\n');
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'conversions.csv'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  async function loadFile(f: File) {
    if (f.size > 2_000_000) return;
    app.batch = (await f.text()).replace(/^﻿/, '').replace(/[;\t]/g, ' ');
  }
  function drop(e: DragEvent) {
    e.preventDefault(); dragging = false;
    const f = e.dataTransfer?.files?.[0];
    if (f) void loadFile(f);
  }
  const good = $derived(rows.filter((r) => r.ok).length);
</script>

<section class="batch" aria-label="Batch mode">
  <div class="head"><h2>Batch</h2><span class="tag mono">{good} of {rows.length} lines converted</span></div>
  <p class="blurb">One conversion per line, written the way you would type it: <span class="mono">5 ft 11 in to cm</span>. Lines without “to” use the target unit below. You can also drop a text or CSV file here.</p>

  <div class="tgt">
    <label for="bt">Target unit for lines without “to”</label>
    <input id="bt" class="mono" type="text" placeholder="e.g. km, °C, kg" bind:value={app.batchTarget} />
    {#if app.batchTarget && !targetUnit}<small class="bad">Unknown unit.</small>{/if}
  </div>

  <div class="grid">
    <div class="in" class:drag={dragging} role="group" aria-label="Input lines" ondragover={(e) => { e.preventDefault(); dragging = true; }} ondragleave={() => (dragging = false)} ondrop={drop}>
      <label for="bl">Input</label>
      <textarea id="bl" class="mono" rows="12" spellcheck="false" bind:value={app.batch}></textarea>
    </div>
    <div class="out">
      <span class="lab">Results</span>
      <ol class="mono">
        {#each rows as r, i (i)}<li class:bad={!r.ok}>{r.out}</li>{/each}
      </ol>
    </div>
  </div>

  <div class="bar">
    <button type="button" onclick={() => copy('tab', asText('\t'))}>{copied === 'tab' ? 'Copied' : 'Copy as table'}</button>
    <button type="button" onclick={() => copy('res', rows.map((r) => r.out).join('\n'))}>{copied === 'res' ? 'Copied' : 'Copy results only'}</button>
    <button type="button" onclick={download}>Save as CSV</button>
    <button type="button" class="link" onclick={() => (app.batch = '')}>Clear</button>
  </div>
</section>

<style>
  .batch { display: flex; flex-direction: column; gap: .9rem; min-width: 0; }
  .head { display: flex; align-items: baseline; gap: .8rem; }
  h2 { margin: 0; font: 700 1.6rem/1.1 var(--display); }
  .tag { font-size: .72rem; color: var(--muted); }
  .blurb { margin: 0; color: var(--muted); max-width: 64ch; }
  .tgt { display: flex; flex-direction: column; gap: .3rem; max-width: 22rem; }
  label, .lab { font: 500 .68rem/1 var(--mono); letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }
  input, textarea { width: 100%; padding: .6rem .7rem; background: var(--panel); border: 1px solid var(--line); border-radius: calc(var(--r) - 2px); }
  textarea { resize: vertical; line-height: 1.7; font-size: .88rem; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
  .in { display: flex; flex-direction: column; gap: .3rem; }
  .in.drag textarea { border-color: var(--accent); background: var(--panel2); }
  .out { display: flex; flex-direction: column; gap: .3rem; min-width: 0; }
  ol { margin: 0; padding: 0; list-style: none; border: 1px solid var(--line); border-radius: calc(var(--r) - 2px); background: var(--panel); padding: .6rem .7rem; font-size: .88rem; line-height: 1.7; min-height: 12rem; }
  li { overflow-wrap: anywhere; }
  .bad { color: var(--accent); }
  small.bad { font-size: .74rem; }
  .bar { display: flex; flex-wrap: wrap; gap: .6rem; align-items: center; }
  .bar button { padding: .55rem .9rem; background: var(--panel); border: 1px solid var(--line); border-radius: calc(var(--r) - 2px); }
  .bar button:hover { border-color: var(--accent); }
  .bar .link { border: 0; background: none; text-decoration: underline; color: var(--muted); font: 500 .75rem var(--mono); }
  @media (max-width: 720px) { .grid { grid-template-columns: 1fr; } }
</style>
