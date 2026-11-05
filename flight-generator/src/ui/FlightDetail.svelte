<script lang="ts">
  import { HAULS, type Flight } from '../lib/engine/generate.ts';
  import type { Airport } from '../lib/engine/airports.ts';
  import * as U from '../lib/engine/units.ts';
  import { copyFlights, exportPdf, nextLeg } from '../lib/actions.ts';
  import { run, ui } from '../lib/state.svelte.ts';
  import { contName, place, runwayOk, runwayText, typeText } from '../lib/text.ts';
  import Icon from './Icon.svelte';
  import RouteMap from './RouteMap.svelte';

  let { flight: f, index, total }: { flight: Flight; index: number; total: number } = $props();
  const fuelCls = $derived(f.fuelPct > 100 ? 'red' : f.fuelPct >= 80 ? 'amber' : '');
</script>

{#snippet airport(a: Airport, heading: string, kind: 'dep' | 'arr')}
  <div class="apt {kind}">
    <span class="label k">{heading}</span>
    <div class="codes"><span class="code display">{a.icao}</span>{#if a.iata}<span class="iata num">/ {a.iata}</span>{/if}</div>
    <div class="name">{a.name}</div>
    <div class="tiny muted">{place(a)} · {contName(a)}</div>
    <dl>
      <dt class="label">Runway</dt><dd class:bad={!runwayOk(f, a)}>{runwayText(a)}</dd>
      <dt class="label">Type</dt><dd>{typeText(a)}</dd>
      <dt class="label">Position</dt><dd class="num">{a.lat.toFixed(4)}, {a.lon.toFixed(4)}</dd>
    </dl>
  </div>
{/snippet}

<article class="detail fade-in">
  <nav class="bar">
    {#if total > 1}
      <button class="btn ghost sm" onclick={() => (run.selected = -1)}><Icon name="back" size={16} /> All {total} flights</button>
      <span class="grow"></span>
      <button class="btn icon sm" aria-label="Previous flight" disabled={index === 0} onclick={() => (run.selected = index - 1)}><Icon name="back" size={16} /></button>
      <span class="tiny num pos">{index + 1} / {total}</span>
      <button class="btn icon sm" aria-label="Next flight" disabled={index >= total - 1} onclick={() => (run.selected = index + 1)}><Icon name="next" size={16} /></button>
    {:else}
      <span class="label">{run.set?.route}</span>
    {/if}
  </nav>

  <div class="card main">
    <header class="hd">
      <span class="badge {f.haul}">{HAULS[f.haul].label}</span>
      <span class="num tiny muted">{f.flightNo}</span>
      <span class="grow"></span>
      <span class="tiny muted">{f.aircraft}</span>
    </header>
    <div class="ruler"></div>
    <div class="ends">
      {@render airport(f.dep, 'Departure', 'dep')}
      <div class="mid" aria-hidden="true"><Icon name="plane" size={22} /></div>
      {@render airport(f.arr, 'Arrival', 'arr')}
    </div>
    <div class="ticket-edge"></div>
    <div class="stats">
      <div class="stat"><span class="label">Distance</span><div class="v">{U.nm(f.distanceNm)}</div><span class="s">{HAULS[f.haul].short} haul</span></div>
      <div class="stat"><span class="label">Cruise ETE</span><div class="v">{U.hmMin(f.eteMin)}</div><span class="s">at {U.kt(f.cruiseKt)}</span></div>
      <div class="stat"><span class="label">Cruise altitude</span><div class="v">{U.int(f.cruiseAltFt)} ft</div><span class="s">{U.speed(f.cruiseKt)}</span></div>
      <div class="stat"><span class="label">Range used</span><div class="v">{Math.round(f.rangePct)}%</div><span class="s">of {U.nm(f.distanceNm / (f.rangePct / 100))}</span></div>
      <div class="stat fuel"><span class="label">Est. fuel</span><div class="v">{U.kg(f.fuelLb)}</div>
        <div class="bar"><i class={fuelCls} style="width:{Math.min(100, f.fuelPct)}%"></i></div>
        <span class="s">{Math.round(f.fuelPct)}% of {U.kg(f.fuelCapLb)}</span>
      </div>
    </div>
    {#if f.warnings.length}
      <div class="warns">{#each f.warnings as w}<p class="note err"><Icon name="warn" size={14} /> {w}</p>{/each}</div>
    {/if}
    <div class="barcode-wrap"><div class="barcode"></div></div>
  </div>

  <RouteMap flights={[f]} fit height={ui.wide ? 280 : 220} />

  <div class="acts">
    <button class="btn" onclick={() => (ui.passport = f)}><Icon name="passport" size={18} /> Passport</button>
    <button class="btn" onclick={() => copyFlights([f])}><Icon name="copy" size={18} /> Copy</button>
    <button class="btn" onclick={() => exportPdf([f], run.set)}><Icon name="pdf" size={18} /> PDF</button>
    <button class="btn" onclick={() => nextLeg(f)} title="Use {f.arr.icao} as the next departure"><Icon name="leg" size={18} /> Next leg from {f.arr.icao}</button>
  </div>
</article>

<style>
  .detail { display: flex; flex-direction: column; gap: 14px; }
  .bar { display: flex; align-items: center; gap: 6px; min-height: 32px; }
  .pos { min-width: 44px; text-align: center; color: var(--muted); }
  .main { overflow: hidden; }
  .hd { display: flex; align-items: center; gap: 10px; padding: 14px 18px 10px; }
  .ruler { margin: 0 18px; }
  .ends { display: grid; grid-template-columns: 1fr 44px 1fr; gap: 6px; padding: 12px 18px 18px; }
  .mid { display: grid; place-items: center; color: var(--muted); align-self: start; margin-top: 26px; }
  .apt { min-width: 0; }
  .apt .k { color: var(--dep); }
  .apt.arr .k { color: var(--arr); }
  .codes { display: flex; align-items: baseline; gap: 6px; margin: 2px 0 2px; }
  .code { font-size: 44px; line-height: 1; text-shadow: var(--glow); }
  .iata { font-size: 17px; color: var(--muted); }
  .name { font-weight: 700; font-size: 15px; line-height: 1.25; }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 3px 10px; margin: 10px 0 0; font-size: 13px; }
  dt { padding-top: 2px; }
  dd { margin: 0; }
  dd.bad { color: var(--danger); font-weight: 700; }
  .stats { border: 0; border-radius: 0; border-top: 1px solid var(--line); }
  .fuel .bar { margin: 8px 0 4px; }
  .warns { padding: 0 18px 14px; display: flex; flex-direction: column; gap: 6px; }
  .warns .note { margin: 0; display: flex; gap: 6px; align-items: center; }
  .barcode-wrap { display: none; padding: 0 18px 16px; }
  :global([data-style='pass']) .barcode-wrap { display: block; }
  .acts { display: flex; flex-wrap: wrap; gap: 8px; }
  @media (max-width: 560px) {
    .ends { grid-template-columns: 1fr; }
    .mid { display: none; }
    .apt.arr { border-top: 1px dashed var(--line); padding-top: 12px; }
    .code { font-size: 38px; }
    .acts .btn { flex: 1 1 45%; }
  }
</style>
