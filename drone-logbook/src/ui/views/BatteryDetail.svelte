<script lang="ts">
  import { data } from '../../lib/data.svelte';
  import { batteryReport, LIMITS } from '../../lib/fleet';
  import { fmtDate, fmtDur, fmtHours, fmtTime } from '../../lib/geo';
  import type { Battery } from '../../lib/models';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';
  import TrendChart from '../TrendChart.svelte';

  let { id }: { id: string } = $props();
  const b = $derived(data.get<Battery>(id));
  const r = $derived(b ? batteryReport(b) : null);
  const labels = $derived(r ? r.points.map((p) => fmtDate(p.t, { day: 'numeric', month: 'short', year: '2-digit' })) : []);
  const statusLabel = { healthy: 'Healthy', watch: 'Watch', retire: 'Retire', new: 'New' } as const;
  const advice = {
    healthy: 'Fine for any flight.',
    watch: 'Use it, but warm it up first on cold mornings and land with margin.',
    retire: 'Do not trust this pack — keep it for bench use or recycle it.',
    new: 'Fly it once to get a reading.',
  } as const;

  async function save(p: Partial<Battery>) {
    if (b) await data.save({ ...b, ...p });
  }
</script>

{#if b && r}
  <div class="head">
    <button class="icon-btn" onclick={() => ui.back()} aria-label="Back"><Icon name="back" /></button>
    <div class="grow"><h2>{b.name}</h2><div class="muted num small">SN {b.sn}</div></div>
    <span class="pill {r.status}">{statusLabel[r.status]}</span>
  </div>

  <div class="verdict card {r.status}">
    <b>{advice[r.status]}</b>
    <ul>{#each r.reasons as x (x)}<li>{x}</li>{/each}</ul>
  </div>

  <div class="grid3 section">
    <div class="stat"><div class="k">Cycles</div><div class="v">{r.cycles}</div><div class="muted xs">{r.cyclesSource === 'pack' ? 'reported by pack' : 'flights logged'}</div></div>
    <div class="stat"><div class="k">Flight time</div><div class="v">{fmtHours(r.seconds)}</div><div class="muted xs">{r.flights.length} flights</div></div>
    <div class="stat"><div class="k">Last used</div><div class="v small2">{r.lastUsed ? fmtDate(r.lastUsed, { day: 'numeric', month: 'short' }) : '—'}</div></div>
  </div>

  <div class="section">
    <span class="label">Cell imbalance under load (mV)</span>
    <TrendChart values={r.points.map((p) => p.dev * 1000)} {labels} unit="mV" watch={LIMITS.devWatch * 1000} retire={LIMITS.devRetire * 1000} />
  </div>
  <div class="section">
    <span class="label">Voltage sag under load (V)</span>
    <TrendChart values={r.points.map((p) => p.sag)} {labels} unit="V" digits={2} watch={r.points.find((p) => p.sag)?.sag ? r.points.find((p) => p.sag)!.sag * 1.35 : undefined} />
    {#if r.points.some((p) => p.ir)}
      <div class="muted xs" style="margin-top:6px">Estimated internal resistance: first flights {r.baseIr ? r.baseIr.toFixed(1) : '—'} mΩ/cell, recently {r.recentIr ? r.recentIr.toFixed(1) : '—'} mΩ/cell. Sag rises in the cold and with age.</div>
    {/if}
  </div>
  <div class="section">
    <span class="label">Lowest cell in flight (V)</span>
    <TrendChart values={r.points.map((p) => p.minCell)} {labels} unit="V" digits={2} />
  </div>

  <div class="section">
    <span class="label">Pack details</span>
    <div class="stack">
      <label class="field"><span class="label">Name</span><input class="input" value={b.name} onchange={(e) => save({ name: (e.currentTarget as HTMLInputElement).value })} /></label>
      <label class="field"><span class="label">Purchase date</span><input class="input" type="date" value={b.purchaseDate || ''} onchange={(e) => save({ purchaseDate: (e.currentTarget as HTMLInputElement).value })} /></label>
      <label class="field"><span class="label">Notes</span><textarea class="input" value={b.notes} onchange={(e) => save({ notes: (e.currentTarget as HTMLTextAreaElement).value })}></textarea></label>
      <label class="row"><input type="checkbox" checked={!!b.retired} onchange={(e) => save({ retired: (e.currentTarget as HTMLInputElement).checked })} /> Retired</label>
    </div>
  </div>

  <div class="section">
    <span class="label">Flights with this pack</span>
    <div class="list">
      {#each [...r.flights].reverse().slice(0, 40) as f (f.id)}
        <button class="item" onclick={() => ui.go('flight', f.id)}>
          <span class="grow"><span class="t">{f.place || 'Flight'}</span><br /><span class="s">{fmtDate(f.startTime)} · {fmtTime(f.startTime)}</span></span>
          <span class="num s2">{fmtDur(f.durationS)}<br />{f.battery.startPct}→{f.battery.endPct}% · {f.battery.cellsEstimated ? '—' : Math.round(f.battery.maxCellDev * 1000) + ' mV'}</span>
        </button>
      {/each}
    </div>
  </div>
{:else}
  <div class="empty">Battery not found.</div>
{/if}

<style>
  .head {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 2px 0 12px -8px;
  }
  .small {
    font-size: 13px;
  }
  .xs {
    font-size: 12px;
  }
  .small2 {
    font-size: 17px !important;
  }
  .verdict {
    border-left: 5px solid var(--ok);
  }
  .verdict.watch {
    border-left-color: var(--warn);
  }
  .verdict.retire {
    border-left-color: var(--danger);
  }
  .verdict.new {
    border-left-color: var(--line-strong);
  }
  .verdict ul {
    margin: 6px 0 0;
    padding-left: 18px;
    font-size: 14px;
    color: var(--muted);
  }
  .s2 {
    font-size: 13px;
    text-align: right;
  }
</style>
