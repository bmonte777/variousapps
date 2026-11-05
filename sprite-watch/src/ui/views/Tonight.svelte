<script lang="ts">
  import { compass, startCompass, stopCompass } from '../../lib/compass.svelte.ts';
  import { explain, potentialLabel } from '../../lib/model.ts';
  import { fmtAgo, fmtBearing, fmtDay, fmtDist, fmtHour, fmtRange, fmtWeekday, skyLabel } from '../../lib/format.ts';
  import { data, hourIndexAt, live, refresh, settings, ui } from '../../lib/store.svelte.ts';
  import { scoreColor } from '../../lib/themes.ts';
  import CompassDial from '../CompassDial.svelte';
  import Gauge from '../Gauge.svelte';
  import HourChart from '../HourChart.svelte';
  import Icon from '../Icon.svelte';

  const ramp = $derived(live.palette?.ramp ?? ['#3B3358', '#6C4FA3', '#C94F8A', '#FF5A3C', '#FFC15E']);
  const a = $derived(data.analysis);
  const h = $derived(a ? a.hours[Math.min(live.hour, a.hours.length - 1)] : null);

  // the headline: the first good window still ahead, otherwise the best single hour
  const headline = $derived.by(() => {
    if (!a) return null;
    const win = data.windows.reduce<(typeof data.windows)[number] | undefined>((m, w) => (!m || w.peak > m.peak ? w : m), undefined);
    if (win) {
      return { kind: 'window' as const, win, value: win.peak, at: win.peakAt };
    }
    let best = a.hours[0];
    for (const x of a.hours) if (x.overall > best.overall) best = x;
    return { kind: 'none' as const, win: null, value: best.overall, at: best.t };
  });
  const headHour = $derived(headline && a ? a.hours[hourIndexAt(headline.at)] : null);

  const stormsNoLight = $derived.by(() => {
    if (!a || headline?.kind !== 'none') return null;
    let best = a.hours[0];
    for (const x of a.hours) if (x.potential > best.potential) best = x;
    return best.potential >= 35 ? best : null;
  });

  const turn = $derived.by(() => {
    if (compass.heading == null || !h?.best) return null;
    const d = ((h.best.bearingDeg - compass.heading + 540) % 360) - 180;
    return Math.abs(d) < 6 ? 'On target' : d > 0 ? `Turn right ${Math.round(d)}°` : `Turn left ${Math.round(-d)}°`;
  });

  function jumpToBest() {
    if (headline) live.hour = hourIndexAt(headline.at);
  }
</script>

{#if live.error}
  <div class="banner" role="alert">
    <div style="flex:1">
      <strong>{data.forecast ? 'Could not update' : 'No forecast yet'}</strong><br />
      <span class="muted">{live.error}</span>
    </div>
    <button class="btn small ghost" onclick={refresh}>Retry</button>
  </div>
{/if}

{#if !data.forecast || !a || !h || !headline}
  <div class="card" style="text-align:center;padding:36px 16px">
    {#if live.loading}
      <div class="spin" style="display:inline-block;color:var(--accent)"><Icon name="refresh" size={34} /></div>
      <p style="margin:12px 0 0">Reading the storm forecast around you…</p>
      <p class="muted" style="margin:4px 0 0;font-size:13px">About 200 forecast points are being loaded.</p>
    {:else}
      <Icon name="bolt" size={34} />
      <p style="margin:10px 0 14px">No forecast loaded yet.</p>
      <button class="btn" onclick={refresh}>Load forecast</button>
    {/if}
  </div>
{:else}
  <div class="card">
    <h2>{headline.kind === 'window' ? 'Best window ahead' : 'Next ' + settings.horizonH + ' hours'}</h2>
    <Gauge
      value={headline.value}
      label={headline.kind === 'window' ? potentialLabel(headline.value).toUpperCase() : 'NO GOOD WINDOW'}
      sub={headline.kind === 'window' ? fmtRange(headline.win.start, headline.win.end) : `Highest chance ${fmtWeekday(headline.at)} ${fmtHour(headline.at)}`}
    />
    {#if headline.kind === 'window' && headHour?.best}
      <p style="text-align:center;margin:8px 0 12px">
        Look <strong>{fmtBearing(headline.win.bearingDeg)}</strong>, storm about <strong>{fmtDist(headline.win.distKm, settings.units)}</strong> away
      </p>
    {:else if stormsNoLight}
      <p class="muted" style="text-align:center;margin:8px 0 12px">
        Storms are forecast {fmtWeekday(stormsNoLight.t)} {fmtHour(stormsNoLight.t)}, but light, moon or cloud spoil the view.
      </p>
    {:else}
      <p class="muted" style="text-align:center;margin:8px 0 12px">No large, organised thunderstorm is forecast inside your range.</p>
    {/if}
    <div class="row" style="justify-content:center">
      <button class="btn small ghost" onclick={jumpToBest}><Icon name="clock" size={16} /> Show that hour</button>
      <button class="btn small ghost" onclick={() => (ui.tab = 'timeline')}>All windows</button>
    </div>
  </div>

  <div class="card">
    <div class="row between" style="margin-bottom:8px">
      <h2 style="margin:0">Hour by hour</h2>
      <span class="pill num">{fmtWeekday(h.t)} {fmtHour(h.t)}</span>
    </div>
    <HourChart analysis={a} selected={live.hour} onselect={(i) => (live.hour = i)} />
    <div class="row muted" style="gap:14px;margin-top:6px;font-size:12px">
      <span><i class="sw" style="background:linear-gradient(90deg,var(--r1),var(--r3))"></i> chance to photograph</span>
      <span><i class="sw tick"></i> storm potential</span>
      <span><i class="sw shade"></i> dark sky</span>
    </div>
  </div>

  <div class="card">
    <h2>{fmtDay(h.t)} · {fmtHour(h.t)}</h2>
    <div class="grid3">
      {#each [['Storm', h.potential], ['View', h.viewing], ['Overall', h.overall]] as [k, v] (k)}
        <div class="stat">
          <div class="k">{k}</div>
          <div class="v num">{Math.round(v as number)}</div>
          <div class="bar"><i style={`width:${v}%;background:${scoreColor(v as number, ramp)}`}></i></div>
        </div>
      {/each}
    </div>
    <ul class="why">
      {#each explain(h) as line (line)}
        <li>{line}</li>
      {/each}
    </ul>
  </div>

  {#if h.best}
    <div class="card">
      <h2>Aim your camera</h2>
      <div class="row" style="align-items:flex-start;gap:14px">
        <CompassDial bearing={h.best.bearingDeg} heading={compass.heading} size={150} />
        <div class="grow" style="flex:1;min-width:0">
          <div style="font-size:22px;font-weight:700">{fmtBearing(h.best.bearingDeg)}</div>
          <div class="muted" style="margin-bottom:8px">{fmtDist(h.best.distKm, settings.units)} to the storm centre</div>
          <div>Sprites would sit <strong class="num">{Math.max(0, Math.round(h.best.elevLowDeg))}°–{Math.round(h.best.elevHighDeg)}°</strong> above the horizon.</div>
          <div class="muted" style="margin-top:6px;font-size:13px">
            Storm area about {Math.round(h.best.areaKm2 / 100) * 100} km², reaching {Math.round(h.best.maxCape)} J/kg CAPE.
          </div>
        </div>
      </div>
      <div class="row" style="margin-top:12px;gap:10px">
        {#if compass.active}
          <button class="btn small ghost" onclick={stopCompass}>Stop compass</button>
          <span class="num" style="font-weight:700">
            {compass.heading == null ? 'Hold the phone up…' : turn}
            {#if compass.tilt != null}<span class="muted"> · tilt {Math.round(compass.tilt)}°</span>{/if}
          </span>
        {:else}
          <button class="btn small ghost" onclick={startCompass}><Icon name="compass" size={16} /> Live compass</button>
          {#if compass.error}<span class="muted" style="font-size:12px">{compass.error}</span>{/if}
        {/if}
      </div>
    </div>
  {/if}

  <div class="card">
    <h2>Sky</h2>
    <div class="grid3">
      <div class="stat">
        <div class="k">Sun</div>
        <div class="v num">{Math.round(h.sunAltDeg)}°</div>
        <div class="muted" style="font-size:11px">{skyLabel(h.sunAltDeg)}</div>
      </div>
      <div class="stat">
        <div class="k">Moon</div>
        <div class="v num">{Math.round(h.moonIllum * 100)}%</div>
        <div class="muted" style="font-size:11px">{h.moonAltDeg > 0 ? `up, ${Math.round(h.moonAltDeg)}° high` : 'below horizon'}</div>
      </div>
      <div class="stat">
        <div class="k">Clear sky</div>
        <div class="v num">{Math.round(h.clarity * 100)}%</div>
        <div class="muted" style="font-size:11px">towards the storm</div>
      </div>
    </div>
  </div>

  <p class="muted" style="text-align:center;font-size:12px;margin:2px 0 0">
    Updated {fmtAgo(data.forecast.fetchedAt)} · weather model data from Open-Meteo
  </p>
{/if}

<style>
  .why {
    margin: 12px 0 0;
    padding-left: 18px;
    font-size: 14px;
  }
  .why li {
    margin: 0 0 4px;
  }
  .sw {
    display: inline-block;
    width: 14px;
    height: 10px;
    margin-right: 4px;
    border-radius: 3px;
    vertical-align: -1px;
  }
  .sw.tick {
    height: 3px;
    vertical-align: 3px;
    background: var(--text);
    opacity: 0.7;
  }
  .sw.shade {
    background: var(--text);
    opacity: 0.18;
  }
</style>
