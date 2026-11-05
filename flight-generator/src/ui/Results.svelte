<script lang="ts">
  import { HAULS } from '../lib/engine/generate.ts';
  import * as U from '../lib/engine/units.ts';
  import { copyFlights, exportPdf } from '../lib/actions.ts';
  import { run, ui } from '../lib/state.svelte.ts';
  import FlightDetail from './FlightDetail.svelte';
  import Icon from './Icon.svelte';
  import RouteMap from './RouteMap.svelte';

  const set = $derived(run.set);
  const flights = $derived(set?.flights || []);
  const totNm = $derived(flights.reduce((s, f) => s + f.distanceNm, 0));
  const totMin = $derived(flights.reduce((s, f) => s + f.eteMin, 0));
  const mixText = $derived.by(() => {
    const c = { short: 0, medium: 0, long: 0 };
    flights.forEach((f) => c[f.haul]++);
    return (['short', 'medium', 'long'] as const).filter((k) => c[k]).map((k) => `${c[k]} ${HAULS[k].short.toLowerCase()}`).join(' · ');
  });
  const open = (i: number) => {
    run.selected = i;
  };
</script>

{#if !set}
  <div class="empty card">
    <RouteMap flights={[]} height={ui.wide ? 300 : 200} />
    <div class="ticket-edge"></div>
    <div class="e-body">
      <h2 class="display">Where to today?</h2>
      <p class="muted">Pick an aircraft and a flight length, set the route, then generate up to 10 flights. Every airport has an official ICAO code you can type straight into MSFS 2024 or X-Plane.</p>
      {#if !ui.wide}<button class="btn primary" onclick={() => (ui.view = 'plan')}><Icon name="plan" size={18} /> Plan flights</button>{/if}
    </div>
  </div>
{:else if run.selected >= 0 && flights[run.selected]}
  <FlightDetail flight={flights[run.selected]} index={run.selected} total={flights.length} />
{:else}
  <div class="res fade-in">
    <header class="head">
      <div class="grow">
        <span class="label">{set.route}</span>
        <h2 class="display">{flights.length} {flights.length === 1 ? 'flight' : 'flights'} · {set.aircraft}</h2>
        <div class="row wrap sum tiny">
          <span class="num">{U.nm(totNm)}</span><span class="dot">•</span><span class="num">{U.hmMin(totMin)} total</span><span class="dot">•</span><span>{mixText}</span>
        </div>
      </div>
      <div class="acts">
        <button class="btn" onclick={() => exportPdf(flights, set)}><Icon name="pdf" size={18} /> Export PDF</button>
        <button class="btn icon" title="Copy all flights" aria-label="Copy all flights" onclick={() => copyFlights(flights)}><Icon name="copy" size={18} /></button>
      </div>
    </header>
    {#if set.note}<p class="note">{set.note}</p>{/if}
    <RouteMap {flights} fit active={run.highlight} height={ui.wide ? 320 : 220} onpick={open} />
    <ol class="list">
      {#each flights as f, i (f.id)}
        <li>
          <button class="fl" class:hl={run.highlight === i} onclick={() => open(i)} onmouseenter={() => (run.highlight = i)} onmouseleave={() => (run.highlight = -1)}>
            <span class="idx">{String(i + 1).padStart(2, '0')}</span>
            <span class="route">
              <span class="end">
                <span><span class="code">{f.dep.icao}</span>{#if f.dep.iata}<span class="iata">{f.dep.iata}</span>{/if}</span>
                <span class="city">{f.dep.city || f.dep.name}, {f.dep.country}</span>
              </span>
              <span class="arrow"><Icon name="arrow" size={18} /></span>
              <span class="end">
                <span><span class="code">{f.arr.icao}</span>{#if f.arr.iata}<span class="iata">{f.arr.iata}</span>{/if}</span>
                <span class="city">{f.arr.city || f.arr.name}, {f.arr.country}</span>
              </span>
            </span>
            <span class="meta">
              <span class="badge {f.haul}">{HAULS[f.haul].short}</span>
              <span class="num">{U.nm(f.distanceNm)}</span>
              <span class="tiny muted num">{U.hmMin(f.eteMin)}</span>
            </span>
          </button>
        </li>
      {/each}
    </ol>
  </div>
{/if}

<style>
  .empty { overflow: hidden; }
  .empty :global(.map) { border: 0; border-radius: 0; }
  .e-body { padding: 18px 22px 24px; }
  .e-body h2 { margin: 0 0 6px; font-size: 30px; }
  .e-body p { margin: 0 0 16px; max-width: 52ch; }
  .res { display: flex; flex-direction: column; gap: 14px; }
  .head { display: flex; gap: 12px; align-items: flex-end; flex-wrap: wrap; }
  .head h2 { margin: 2px 0 4px; font-size: 28px; line-height: 1.05; }
  .sum { gap: 6px; color: var(--muted); }
  .dot { opacity: .5; }
  .acts { display: flex; gap: 8px; }
  .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
  @media (max-width: 520px) {
    .head h2 { font-size: 23px; }
    :global(.fl) .code { font-size: 21px !important; }
  }
</style>
