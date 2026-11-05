<script lang="ts">
  import { data } from '../../lib/data.svelte';
  import { fmtDist, fmtDur, fmtHeight, fmtSpeed } from '../../lib/geo';
  import { siteStats } from '../../lib/sites';
  import { ui } from '../../lib/ui.svelte';

  type By = 'month' | 'year' | 'site';
  type Metric = 'hours' | 'flights' | 'distance';
  let by = $state<By>('month');
  let metric = $state<Metric>('hours');

  const flights = $derived(data.flights);
  const totals = $derived({
    s: flights.reduce((a, f) => a + f.durationS, 0),
    n: flights.length,
    d: flights.reduce((a, f) => a + f.distanceM, 0),
    sites: siteStats().length,
    places: new Set(flights.map((f) => (f.place || '').split(',').slice(-2).join(',').trim()).filter(Boolean)).size,
    longest: flights.reduce((a, f) => Math.max(a, f.durationS), 0),
    highest: flights.reduce((a, f) => Math.max(a, f.maxHeightM), 0),
    farthest: flights.reduce((a, f) => Math.max(a, f.maxDistHomeM), 0),
    fastest: flights.reduce((a, f) => Math.max(a, f.maxSpeedMs), 0),
  });

  const val = (list: typeof flights) => (metric === 'hours' ? list.reduce((a, f) => a + f.durationS, 0) / 3600 : metric === 'flights' ? list.length : list.reduce((a, f) => a + f.distanceM, 0) / 1000);
  const fmtVal = (v: number) => (metric === 'hours' ? `${v.toFixed(1)} h` : metric === 'flights' ? String(v) : `${v.toFixed(1)} km`);

  const rows = $derived.by((): { key: string; label: string; v: number; id?: string }[] => {
    if (by === 'site') {
      return siteStats()
        .map((s) => ({ key: s.site.id, label: s.site.name, v: val(s.flights), id: s.site.id }))
        .sort((a, b) => b.v - a.v)
        .slice(0, 15);
    }
    const m = new Map<string, typeof flights>();
    for (const f of flights) {
      const d = new Date(f.startTime);
      const k = by === 'year' ? String(d.getFullYear()) : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      m.set(k, [...(m.get(k) || []), f]);
    }
    if (by === 'month' && flights.length) {
      // continuous last 18 months with data range
      const last = new Date(flights[0].startTime);
      const out: { key: string; label: string; v: number; id?: string }[] = [];
      for (let i = 17; i >= 0; i--) {
        const d = new Date(last.getFullYear(), last.getMonth() - i, 1);
        const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        out.push({ key: k, label: d.toLocaleDateString('en-GB', { month: 'short', year: '2-digit' }), v: val(m.get(k) || []) });
      }
      return out;
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([k, l]) => ({ key: k, label: k, v: val(l) }));
  });
  const max = $derived(Math.max(1e-6, ...rows.map((r) => r.v)));
</script>

<div class="head"><h1>Stats</h1></div>

<div class="grid2">
  <div class="stat"><div class="k">Hours flown</div><div class="v">{(totals.s / 3600).toFixed(1)} h</div></div>
  <div class="stat"><div class="k">Flights</div><div class="v">{totals.n}</div></div>
  <div class="stat"><div class="k">Distance</div><div class="v">{fmtDist(totals.d)}</div></div>
  <div class="stat"><div class="k">Sites · places</div><div class="v">{totals.sites} · {totals.places}</div></div>
</div>

<div class="section">
  <div class="row wrap ctl">
    <div class="seg">
      <button class:on={by === 'month'} onclick={() => (by = 'month')}>Month</button>
      <button class:on={by === 'year'} onclick={() => (by = 'year')}>Year</button>
      <button class:on={by === 'site'} onclick={() => (by = 'site')}>Site</button>
    </div>
    <div class="seg">
      <button class:on={metric === 'hours'} onclick={() => (metric = 'hours')}>Hours</button>
      <button class:on={metric === 'flights'} onclick={() => (metric = 'flights')}>Flights</button>
      <button class:on={metric === 'distance'} onclick={() => (metric = 'distance')}>km</button>
    </div>
  </div>

  {#if by === 'month'}
    <div class="cols">
      {#each rows as r (r.key)}
        <div class="col" title="{r.label}: {fmtVal(r.v)}">
          <span class="cv num">{r.v ? (metric === 'flights' ? r.v : r.v.toFixed(metric === 'hours' ? 1 : 0)) : ''}</span>
          <span class="cb" style="height:{(r.v / max) * 100}%"></span>
          <span class="cl">{r.label.split(' ')[0]}</span>
        </div>
      {/each}
    </div>
  {:else}
    <div class="bars">
      {#each rows as r (r.key)}
        <button class="bar" onclick={() => r.id && ui.go('site', r.id)} disabled={!r.id}>
          <span class="bl">{r.label}</span>
          <span class="bt"><span class="bf" style="width:{(r.v / max) * 100}%"></span></span>
          <span class="bv num">{fmtVal(r.v)}</span>
        </button>
      {:else}
        <div class="empty">No flights yet.</div>
      {/each}
    </div>
  {/if}
</div>

<div class="section">
  <span class="label">Records</span>
  <div class="grid2">
    <div class="stat"><div class="k">Longest flight</div><div class="v">{fmtDur(totals.longest)}</div></div>
    <div class="stat"><div class="k">Highest</div><div class="v">{fmtHeight(totals.highest)}</div></div>
    <div class="stat"><div class="k">Farthest out</div><div class="v">{fmtDist(totals.farthest, 2)}</div></div>
    <div class="stat"><div class="k">Fastest</div><div class="v">{fmtSpeed(totals.fastest)}</div></div>
  </div>
</div>

<style>
  .head {
    margin: 6px 0 12px;
  }
  .ctl {
    justify-content: space-between;
    margin-bottom: 12px;
  }
  .cols {
    display: grid;
    grid-template-columns: repeat(18, 1fr);
    gap: 3px;
    height: 180px;
    align-items: end;
    padding: 8px 6px 0;
    background: var(--surface2);
    border-radius: var(--radius);
  }
  .col {
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    align-items: center;
    gap: 3px;
    min-width: 0;
  }
  .cb {
    width: 100%;
    max-width: 22px;
    background: var(--accent);
    border-radius: 2px 2px 0 0;
    min-height: 1px;
  }
  .cv {
    font-size: 9px;
    color: var(--muted);
    white-space: nowrap;
  }
  .cl {
    font-size: 9.5px;
    color: var(--muted);
    padding-bottom: 4px;
  }
  .bars {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .bar {
    display: grid;
    grid-template-columns: minmax(70px, 34%) 1fr auto;
    align-items: center;
    gap: 8px;
    min-height: 40px;
    border: 0;
    background: transparent;
    text-align: left;
    padding: 0;
  }
  .bl {
    font-size: 14px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .bt {
    height: 16px;
    background: var(--surface2);
    border-radius: 3px;
    overflow: hidden;
  }
  .bf {
    display: block;
    height: 100%;
    background: var(--accent);
  }
  .bv {
    font-size: 13px;
    min-width: 58px;
    text-align: right;
  }
</style>
