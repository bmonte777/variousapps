<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { LngLatBounds, Map as MLMap, Marker, NavigationControl, ScaleControl, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl';
  import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
  import 'maplibre-gl/dist/maplibre-gl.css';
  import { destination } from '../lib/geo.ts';
  import { fmtDist } from '../lib/format.ts';
  import { cellActive, cellRain } from '../lib/model.ts';
  import { MAP_STYLE_URL, scoreColor, type MapStyleId } from '../lib/themes.ts';
  import type { Analysis, Forecast } from '../lib/types.ts';

  interface Props {
    forecast: Forecast;
    analysis: Analysis;
    hour: number;
    styleId: MapStyleId;
    ramp: readonly string[];
    ink: string;
    units: 'km' | 'mi';
    selectedId: number | null;
    onpick: (id: number | null) => void;
  }
  let { forecast, analysis, hour, styleId, ramp, ink, units, selectedId, onpick }: Props = $props();

  let el: HTMLDivElement;
  let map: MLMap | null = null;
  let ready = $state(false);
  let markers: Marker[] = [];
  let observer: Marker | null = null;

  const rings = $derived.by(() => {
    const r = forecast.grid.radiusKm;
    return [r / 3, (2 * r) / 3, r].map((x) => Math.round(x / 10) * 10);
  });

  function ringsGeoJSON() {
    const c = forecast.grid.center;
    return {
      type: 'FeatureCollection' as const,
      features: rings.map((km) => ({
        type: 'Feature' as const,
        properties: { km },
        geometry: {
          type: 'LineString' as const,
          coordinates: Array.from({ length: 121 }, (_, i) => {
            const p = destination(c, (i * 3) % 360, km);
            return [p.lon, p.lat];
          }),
        },
      })),
    };
  }

  function cellRadiusAtZoom3(): number {
    const half = (forecast.grid.stepKm * 1000 * 0.62);
    const mpp3 = (78271.51696 * Math.cos((forecast.grid.center.lat * Math.PI) / 180)) / 8;
    return half / mpp3;
  }

  function dataFor(h: number) {
    const hr = analysis.hours[h];
    const potentialOf = new Map<number, number>();
    for (const cl of hr.clusters) for (const k of cl.cells) potentialOf.set(k, cl.potential);
    const features: GeoJSON.Feature[] = [];
    forecast.grid.points.forEach((p, k) => {
      const c = forecast.cells[k];
      if (cellActive(c, h)) {
        features.push({
          type: 'Feature',
          properties: { color: scoreColor(Math.max(18, potentialOf.get(k) ?? 30), ramp), op: 0.82 },
          geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
        });
      } else if (cellRain(c, h) >= 0.3) {
        features.push({
          type: 'Feature',
          properties: { color: ramp[1], op: 0.28 },
          geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
        });
      }
    });
    const best = hr.clusters.find((c) => c.id === selectedId) ?? hr.best;
    const line: GeoJSON.Feature[] = best
      ? [
          {
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'LineString',
              coordinates: [
                [forecast.grid.center.lon, forecast.grid.center.lat],
                [best.centroid.lon, best.centroid.lat],
              ],
            },
          },
        ]
      : [];
    return {
      cells: { type: 'FeatureCollection' as const, features },
      look: { type: 'FeatureCollection' as const, features: line },
    };
  }

  function chip(text: string, bg: string, outline: boolean): HTMLDivElement {
    const d = document.createElement('div');
    d.textContent = text;
    d.style.cssText = `min-width:34px;padding:3px 7px;border-radius:999px;text-align:center;font:700 12px var(--font-num);color:#0b0714;background:${bg};border:2px solid ${outline ? 'var(--accent)' : 'rgba(255,255,255,.85)'};box-shadow:0 2px 8px rgba(0,0,0,.4)`;
    return d;
  }

  function update() {
    if (!map || !ready) return;
    const d = dataFor(hour);
    (map.getSource('cells') as GeoJSONSource | undefined)?.setData(d.cells);
    (map.getSource('look') as GeoJSONSource | undefined)?.setData(d.look);
    markers.forEach((m) => m.remove());
    markers = [];
    const hr = analysis.hours[hour];
    for (const cl of hr.clusters) {
      const node = chip(String(Math.round(cl.potential)), scoreColor(cl.potential, ramp), cl.id === selectedId || (selectedId == null && cl === hr.best));
      node.style.cursor = 'pointer';
      node.setAttribute('aria-label', `Storm system, sprite potential ${Math.round(cl.potential)}`);
      node.addEventListener('click', (e) => {
        e.stopPropagation();
        onpick(cl.id);
      });
      markers.push(new Marker({ element: node }).setLngLat([cl.centroid.lon, cl.centroid.lat]).addTo(map));
    }
  }

  onMount(() => {
    setWorkerUrl(new URL(workerUrl, document.baseURI).href);
    const c = forecast.grid.center;
    map = new MLMap({
      container: el,
      style: MAP_STYLE_URL[styleId],
      center: [c.lon, c.lat],
      zoom: 5,
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
    });
    map.touchZoomRotate.disableRotation();
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    map.addControl(new ScaleControl({ unit: units === 'mi' ? 'imperial' : 'metric' }), 'bottom-left');

    const north = destination(c, 0, forecast.grid.radiusKm * 1.08);
    const south = destination(c, 180, forecast.grid.radiusKm * 1.08);
    const east = destination(c, 90, forecast.grid.radiusKm * 1.08);
    const west = destination(c, 270, forecast.grid.radiusKm * 1.08);
    const bounds = new LngLatBounds([west.lon, south.lat], [east.lon, north.lat]);
    map.fitBounds(bounds, { padding: 14, animate: false });

    map.on('load', () => {
      if (!map) return;
      const d = dataFor(hour);
      map.addSource('rings', { type: 'geojson', data: ringsGeoJSON() });
      map.addSource('cells', { type: 'geojson', data: d.cells });
      map.addSource('look', { type: 'geojson', data: d.look });
      map.addLayer({ id: 'rings', type: 'line', source: 'rings', paint: { 'line-color': ink, 'line-opacity': 0.4, 'line-width': 1.2, 'line-dasharray': [2, 3] } });
      const r3 = cellRadiusAtZoom3();
      map.addLayer({
        id: 'cells',
        type: 'circle',
        source: 'cells',
        paint: {
          'circle-color': ['get', 'color'],
          'circle-opacity': ['get', 'op'],
          'circle-blur': 0.45,
          'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 3, r3, 12, r3 * 512],
        },
      });
      map.addLayer({ id: 'look', type: 'line', source: 'look', paint: { 'line-color': ink, 'line-width': 2.5, 'line-dasharray': [1.5, 1.5] } });
      const dot = document.createElement('div');
      dot.style.cssText = 'width:18px;height:18px;border-radius:50%;background:var(--accent);border:3px solid #fff;box-shadow:0 0 0 6px rgba(255,90,60,.25),0 2px 8px rgba(0,0,0,.5)';
      dot.setAttribute('aria-label', 'You are here');
      observer = new Marker({ element: dot }).setLngLat([c.lon, c.lat]).addTo(map);
      map.on('click', () => onpick(null));
      ready = true;
    });
  });

  $effect(() => {
    // re-draw whenever the hour, the selected storm or the forecast changes
    void hour;
    void selectedId;
    void analysis;
    update();
  });

  onDestroy(() => {
    markers.forEach((m) => m.remove());
    observer?.remove();
    map?.remove();
    map = null;
  });
</script>

<div class="wrap">
  <div class="map" bind:this={el}></div>
  <div class="legend">
    <div class="ramp" style={`background:linear-gradient(90deg, ${ramp.join(',')})`}></div>
    <div class="row between small"><span>weak storm</span><span>sprite-friendly</span></div>
    <div class="small muted rings">dashed rings: {rings.map((k) => fmtDist(k, units)).join(' · ')}</div>
  </div>
</div>

<style>
  .wrap {
    position: relative;
    flex: 1;
    min-height: 260px;
  }
  .map {
    position: absolute;
    inset: 0;
  }
  .legend {
    position: absolute;
    left: 10px;
    bottom: 28px;
    width: 172px;
    padding: 7px 9px 6px;
    background: color-mix(in srgb, var(--surface) 88%, transparent);
    border: var(--border) solid var(--line);
    border-radius: var(--radius-sm);
    pointer-events: none;
  }
  .ramp {
    height: 7px;
    border-radius: 4px;
  }
  .small {
    margin-top: 3px;
    font-size: 10.5px;
    color: var(--text);
  }
  .rings {
    color: var(--muted);
  }
</style>
