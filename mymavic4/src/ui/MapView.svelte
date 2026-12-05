<script lang="ts">
  import * as maplibregl from 'maplibre-gl';
  import type { Map as MlMap, GeoJSONSource, MapMouseEvent } from 'maplibre-gl';
  import type { Feature, FeatureCollection } from 'geojson';
  import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
  import { onDestroy, onMount } from 'svelte';
  import type { LatLon, Plan, Obstacle, OsmFeature } from '../lib/engine';
  import { LocalFrame } from '../lib/engine';
  import { settings, saveSettings, type Basemap } from '../lib/state.svelte';
  import { missionColor } from '../lib/colors';
  import { BASEMAPS, LABEL_TILES, registerProtocols } from '../lib/basemaps';
  import Icon from './Icon.svelte';

  interface Props {
    centre: LatLon | null;
    origin: LatLon | null;
    features?: OsmFeature[] | null;
    obstacles?: Obstacle[] | null;
    subjectLL?: LatLon[] | null;
    lineLL?: LatLon[] | null;
    draft?: LatLon[] | null;
    takeoff?: LatLon | null;
    courtyard?: { centre: LatLon; radius: number } | null;
    plan?: Plan | null;
    visible?: Record<string, boolean>;
    onpick?: (ll: LatLon, featureId: string | null) => void;
    /** Change this number to fly to `centre` again (e.g. after a new search for the same place). */
    flyNonce?: number;
    /** Splat coverage points: [lon, lat, 'good' | 'thin' | 'none']. */
    coverage?: [number, number, string][] | null;
  }
  let { centre, origin, features = null, obstacles = null, subjectLL = null, lineLL = null, draft = null, takeoff = null, courtyard = null, plan = null, visible = {}, onpick, flyNonce = 0, coverage = null }: Props = $props();
  let baseError = $state('');
  let baseErrors = 0;

  let el: HTMLDivElement;
  let map: MlMap | null = null;
  let ready = $state(false);
  let layersOpen = $state(false);
  let bearing = $state(0);
  let tilted = $state(false);
  const resetNorth = () => map?.easeTo({ bearing: 0, pitch: 0 });
  const recentre = () => { if (map && centre) map.flyTo({ center: [centre.lon, centre.lat], zoom: Math.max(map.getZoom(), 17), speed: 1.8 }); };

  const fc = (features: Feature[]): FeatureCollection => ({ type: 'FeatureCollection', features });
  const ring = (pts: LatLon[]) => { const r = pts.map((p) => [p.lon, p.lat]); if (r.length) r.push(r[0]); return r; };

  const emptyStyle: maplibregl.StyleSpecification = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#1c2026' } }] };

  /** Swap the imagery under the planning layers. */
  function setBase(m: MlMap, which: Basemap, labels: boolean) {
    for (const id of ['labels1', 'labels0', 'base', 'base-under']) { if (m.getLayer(id)) m.removeLayer(id); if (m.getSource(id)) m.removeSource(id); }
    const before = m.getLayer('area-fill') ? 'area-fill' : undefined;
    let def = BASEMAPS[which] ?? BASEMAPS.esri;
    if (def.needsMaptiler && !settings.maptilerKey) def = BASEMAPS.esri;
    if (def.underlay) {
      const e = BASEMAPS.esri;
      m.addSource('base-under', { type: 'raster', tiles: e.tiles(''), tileSize: e.tileSize, maxzoom: e.maxzoom, attribution: e.attribution });
      m.addLayer({ id: 'base-under', type: 'raster', source: 'base-under' }, before);
    }
    m.addSource('base', { type: 'raster', tiles: def.tiles(settings.maptilerKey), tileSize: def.tileSize, maxzoom: def.maxzoom, minzoom: def.minzoom ?? 0, attribution: def.attribution });
    m.addLayer({ id: 'base', type: 'raster', source: 'base', minzoom: def.minzoom ?? 0 }, before);
    if (labels && which !== 'osm') LABEL_TILES.forEach((t, i) => {
      m.addSource(`labels${i}`, { type: 'raster', tiles: [t], tileSize: 256, maxzoom: 19 });
      m.addLayer({ id: `labels${i}`, type: 'raster', source: `labels${i}` }, before);
    });
    baseErrors = 0; baseError = '';
  }

  function addLayers(m: MlMap) {
    const empty = fc([]);
    for (const id of ['cov', 'area', 'subject', 'line', 'draft', 'courtyard', 'takeoff', 'paths', 'wps']) m.addSource(id, { type: 'geojson', data: empty });
    const obsColor: maplibregl.ExpressionSpecification = ['case', ['get', 'lidar'], '#51cf66', ['get', 'estimated'], '#f59f00', '#dee2e6'];
    m.addLayer({ id: 'area-fill', type: 'fill', source: 'area', filter: ['==', '$type', 'Polygon'], paint: { 'fill-color': obsColor, 'fill-opacity': 0.18 } });
    m.addLayer({ id: 'area-line', type: 'line', source: 'area', filter: ['==', '$type', 'Polygon'], paint: { 'line-color': obsColor, 'line-width': 1 } });
    m.addLayer({ id: 'area-pts', type: 'circle', source: 'area', filter: ['==', '$type', 'Point'], paint: { 'circle-radius': 5, 'circle-color': obsColor, 'circle-opacity': 0.5, 'circle-stroke-color': obsColor, 'circle-stroke-width': 1 } });
    m.addLayer({ id: 'subject-fill', type: 'fill', source: 'subject', paint: { 'fill-color': '#ffd43b', 'fill-opacity': 0.25 } });
    m.addLayer({ id: 'subject-line', type: 'line', source: 'subject', paint: { 'line-color': '#ffd43b', 'line-width': 2.5 } });
    m.addLayer({ id: 'cov', type: 'circle', source: 'cov', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 15, 1.5, 19, 4], 'circle-color': ['match', ['get', 'c'], 'good', '#40c057', 'thin', '#fab005', '#fa5252'], 'circle-opacity': 0.9 } });
    m.addLayer({ id: 'line', type: 'line', source: 'line', paint: { 'line-color': '#ffd43b', 'line-width': 4, 'line-opacity': 0.8 } });
    m.addLayer({ id: 'draft-line', type: 'line', source: 'draft', paint: { 'line-color': '#ffffff', 'line-width': 2, 'line-dasharray': [2, 2] } });
    m.addLayer({ id: 'draft-pts', type: 'circle', source: 'draft', filter: ['==', '$type', 'Point'], paint: { 'circle-radius': 4, 'circle-color': '#fff' } });
    m.addLayer({ id: 'courtyard', type: 'line', source: 'courtyard', paint: { 'line-color': '#69db7c', 'line-width': 2, 'line-dasharray': [1, 1] } });
    m.addLayer({ id: 'paths', type: 'line', source: 'paths', paint: { 'line-color': ['get', 'color'], 'line-width': 2, 'line-opacity': 0.9 } });
    m.addLayer({ id: 'wps', type: 'circle', source: 'wps', paint: { 'circle-radius': 3.5, 'circle-color': ['get', 'color'], 'circle-stroke-color': '#000', 'circle-stroke-width': 0.6 } });
    m.addLayer({ id: 'takeoff', type: 'circle', source: 'takeoff', paint: { 'circle-radius': 8, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 3 } });
    const pop = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
    m.on('mousemove', 'wps', (e) => {
      const p = e.features?.[0]?.properties as Record<string, string> | undefined;
      if (!p) return;
      pop.setLngLat(e.lngLat).setText(`${p.label} · ${p.h} m · gimbal ${p.pitch}° · heading ${p.head}°`).addTo(m);
    });
    m.on('mouseleave', 'wps', () => pop.remove());
    m.on('mousemove', 'area-fill', (e) => {
      const p = e.features?.[0]?.properties as Record<string, string | boolean> | undefined;
      if (!p) return;
      pop.setLngLat(e.lngLat).setText(`${p.name} · ${p.height} m${p.estimated ? ' (estimate)' : ''}`).addTo(m);
    });
    m.on('mouseleave', 'area-fill', () => pop.remove());
    m.on('mousemove', 'area-pts', (e) => {
      const p = e.features?.[0]?.properties as Record<string, string | boolean> | undefined;
      if (p) pop.setLngLat(e.lngLat).setText(`${p.name}`).addTo(m);
    });
    m.on('mouseleave', 'area-pts', () => pop.remove());
    m.on('click', (e: MapMouseEvent) => {
      const hit = m.queryRenderedFeatures(e.point, { layers: ['area-fill', 'area-pts'] })[0];
      onpick?.({ lat: e.lngLat.lat, lon: e.lngLat.lng }, (hit?.properties?.id as string) ?? null);
    });
  }

  onMount(() => {
    maplibregl.setWorkerUrl(new URL(workerUrl, document.baseURI).href);
    registerProtocols(maplibregl);
    const m = new maplibregl.Map({ container: el, style: emptyStyle, center: centre ? [centre.lon, centre.lat] : [-8.2, 39.6], zoom: centre ? 17 : 6, maxZoom: 21, attributionControl: { compact: true } });
    m.on('rotate', () => (bearing = m.getBearing()));
    m.on('pitch', () => (tilted = m.getPitch() > 1));
    m.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');
    m.on('load', () => { addLayers(m); setBase(m, settings.basemap, settings.labels); ready = true; });
    m.on('error', (e) => {
      const sid = (e as unknown as { sourceId?: string }).sourceId;
      if (sid !== 'base') return;
      if (++baseErrors >= 4) baseError = `${BASEMAPS[settings.basemap]?.label ?? 'The imagery'} is not loading here. Pick another map with the layers button, or use “Test connections” in Settings.`;
    });
    map = m;
    // Keep the map's centre in the part not covered by the floating panels.
    const fit = () => {
      if (!probe) return;
      const a = el.getBoundingClientRect(), b = probe.getBoundingClientRect();
      if (!b.width || !b.height) return;
      m.setPadding({ top: Math.max(0, b.top - a.top), left: Math.max(0, b.left - a.left), right: Math.max(0, a.right - b.right), bottom: Math.max(0, a.bottom - b.bottom) });
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el); if (probe) ro.observe(probe);
    fit();
    stopFit = () => ro.disconnect();
  });
  let probe = $state<HTMLDivElement>();
  let stopFit = () => {};
  onDestroy(() => { stopFit(); map?.remove(); });

  // Fly to a new centre.
  let lastCentre = '';
  $effect(() => {
    const k = centre ? `${centre.lat.toFixed(6)},${centre.lon.toFixed(6)}|${flyNonce}` : '';
    if (map && centre && k !== lastCentre) { lastCentre = k; map.flyTo({ center: [centre.lon, centre.lat], zoom: Math.max(map.getZoom(), 17), speed: 1.8 }); }
  });

  // Imagery choice.
  let lastBase = '';
  $effect(() => {
    const k = `${settings.basemap}|${settings.labels}|${settings.maptilerKey ? 1 : 0}`;
    if (ready && map && k !== lastBase) { if (lastBase) setBase(map, settings.basemap, settings.labels); lastBase = k; }
  });
  function pickBase(v: string) { settings.basemap = v as Basemap; saveSettings(); }

  // Data layers.
  $effect(() => {
    if (!ready || !map) return;
    const fr = origin ? new LocalFrame(origin) : null;
    const src = (id: string) => map!.getSource(id) as GeoJSONSource;
    const obs = obstacles ?? null;
    if (fr && obs) {
      src('area').setData(fc(obs.filter((o) => o.poly.length >= 3 || o.poly.length === 1).map((o) => {
        const props = { id: o.id, name: o.name, height: Math.round(o.height), estimated: o.estimated, lidar: !!o.lidar };
        if (o.poly.length === 1) { const q = fr.toLL(o.poly[0]); return { type: 'Feature' as const, properties: props, geometry: { type: 'Point' as const, coordinates: [q.lon, q.lat] } }; }
        return { type: 'Feature' as const, properties: props, geometry: { type: 'Polygon' as const, coordinates: [ring(o.poly.map((q) => fr.toLL(q)))] } };
      })));
    } else if (fr && features) {
      src('area').setData(fc(features.filter((f) => f.closed && f.poly.length >= 3).map((f) => ({ type: 'Feature', properties: { id: f.id, name: f.name || f.tags.building || f.tags.historic || 'feature', height: '?', estimated: true }, geometry: { type: 'Polygon', coordinates: [ring(f.poly.map((q) => fr.toLL(q)))] } }))));
    } else src('area').setData(fc([]));
    src('subject').setData(fc(subjectLL && subjectLL.length >= 3 ? [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring(subjectLL)] } }] : []));
    src('cov').setData(fc((coverage ?? []).map(([lon, lat, c]) => ({ type: 'Feature' as const, properties: { c }, geometry: { type: 'Point' as const, coordinates: [lon, lat] } }))));
    src('line').setData(fc(lineLL && lineLL.length >= 2 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: lineLL.map((p) => [p.lon, p.lat]) } }] : []));
    src('draft').setData(fc(draft && draft.length ? [
      { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: draft.map((p) => [p.lon, p.lat]) } },
      ...draft.map((p) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'Point' as const, coordinates: [p.lon, p.lat] } })),
    ] : []));
    if (courtyard && fr) {
      const c = fr.toXY(courtyard.centre);
      const pts = Array.from({ length: 41 }, (_, i) => fr.toLL({ x: c.x + courtyard.radius * Math.sin((i / 40) * 2 * Math.PI), y: c.y + courtyard.radius * Math.cos((i / 40) * 2 * Math.PI) }));
      src('courtyard').setData(fc([{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: pts.map((p) => [p.lon, p.lat]) } }]));
    } else src('courtyard').setData(fc([]));
    src('takeoff').setData(fc(takeoff ? [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [takeoff.lon, takeoff.lat] } }] : []));
    if (plan) {
      const pf = new LocalFrame(plan.origin);
      const ms = plan.missions.filter((m) => visible[m.id] ?? /^(S|A|K|F|P|G|T0)/.test(m.id));
      src('paths').setData(fc(ms.map((m) => ({ type: 'Feature', properties: { color: missionColor(m.id) }, geometry: { type: 'LineString', coordinates: m.wps.map((w) => { const q = pf.toLL(w); return [q.lon, q.lat]; }) } }))));
      src('wps').setData(fc(ms.flatMap((m) => m.wps.map((w, i) => { const q = pf.toLL(w); return { type: 'Feature' as const, properties: { color: missionColor(m.id), label: `${m.id}-${i + 1} ${w.tag}`, h: w.h, pitch: w.pitch, head: Math.round(w.head) }, geometry: { type: 'Point' as const, coordinates: [q.lon, q.lat] } }; }))));
    } else { src('paths').setData(fc([])); src('wps').setData(fc([])); }
  });
</script>

<div class="map" bind:this={el}></div>
<div class="freearea" bind:this={probe} aria-hidden="true"></div>
<div class="mapctl float" role="toolbar" aria-label="Map">
  <button class:on={layersOpen} onclick={() => (layersOpen = !layersOpen)} title="Map imagery" aria-label="Map imagery" aria-expanded={layersOpen}><Icon name="stack" /></button>
  <span class="sep"></span>
  <button onclick={() => map?.zoomIn()} title="Zoom in" aria-label="Zoom in"><Icon name="plus" /></button>
  <button onclick={() => map?.zoomOut()} title="Zoom out" aria-label="Zoom out"><Icon name="minus" /></button>
  <button onclick={resetNorth} title="North up, flat" aria-label="North up"><span class="needle" style:transform="rotate({-bearing}deg)" class:tilt={tilted}><Icon name="compass" /></span></button>
  {#if centre}<button onclick={recentre} title="Back to the subject" aria-label="Back to the subject"><Icon name="focus" /></button>{/if}
</div>
{#if layersOpen}
  <div class="layers float">
    <div class="lt">Map imagery</div>
    {#each Object.entries(BASEMAPS) as [k, d]}
      {#if !d.needsMaptiler || settings.maptilerKey}
        <button class="opt" class:on={settings.basemap === k} onclick={() => pickBase(k)}>{d.label}</button>
      {/if}
    {/each}
    <label class="names"><input type="checkbox" checked={settings.labels} onchange={(e) => { settings.labels = (e.target as HTMLInputElement).checked; saveSettings(); }} /> Place names and roads</label>
  </div>
{/if}
{#if baseError}<div class="baseerr warn caution" role="status">{baseError}</div>{/if}

<style>
  .map { position: absolute; inset: 0; background: var(--bg); }
  .map :global(.maplibregl-ctrl-bottom-left) { left: var(--map-pad-left, 0px); bottom: var(--map-pad-bottom, 0px); }
  .map :global(.maplibregl-ctrl-bottom-right) { right: var(--map-pad-right, 0px); bottom: var(--map-pad-bottom, 0px); }
  .mapctl {
    position: absolute; z-index: 7; left: var(--gap); bottom: var(--map-pad-bottom, calc(var(--gap) + var(--safe-bottom)));
    display: grid; gap: 2px; padding: 4px; border-radius: var(--r-lg);
  }
  .mapctl button { width: 40px; height: 40px; min-height: 0; padding: 0; border: 1px solid transparent; background: transparent; color: var(--ink-2); }
  .mapctl button:hover:not(:disabled) { background: var(--hover); color: var(--ink); }
  .mapctl button.on { background: var(--accent-soft); border-color: var(--accent-line); color: var(--accent-ink); }
  .freearea {
    position: absolute; visibility: hidden; pointer-events: none;
    top: calc(var(--top-h) + 48px); left: var(--map-pad-left, 0px); right: var(--map-pad-right, 0px); bottom: var(--map-pad-bottom, 0px);
  }
  .sep { height: 1px; background: var(--line); margin: 2px 6px; }
  .needle { display: inline-grid; transition: transform 0.15s var(--ease); }
  .needle.tilt { color: var(--accent-ink); }
  .layers {
    position: absolute; z-index: 9; left: calc(var(--gap) + 58px); bottom: var(--map-pad-bottom, calc(var(--gap) + var(--safe-bottom)));
    width: 250px; padding: 6px; border-radius: var(--r-lg); display: grid; gap: 2px;
    animation: pop 0.16s var(--ease);
  }
  .lt { font-size: var(--fs-xs); font-weight: 600; color: var(--mute); padding: 6px 8px 4px; }
  .opt { justify-content: flex-start; text-align: left; border-color: transparent; background: transparent; font-weight: 480; }
  .opt:hover:not(:disabled) { background: var(--hover); }
  .opt.on { border-color: var(--accent-line); background: var(--accent-soft); color: var(--ink); font-weight: 600; }
  .names { display: flex; gap: 8px; align-items: center; color: var(--ink); padding: 10px 8px 6px; border-top: 1px solid var(--line); margin-top: 4px; font-weight: 450; }
  .baseerr {
    position: absolute; top: calc(var(--top-h) + 52px); left: var(--map-pad-left, var(--gap)); right: var(--map-pad-right, var(--gap));
    max-width: 560px; margin: 0 auto; z-index: 3; box-shadow: var(--shadow);
  }
  @keyframes pop { from { opacity: 0; transform: translateY(4px); } }
</style>
