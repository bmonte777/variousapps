<script lang="ts">
  import * as maplibregl from 'maplibre-gl';
  import type { Map as MlMap, GeoJSONSource, MapMouseEvent } from 'maplibre-gl';
  import type { Feature, FeatureCollection } from 'geojson';
  import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
  import { onDestroy, onMount } from 'svelte';
  import type { LatLon, Plan, Obstacle, OsmFeature } from '../lib/engine';
  import { LocalFrame } from '../lib/engine';
  import { settings } from '../lib/state.svelte';
  import { missionColor } from '../lib/colors';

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
  }
  let { centre, origin, features = null, obstacles = null, subjectLL = null, lineLL = null, draft = null, takeoff = null, courtyard = null, plan = null, visible = {}, onpick }: Props = $props();

  let el: HTMLDivElement;
  let map: MlMap | null = null;
  let ready = $state(false);

  const fc = (features: Feature[]): FeatureCollection => ({ type: 'FeatureCollection', features });
  const ring = (pts: LatLon[]) => { const r = pts.map((p) => [p.lon, p.lat]); if (r.length) r.push(r[0]); return r; };

  function style(): maplibregl.StyleSpecification | string {
    if (settings.maptilerKey) return `https://api.maptiler.com/maps/hybrid/style.json?key=${encodeURIComponent(settings.maptilerKey)}`;
    return {
      version: 8,
      sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, attribution: '© OpenStreetMap contributors' } },
      layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
    };
  }

  function addLayers(m: MlMap) {
    const empty = fc([]);
    for (const id of ['area', 'subject', 'line', 'draft', 'courtyard', 'takeoff', 'paths', 'wps']) m.addSource(id, { type: 'geojson', data: empty });
    m.addLayer({ id: 'area-fill', type: 'fill', source: 'area', paint: { 'fill-color': ['case', ['get', 'estimated'], '#f59f00', '#4dabf7'], 'fill-opacity': 0.18 } });
    m.addLayer({ id: 'area-line', type: 'line', source: 'area', paint: { 'line-color': ['case', ['get', 'estimated'], '#f59f00', '#4dabf7'], 'line-width': 1 } });
    m.addLayer({ id: 'subject-fill', type: 'fill', source: 'subject', paint: { 'fill-color': '#ffd43b', 'fill-opacity': 0.25 } });
    m.addLayer({ id: 'subject-line', type: 'line', source: 'subject', paint: { 'line-color': '#ffd43b', 'line-width': 2.5 } });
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
    m.on('click', (e: MapMouseEvent) => {
      const hit = m.queryRenderedFeatures(e.point, { layers: ['area-fill'] })[0];
      onpick?.({ lat: e.lngLat.lat, lon: e.lngLat.lng }, (hit?.properties?.id as string) ?? null);
    });
  }

  onMount(() => {
    maplibregl.setWorkerUrl(new URL(workerUrl, document.baseURI).href);
    const m = new maplibregl.Map({ container: el, style: style(), center: centre ? [centre.lon, centre.lat] : [-8.2, 39.6], zoom: centre ? 17 : 6, attributionControl: { compact: true } });
    m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
    m.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');
    m.on('load', () => { addLayers(m); ready = true; });
    map = m;
  });
  onDestroy(() => map?.remove());

  // Fly to a new centre.
  let lastCentre = '';
  $effect(() => {
    const k = centre ? `${centre.lat.toFixed(6)},${centre.lon.toFixed(6)}` : '';
    if (map && centre && k !== lastCentre) { lastCentre = k; map.flyTo({ center: [centre.lon, centre.lat], zoom: Math.max(map.getZoom(), 17), speed: 1.6 }); }
  });

  // Data layers.
  $effect(() => {
    if (!ready || !map) return;
    const fr = origin ? new LocalFrame(origin) : null;
    const src = (id: string) => map!.getSource(id) as GeoJSONSource;
    const obs = obstacles ?? null;
    if (fr && obs) {
      src('area').setData(fc(obs.filter((o) => o.poly.length >= 3).map((o) => ({ type: 'Feature', properties: { id: o.id, name: o.name, height: Math.round(o.height), estimated: o.estimated }, geometry: { type: 'Polygon', coordinates: [ring(o.poly.map((q) => fr.toLL(q)))] } }))));
    } else if (fr && features) {
      src('area').setData(fc(features.filter((f) => f.closed && f.poly.length >= 3).map((f) => ({ type: 'Feature', properties: { id: f.id, name: f.name || f.tags.building || f.tags.historic || 'feature', height: '?', estimated: true }, geometry: { type: 'Polygon', coordinates: [ring(f.poly.map((q) => fr.toLL(q)))] } }))));
    } else src('area').setData(fc([]));
    src('subject').setData(fc(subjectLL && subjectLL.length >= 3 ? [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring(subjectLL)] } }] : []));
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

<style>
  .map { position: absolute; inset: 0; }
</style>
