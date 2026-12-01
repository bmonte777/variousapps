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

  const fc = (features: Feature[]): FeatureCollection => ({ type: 'FeatureCollection', features });
  const ring = (pts: LatLon[]) => { const r = pts.map((p) => [p.lon, p.lat]); if (r.length) r.push(r[0]); return r; };

  const emptyStyle: maplibregl.StyleSpecification = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#20252b' } }] };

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
    const obsColor: maplibregl.ExpressionSpecification = ['case', ['get', 'lidar'], '#51cf66', ['get', 'estimated'], '#f59f00', '#4dabf7'];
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
    m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
    m.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');
    m.on('load', () => { addLayers(m); setBase(m, settings.basemap, settings.labels); ready = true; });
    m.on('error', (e) => {
      const sid = (e as unknown as { sourceId?: string }).sourceId;
      if (sid !== 'base') return;
      if (++baseErrors >= 4) baseError = `${BASEMAPS[settings.basemap]?.label ?? 'The imagery'} is not loading here. Pick another map above, or use “Test connections” in Settings.`;
    });
    map = m;
  });
  onDestroy(() => map?.remove());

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
      const ms = plan.missions.filter((m) => visible[m.id] ?? /^(S|A|K|F|T0)/.test(m.id));
      src('paths').setData(fc(ms.map((m) => ({ type: 'Feature', properties: { color: missionColor(m.id) }, geometry: { type: 'LineString', coordinates: m.wps.map((w) => { const q = pf.toLL(w); return [q.lon, q.lat]; }) } }))));
      src('wps').setData(fc(ms.flatMap((m) => m.wps.map((w, i) => { const q = pf.toLL(w); return { type: 'Feature' as const, properties: { color: missionColor(m.id), label: `${m.id}-${i + 1} ${w.tag}`, h: w.h, pitch: w.pitch, head: Math.round(w.head) }, geometry: { type: 'Point' as const, coordinates: [q.lon, q.lat] } }; }))));
    } else { src('paths').setData(fc([])); src('wps').setData(fc([])); }
  });
</script>

<div class="map" bind:this={el}></div>
<div class="basepick">
  <select value={settings.basemap} onchange={(e) => pickBase((e.target as HTMLSelectElement).value)} title="Map imagery">
    {#each Object.entries(BASEMAPS) as [k, d]}
      {#if !d.needsMaptiler || settings.maptilerKey}<option value={k}>{d.label}</option>{/if}
    {/each}
  </select>
  <label title="Place names and roads"><input type="checkbox" checked={settings.labels} onchange={(e) => { settings.labels = (e.target as HTMLInputElement).checked; saveSettings(); }} /> Names</label>
</div>
{#if baseError}<div class="baseerr">{baseError}</div>{/if}

<style>
  .map { position: absolute; inset: 0; }
  .basepick { position: absolute; top: 10px; left: 10px; z-index: 3; display: flex; gap: 8px; align-items: center; background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 4px 8px; font-size: 13px; }
  .basepick select { padding: 3px 6px; font-size: 13px; }
  .basepick label { display: flex; gap: 4px; align-items: center; white-space: nowrap; }
  .baseerr { position: absolute; top: 52px; left: 10px; right: 60px; z-index: 3; background: var(--panel); border-left: 4px solid #f59f00; padding: 6px 10px; font-size: 13px; border-radius: 6px; }
</style>
