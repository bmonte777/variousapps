<script lang="ts">
  import * as maplibregl from 'maplibre-gl';
  import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
  maplibregl.setWorkerUrl(new URL(workerUrl, document.baseURI).href);
  import { onDestroy, onMount } from 'svelte';
  import { crsFor, fmtLatLng, project } from '../../lib/geo';
  import { t } from '../../lib/i18n';
  import type { Job } from '../../lib/models';
  import { fmtNum } from '../../lib/models';
  import { byJob, data } from '../../lib/store.svelte';
  import { themeNow, ui } from '../../lib/ui.svelte';
  import { SEV_LABEL, sortFindings } from '../../lib/export/gis';
  import Icon from '../common/Icon.svelte';

  let { job }: { job: Job } = $props();
  let el: HTMLDivElement;
  let map: maplibregl.Map | null = null;
  let markers: maplibregl.Marker[] = [];
  let base = $state<'map' | 'sat'>('sat');
  const findings = $derived(sortFindings(byJob(data.findings, job.id)));
  const located = $derived(findings.filter((f) => f.lat != null && f.lng != null));
  const unlocated = $derived(findings.filter((f) => f.lat == null || f.lng == null));
  const crs = $derived(crsFor(job.country, job.lng));

  const SHAPE: Record<string, string> = {
    critical: '<path d="M8 2h8l6 6v8l-6 6H8l-6-6V8z" fill="#B3261E" stroke="#fff" stroke-width="1.6"/>',
    serious: '<path d="M12 2l10 19H2z" fill="#E8590C" stroke="#fff" stroke-width="1.6"/>',
    moderate: '<path d="M12 2l10 10-10 10L2 12z" fill="#F5C518" stroke="#fff" stroke-width="1.6"/>',
    minor: '<circle cx="12" cy="12" r="9.5" fill="#4A90D2" stroke="#fff" stroke-width="1.6"/>',
  };

  function style(): maplibregl.StyleSpecification {
    const dark = themeNow() === 'night';
    const tiles =
      base === 'sat'
        ? ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}']
        : ['a', 'b', 'c', 'd'].map((s) => `https://${s}.basemaps.cartocdn.com/${dark ? 'dark_all' : 'light_all'}/{z}/{x}/{y}@2x.png`);
    return {
      version: 8,
      sources: { base: { type: 'raster', tiles, tileSize: base === 'sat' ? 256 : 512, maxzoom: base === 'sat' ? 19 : 20, attribution: base === 'sat' ? 'Esri World Imagery' : '© OpenStreetMap contributors © CARTO' } },
      layers: [{ id: 'base', type: 'raster', source: 'base' }],
    };
  }

  function draw() {
    if (!map) return;
    for (const m of markers) m.remove();
    markers = [];
    for (const f of located) {
      const div = document.createElement('button');
      div.className = 'mk';
      div.setAttribute('aria-label', `${f.code} ${SEV_LABEL.en[f.severity]}`);
      div.innerHTML = `<svg width="26" height="26" viewBox="0 0 24 24">${SHAPE[f.severity]}</svg><span>${f.code}</span>`;
      div.onclick = () => {
        ui.findingId = f.id;
        ui.officeTab = 'findings';
      };
      markers.push(new maplibregl.Marker({ element: div }).setLngLat([f.lng!, f.lat!]).addTo(map));
    }
    const pts = located.map((f) => [f.lng!, f.lat!] as [number, number]);
    if (!pts.length && job.lng != null && job.lat != null) pts.push([job.lng, job.lat]);
    if (pts.length === 1) map.jumpTo({ center: pts[0], zoom: 18 });
    else if (pts.length > 1) {
      const b = pts.reduce((acc, p) => acc.extend(p), new maplibregl.LngLatBounds(pts[0], pts[0]));
      map.fitBounds(b, { padding: 60, maxZoom: 20, duration: 0 });
    }
  }

  let mapError = $state('');
  onMount(() => {
    try {
      map = new maplibregl.Map({ container: el, style: style(), center: [job.lng ?? -9.14, job.lat ?? 38.72], zoom: job.lat != null ? 16 : 6, attributionControl: { compact: true } });
      map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-right');
      map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');
      draw();
      map.on('load', draw);
    } catch (e) {
      map = null;
      mapError = (e as Error).message || 'Map unavailable';
    }
  });
  onDestroy(() => map?.remove());

  $effect(() => {
    void base;
    void ui.systemDark;
    try {
      map?.setStyle(style());
    } catch {
      /* ignore */
    }
  });
  $effect(() => {
    void located.length;
    draw();
  });
</script>

<div class="wrap">
  <div class="mapbox">
    <div bind:this={el} class="map"></div>
    {#if mapError}<div class="sp-empty maperr">{t('The map could not start on this device (graphics). The positions are listed on the right and go into the KMZ and GeoPackage.')}</div>{/if}
    <div class="sp-seg over" role="group" aria-label={t('Base map')}>
      <button aria-pressed={base === 'sat'} onclick={() => (base = 'sat')}>{t('Satellite')}</button>
      <button aria-pressed={base === 'map'} onclick={() => (base = 'map')}>{t('Map')}</button>
    </div>
  </div>
  <aside class="side sp-scroll">
    <p class="sp-eyebrow">{t('Findings on the map')} · {located.length}/{findings.length}</p>
    <div class="sp-row">
      {#each ['critical', 'serious', 'moderate', 'minor'] as s}
        <span class="sp-pill sp-pill--{s}">{t(SEV_LABEL.en[s as 'minor'])} {findings.filter((f) => f.severity === s).length}</span>
      {/each}
    </div>
    <table class="sp-table">
      <thead><tr><th>ID</th><th>{t('Position')} · {crs.name}</th><th class="num">ΔT</th></tr></thead>
      <tbody>
        {#each located as f (f.id)}
          {@const xy = project(crs, f.lng!, f.lat!)}
          <tr>
            <td><button class="sp-btn sp-btn--ghost sp-btn--sm" onclick={() => { ui.findingId = f.id; ui.officeTab = 'findings'; }}><Icon name={f.severity} size={16} />{f.code}</button></td>
            <td class="sp-mono sp-small">{xy[0].toFixed(1)} · {xy[1].toFixed(1)}<br /><span class="sp-muted">{fmtLatLng(f.lat, f.lng)}</span></td>
            <td class="num">{f.dT != null ? `+${fmtNum(f.dT)}` : '—'}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    {#if unlocated.length}
      <p class="sp-callout sp-callout--lume"><span>{t('{n} finding(s) have no position: they appear in the report but not in KMZ/GeoPackage. Add latitude and longitude in Findings.', { n: unlocated.length })}</span></p>
    {/if}
  </aside>
</div>

<style>
  .wrap { flex-grow: 1; min-height: 0; display: flex; }
  .mapbox { position: relative; flex-grow: 1; min-width: 0; }
  .map { position: absolute; inset: 0; background: #10181f; }
  .maperr { position: absolute; inset: 0; display: grid; place-items: center; color: #a2afb8; }
  .over { position: absolute; left: 12px; top: 12px; z-index: 2; }
  .side { width: 380px; flex: none; border-left: 1px solid var(--line); padding: 16px; display: flex; flex-direction: column; gap: 12px; background: var(--surface-raised); }
  @media (max-width: 900px) { .wrap { flex-direction: column; } .mapbox { min-height: 55vh; } .side { width: auto; } }
  .sp-seg { display: inline-flex; border: 1px solid var(--line-strong); border-radius: var(--radius-md); overflow: hidden; }
  .sp-seg button { min-height: 36px; padding: 0 12px; border: 0; background: var(--surface-raised); color: var(--ink); font: 600 13px/1 var(--font-sans); cursor: pointer; }
  .sp-seg button + button { border-left: 1px solid var(--line-strong); }
  .sp-seg button[aria-pressed='true'] { background: var(--ink); color: var(--surface); }
  :global(.mk) { display: flex; align-items: center; gap: 3px; background: none; border: 0; padding: 0; cursor: pointer; }
  :global(.mk span) { font: 600 11px/1 var(--font-mono); color: #f6f3ee; background: rgba(11, 20, 28, 0.82); padding: 2px 5px; border-radius: 3px; }
</style>
