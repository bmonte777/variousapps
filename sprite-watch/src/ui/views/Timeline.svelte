<script lang="ts">
  import { fmtBearing, fmtDay, fmtDist, fmtHour, fmtRange, fmtWeekday, skyLabel } from '../../lib/format.ts';
  import { potentialLabel } from '../../lib/model.ts';
  import { data, hourIndexAt, live, settings, ui } from '../../lib/store.svelte.ts';
  import { scoreColor } from '../../lib/themes.ts';

  const ramp = $derived(live.palette?.ramp ?? ['#3B3358', '#6C4FA3', '#C94F8A', '#FF5A3C', '#FFC15E']);
  const a = $derived(data.analysis);

  function open(t: number) {
    live.hour = hourIndexAt(t);
    ui.tab = 'tonight';
  }
</script>

{#if !a}
  <div class="card" style="text-align:center;padding:36px 16px">No forecast loaded yet.</div>
{:else}
  <div class="card">
    <h2>Good windows</h2>
    {#if data.windows.length === 0}
      <p class="muted" style="margin:0">
        No hour reaches a score of {settings.goodFrom} in the next {settings.horizonH} hours. You can lower the bar in Settings.
      </p>
    {:else}
      {#each data.windows as w (w.start)}
        <button class="list-item" onclick={() => open(w.peakAt)}>
          <div class="chip num" style={`background:${scoreColor(w.peak, ramp)}`}>{Math.round(w.peak)}</div>
          <div class="grow">
            <div style="font-weight:700">{fmtRange(w.start, w.end)}</div>
            <div class="muted" style="font-size:13px">
              {potentialLabel(w.peak)} · look {fmtBearing(w.bearingDeg)} · {fmtDist(w.distKm, settings.units)}
            </div>
          </div>
        </button>
      {/each}
    {/if}
  </div>

  <div class="card">
    <h2>Every hour</h2>
    <div class="head muted">
      <span>Time</span><span>Storm</span><span>View</span><span>Chance</span><span>Where</span>
    </div>
    {#each a.hours as h, i (h.t)}
      {@const newDay = i === 0 || new Date(h.t * 1000).getHours() === 0}
      {#if newDay}<div class="day">{fmtDay(h.t)}</div>{/if}
      <button class="line" class:sel={i === live.hour} onclick={() => open(h.t)}>
        <span class="num">{fmtHour(h.t)}</span>
        <span class="num">{Math.round(h.potential)}</span>
        <span class="num">{Math.round(h.viewing)}</span>
        <span class="num score" style={`background:${scoreColor(h.overall, ramp)};color:${h.overall > 55 ? '#120b1a' : 'var(--text)'}`}>{Math.round(h.overall)}</span>
        <span class="where">{h.best ? `${fmtBearing(h.best.bearingDeg).split(' ')[0]} ${fmtDist(h.best.distKm, settings.units)}` : skyLabel(h.sunAltDeg) === 'Daylight' ? 'day' : '—'}</span>
      </button>
    {/each}
  </div>
{/if}

<style>
  .chip {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    flex: none;
    border-radius: var(--radius-sm);
    font-weight: 700;
    color: #120b1a;
  }
  .head,
  .line {
    display: grid;
    grid-template-columns: 52px 1fr 1fr 1fr 1.5fr;
    align-items: center;
    gap: 6px;
    width: 100%;
  }
  .head {
    padding: 0 6px 6px;
    font-size: 11px;
    font-weight: 700;
    text-transform: var(--label-case);
    letter-spacing: var(--label-track);
  }
  .day {
    margin: 10px 0 4px;
    font-size: 12px;
    font-weight: 700;
    color: var(--accent-text);
  }
  .line {
    padding: 6px;
    background: none;
    border: 0;
    border-bottom: 1px solid var(--line);
    text-align: left;
    font-size: 14px;
  }
  .line.sel {
    background: var(--surface2);
  }
  .score {
    display: inline-block;
    min-width: 34px;
    padding: 1px 6px;
    border-radius: 6px;
    text-align: center;
    font-weight: 700;
  }
  .where {
    font-size: 12px;
    color: var(--muted);
  }
</style>
