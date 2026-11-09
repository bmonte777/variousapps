<script lang="ts">
  import { onDestroy } from 'svelte';
  import { Decimal, getCategory, getUnit, convert, toBase, formatDecimal, parseNumber, type Unit } from '../engine';
  import { app, type HistoryItem } from '../lib/app.svelte';
  import Rule from './Rule.svelte';

  const cat = $derived(getCategory(app.cat)!);
  const from = $derived(getUnit(app.from)!);
  const to = $derived(getUnit(app.to)!);
  const value = $derived(parseNumber(app.text, app.decimal));
  const opts = $derived({ sig: app.sig, decimal: app.decimal });
  const result = $derived(value ? convert(value, from, to) : null);
  const resultText = $derived(result ? formatDecimal(result, opts) : '');

  const label = (u: Unit) => `${u.name} (${u.symbol})`;
  const fmt = (x: Decimal) => formatDecimal(x, opts);

  function swap() {
    const a = app.from;
    app.from = app.to;
    app.to = a;
    if (result) app.text = formatDecimal(result, { sig: 15, decimal: app.decimal }).replace(/[ ]/g, '').replace(app.decimal === 'point' ? /,/g : /\./g, '');
  }

  // the working behind the result
  const math = $derived.by(() => {
    if (!value) return '';
    const bits: string[] = [];
    const arrow = (u: Unit, dir: 'to' | 'from') => {
      if (u.inverse) return dir === 'to' ? `${u.symbol} → ${cat.base}: 1 ÷ (value × ${fmt(u.f)})` : `${cat.base} → ${u.symbol}: 1 ÷ (base × ${fmt(u.f)})`;
      const o = u.o.isZero() ? '' : ` ${u.o.isNegative() ? '−' : '+'} ${fmt(u.o.abs())}`;
      return dir === 'to'
        ? `${u.symbol} → ${cat.base}: value × ${fmt(u.f)}${o}`
        : `${cat.base} → ${u.symbol}: (base${o ? o.replace('+', '−').replace(/^ −/, ' −') : ''}) ÷ ${fmt(u.f)}`;
    };
    bits.push(arrow(from, 'to'));
    bits.push(arrow(to, 'from'));
    if (from.o.isZero() && to.o.isZero() && !from.inverse && !to.inverse) {
      bits.push(`factor: multiply by ${formatDecimal(from.f.div(to.f), { sig: Math.max(app.sig, 10), decimal: app.decimal })}`);
    }
    return bits.join('   ·   ');
  });

  // keep a short history of conversions the person settled on
  let timer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const snapshot = { cat: app.cat, from: app.from, to: app.to, text: app.text, result: resultText };
    clearTimeout(timer);
    if (!snapshot.result || !snapshot.text.trim()) return;
    timer = setTimeout(() => {
      const last = app.history[0];
      if (last && last.from === snapshot.from && last.to === snapshot.to && last.text === snapshot.text) return;
      const item: HistoryItem = { ...snapshot, t: Date.now() };
      app.history = [item, ...app.history].slice(0, 30);
    }, 1500);
  });
  onDestroy(() => clearTimeout(timer));

  const allRows = $derived(value ? cat.units.map((u) => ({ u, v: convert(value, from, u) })) : []);
  const baseValue = $derived(value ? toBase(value, from) : null);
</script>

<section class="conv" aria-label="{cat.name} converter">
  <div class="head">
    <h2>{cat.name}</h2>
    <span class="tag mono">{cat.units.length} units</span>
  </div>

  <div class="io">
    <div class="side">
      <label for="val">Value</label>
      <input id="val" class="num" inputmode="decimal" autocomplete="off" bind:value={app.text} aria-invalid={value ? 'false' : 'true'} />
      <label for="from">From</label>
      <select id="from" bind:value={app.from}>
        {#each cat.units as u (u.uid)}<option value={u.uid}>{label(u)}</option>{/each}
      </select>
    </div>

    <button class="swap" type="button" onclick={swap} aria-label="Swap the two units">⇄</button>

    <div class="side">
      <label for="to">To</label>
      <select id="to" bind:value={app.to}>
        {#each cat.units as u (u.uid)}<option value={u.uid}>{label(u)}</option>{/each}
      </select>
      <div class="res" aria-live="polite">
        {#if result}
          <span class="big">{resultText}</span><span class="sym mono">{to.symbol}</span>
        {:else}
          <span class="big muted">–</span>
        {/if}
      </div>
    </div>
  </div>
  <Rule />
  {#if !value}<p class="warn">Type a number, for example 26,2.</p>{/if}
  {#if math}<p class="math mono">{math}</p>{/if}

  {#if value}
    <h3>All {cat.name.toLowerCase()} units</h3>
    <ul class="all">
      {#each allRows as r (r.u.uid)}
        <li class:on={r.u.uid === app.to}>
          <button type="button" onclick={() => (app.to = r.u.uid)} title="Use as the target unit">
            <span class="n">{r.u.name}{#if r.u.variant}<em class="mono">{r.u.variant}</em>{/if}</span>
            <span class="v mono">{fmt(r.v)} <b>{r.u.symbol}</b></span>
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .conv { display: flex; flex-direction: column; gap: .9rem; min-width: 0; }
  .head { display: flex; align-items: baseline; gap: .8rem; }
  h2 { margin: 0; font: 700 1.6rem/1.1 var(--display); letter-spacing: -.01em; }
  h3 { margin: 1rem 0 0; font: 500 .72rem/1 var(--mono); letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }
  .tag { font-size: .72rem; color: var(--muted); }
  .io { display: grid; grid-template-columns: 1fr auto 1fr; gap: .8rem; align-items: start; }
  .side { display: flex; flex-direction: column; gap: .3rem; min-width: 0; background: var(--panel); border: 1px solid var(--line); border-radius: 6px; padding: .9rem; }
  label { font: 500 .68rem/1 var(--mono); letter-spacing: .1em; text-transform: uppercase; color: var(--muted); margin-top: .3rem; }
  label:first-child { margin-top: 0; }
  input.num, select { width: 100%; padding: .6rem .7rem; background: var(--bg); border: 1px solid var(--line); border-radius: 4px; min-width: 0; }
  input.num { font: 700 1.5rem/1.2 var(--display); font-variant-numeric: tabular-nums; }
  input[aria-invalid="true"] { border-color: var(--accent); }
  .swap { align-self: center; width: 2.6rem; height: 2.6rem; border: 1px solid var(--line); background: var(--panel); border-radius: 50%; font: 500 1.1rem var(--mono); }
  .swap:hover { border-color: var(--accent); color: var(--accent); }
  .res { display: flex; align-items: baseline; gap: .5rem; flex-wrap: wrap; margin-top: .5rem; min-height: 3rem; }
  .big { font: 700 clamp(1.9rem, 5.2vw, 3rem)/1.05 var(--display); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; letter-spacing: -.01em; }
  .big.muted { color: var(--muted); }
  .sym { color: var(--muted); font-size: 1rem; }
  .warn { color: var(--accent); margin: 0; font-size: .9rem; }
  .math { margin: 0; font-size: .74rem; line-height: 1.7; color: var(--muted); overflow-wrap: anywhere; }
  .all { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr)); gap: 0 1.2rem; }
  .all li { border-bottom: 1px solid var(--line); }
  .all li.on { background: var(--panel2); }
  .all button { all: unset; box-sizing: border-box; display: flex; width: 100%; justify-content: space-between; gap: .8rem; padding: .5rem .3rem; cursor: pointer; }
  .all button:focus-visible { outline: 2px solid var(--focus); outline-offset: -2px; }
  .all .n { min-width: 0; font-size: .9rem; }
  .all .n em { font-style: normal; font-size: .62rem; margin-left: .4rem; padding: .1rem .3rem; border: 1px solid var(--line); border-radius: 3px; color: var(--muted); }
  .all .v { text-align: right; font-size: .82rem; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  .all .v b { color: var(--muted); font-weight: 500; }
  @media (max-width: 620px) {
    .io { grid-template-columns: 1fr; }
    .swap { justify-self: center; transform: rotate(90deg); }
  }
</style>
