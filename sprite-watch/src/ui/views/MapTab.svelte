<script lang="ts">
  import { onDestroy } from 'svelte';
  import { fmtBearing, fmtDay, fmtDist, fmtHour } from '../../lib/format.ts';
  import { data, isNight, live, mapStyleId, settings } from '../../lib/store.svelte.ts';
  import { potentialLabel } from '../../lib/model.ts';
  import Icon from '../Icon.svelte';
  import MapView from '../MapView.svelte';

  let playing = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;
  let selectedId = $state<number | null>(null);

  const a = $derived(data.analysis);
  const fc = $derived(data.forecast);
  const h = $derived(a ? a.hours[Math.min(live.hour, a.hours.length - 1)] : null);
  const cluster = $derived(h ? (h.clusters.find((c) => c.id === selectedId) ?? h.best ?? h.clusters[0] ?? null) : null);
  const style = $derived(mapStyleId());
  const ink = $derived(style === 'dark-matter' ? '#ffffff' : '#1b1b2a');
  const mapKey = $derived(fc ? `${fc.grid.center.lat},${fc.grid.center.lon},${fc.grid.radiusKm},${style}` : 'none');

  function toggle() {
    playing = !playing;
    clearInterval(timer);
    if (playing && a) {
      timer = setInterval(() => {
        live.hour = live.hour + 1 >= a.hours.length ? 0 : live.hour + 1;
      }, 650);
    }
  }
  onDestroy(() => clearInterval(timer));
</script>

{#if fc && a && h}
  {#key mapKey}
    <MapView
      forecast={fc}
      analysis={a}
      hour={live.hour}
      styleId={style}
      ramp={live.palette?.ramp ?? ['#3B3358', '#6C4FA3', '#C94F8A', '#FF5A3C', '#FFC15E']}
      {ink}
      units={settings.units}
      {selectedId}
      onpick={(id) => (selectedId = id)}
    />
  {/key}
  <div class="panel">
    <div class="row" style="gap:10px">
      <button class="icon-btn" onclick={toggle} aria-label={playing ? 'Pause' : 'Play forecast'}>
        <Icon name={playing ? 'pause' : 'play'} size={18} />
      </button>
      <input
        class="slider"
        type="range"
        min="0"
        max={a.hours.length - 1}
        value={live.hour}
        aria-label="Forecast hour"
        oninput={(e) => {
          live.hour = Number((e.currentTarget as HTMLInputElement).value);
          if (playing) toggle();
        }}
      />
      <div class="num" style="min-width:86px;text-align:right;font-weight:700">{fmtDay(h.t).split(' ')[0]} {fmtHour(h.t)}</div>
    </div>
    <div class="info">
      {#if cluster}
        <div class="row between">
          <strong>{potentialLabel(cluster.potential)} storm potential · <span class="num">{Math.round(cluster.potential)}</span></strong>
          <span class="pill">{cluster.inRange ? 'in range' : cluster.distKm < 60 ? 'overhead' : 'out of range'}</span>
        </div>
        <div class="muted" style="font-size:13px">
          {fmtBearing(cluster.bearingDeg)} · {fmtDist(cluster.distKm, settings.units)} · about {Math.round(cluster.areaKm2 / 100) * 100} km² · sprites {Math.max(0, Math.round(cluster.elevLowDeg))}–{Math.round(cluster.elevHighDeg)}° up
        </div>
      {:else}
        <div class="muted">No thunderstorm cells forecast in range at this hour. Faint blue patches are steady rain.</div>
      {/if}
    </div>
  </div>
{:else}
  <div class="card" style="margin:14px;text-align:center;padding:36px 16px">
    {#if live.loading}Loading the forecast…{:else}Load the forecast on the Tonight tab first.{/if}
  </div>
{/if}

<style>
  .panel {
    padding: 10px 14px 10px;
    background: var(--surface);
    border-top: var(--border) solid var(--line);
  }
  .info {
    margin-top: 8px;
    min-height: 44px;
  }
  .slider {
    flex: 1;
    min-width: 0;
    accent-color: var(--accent);
  }
</style>
