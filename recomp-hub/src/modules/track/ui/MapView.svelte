<script lang="ts">
  // The map (MapLibre): CARTO's street map — Voyager by day, Dark Matter at night — or Esri's
  // satellite photos, with the route drawn in Recomp's colour, start and finish dots, and the
  // "you are here" dot with its accuracy ring. Free tiles, no key; the route itself never leaves
  // the phone. Loaded only when a Track screen opens.
  import { onMount } from 'svelte';
  import type { Map as MlMap, GeoJSONSource, StyleSpecification } from 'maplibre-gl';
  import type { FeatureCollection } from 'geojson';
  import { ui as hub } from '../../../lib/ui.svelte';
  import { L } from '../../../lib/tr.svelte';
  import Icon from '../../../ui/Icon.svelte';
  import { prefs } from '../lib/ui.svelte';

  let {
    lines = [],
    here = null,
    follow = $bindable(false),
    fit = 0,
    ends = true,
    height = '52vh',
    controls = true,
  }: {
    lines?: [number, number][][];
    here?: { lat: number; lon: number; acc: number } | null;
    follow?: boolean;
    fit?: number;
    ends?: boolean;
    height?: string;
    controls?: boolean;
  } = $props();

  let el: HTMLDivElement;
  let map: MlMap | null = null;
  let ready = $state(false);
  let failed = $state(false);
  let lib: typeof import('maplibre-gl') | null = null;

  const LISBON: [number, number] = [-9.1393, 38.7223];
  const CARTO = {
    day: 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json',
    night: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
  };
  const SATELLITE: StyleSpecification = {
    version: 8,
    sources: {
      sat: {
        type: 'raster',
        tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
        tileSize: 256,
        maxzoom: 19,
        attribution: 'Imagery © Esri, Maxar, Earthstar Geographics',
      },
    },
    layers: [{ id: 'sat', type: 'raster', source: 'sat' }],
  };
  const styleFor = (s: 'map' | 'satellite', night: boolean) => (s === 'satellite' ? SATELLITE : night ? CARTO.night : CARTO.day);
  let shownStyle = '';
  // Offline (out walking with no data): a plain background, so the route still draws; the real map
  // comes back when the phone is online again.
  let offline = $state(false);
  const blank = (): StyleSpecification => ({ version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': cssVar('--surface2', '#dfe3e8') } }] });
  let styleTimer: ReturnType<typeof setTimeout> | null = null;
  function goOffline() {
    if (!map || offline) return;
    offline = true;
    ready = false;
    shownStyle = 'blank';
    map.setStyle(blank(), { diff: false });
  }
  function watchStyle() {
    if (styleTimer) clearTimeout(styleTimer);
    styleTimer = setTimeout(() => !ready && goOffline(), 9000);
  }
  function backOnline() {
    if (!map || !offline) return;
    offline = false;
    const s = styleFor(prefs.style, hub.night);
    shownStyle = typeof s === 'string' ? s : 'satellite';
    ready = false;
    watchStyle();
    map.setStyle(s, { diff: false });
  }

  function cssVar(name: string, fallback: string): string {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  }

  function routeData(): FeatureCollection {
    return { type: 'FeatureCollection', features: lines.filter((l) => l.length > 1).map((l) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: l } })) };
  }
  function endsData(): FeatureCollection {
    const all = lines.filter((l) => l.length);
    if (!ends || !all.length) return { type: 'FeatureCollection', features: [] };
    const first = all[0][0];
    const lastLine = all[all.length - 1];
    const last = lastLine[lastLine.length - 1];
    return {
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', properties: { kind: 'start' }, geometry: { type: 'Point', coordinates: first } },
        ...(here ? [] : [{ type: 'Feature' as const, properties: { kind: 'end' }, geometry: { type: 'Point' as const, coordinates: last } }]),
      ],
    };
  }
  function hereData(): FeatureCollection {
    if (!here) return { type: 'FeatureCollection', features: [] };
    return { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { acc: here.acc }, geometry: { type: 'Point', coordinates: [here.lon, here.lat] } }] };
  }

  function addLayers() {
    if (!map) return;
    const route = cssVar('--m-recomp', '#12846E');
    const accent = cssVar('--accent', route);
    const casing = hub.night || prefs.style === 'satellite' ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.95)';
    for (const [id, data] of [['route', routeData()], ['ends', endsData()], ['here', hereData()]] as const) {
      if (!map.getSource(id)) map.addSource(id, { type: 'geojson', data });
    }
    if (!map.getLayer('route-case')) map.addLayer({ id: 'route-case', type: 'line', source: 'route', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': casing, 'line-width': 8 } });
    if (!map.getLayer('route-line')) map.addLayer({ id: 'route-line', type: 'line', source: 'route', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': route, 'line-width': 4.5 } });
    if (!map.getLayer('ends')) map.addLayer({ id: 'ends', type: 'circle', source: 'ends', paint: { 'circle-radius': 7, 'circle-color': ['match', ['get', 'kind'], 'start', '#2EAD5B', '#D93A3A'], 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 2.5 } });
    if (!map.getLayer('here-acc'))
      map.addLayer({
        id: 'here-acc',
        type: 'circle',
        source: 'here',
        paint: {
          // the accuracy ring, in metres at this latitude and zoom
          'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 0, 0, 22, ['*', ['get', 'acc'], 4194304 / 156543.03]],
          'circle-color': accent,
          'circle-opacity': 0.14,
          'circle-stroke-color': accent,
          'circle-stroke-opacity': 0.35,
          'circle-stroke-width': 1,
        },
      });
    if (!map.getLayer('here')) map.addLayer({ id: 'here', type: 'circle', source: 'here', paint: { 'circle-radius': 8, 'circle-color': accent, 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 3 } });
  }

  function update() {
    if (!map || !ready) return;
    (map.getSource('route') as GeoJSONSource | undefined)?.setData(routeData());
    (map.getSource('ends') as GeoJSONSource | undefined)?.setData(endsData());
    (map.getSource('here') as GeoJSONSource | undefined)?.setData(hereData());
  }

  function fitRoute(animate = true) {
    if (!map || !lib) return;
    const all = lines.flat();
    if (!all.length) {
      if (here) map.jumpTo({ center: [here.lon, here.lat], zoom: 16 });
      return;
    }
    if (all.length === 1) {
      map.jumpTo({ center: all[0], zoom: 16 });
      return;
    }
    const b = new lib.LngLatBounds(all[0], all[0]);
    for (const c of all) b.extend(c);
    map.fitBounds(b, { padding: 44, maxZoom: 17, duration: animate ? 600 : 0 });
  }

  function recenter() {
    if (here && map) {
      follow = true;
      map.easeTo({ center: [here.lon, here.lat], zoom: Math.max(map.getZoom(), 16), duration: 500 });
    } else fitRoute();
  }

  onMount(() => {
    let dead = false;
    (async () => {
      try {
        lib = await import('maplibre-gl');
        await import('maplibre-gl/dist/maplibre-gl.css');
        if (dead) return;
        const start = here ? ([here.lon, here.lat] as [number, number]) : lines.flat()[0] ?? LISBON;
        const style = styleFor(prefs.style, hub.night);
        shownStyle = typeof style === 'string' ? style : 'satellite';
        map = new lib.Map({ container: el, style, center: start, zoom: here || lines.length ? 15 : 11, attributionControl: { compact: true }, pitchWithRotate: false, dragRotate: false });
        map.touchZoomRotate.disableRotation();
        watchStyle();
        map.on('style.load', () => {
          if (styleTimer) clearTimeout(styleTimer);
          addLayers();
          ready = true;
          update();
        });
        map.on('dragstart', () => (follow = false));
        map.once('load', () => fitRoute(false));
        // the street map's style could not be fetched (no signal): carry on with the plain one
        map.on('error', () => {
          if (!ready && !offline) goOffline();
        });
        window.addEventListener('online', backOnline);
      } catch {
        failed = true;
      }
    })();
    return () => {
      dead = true;
      if (styleTimer) clearTimeout(styleTimer);
      window.removeEventListener('online', backOnline);
      map?.remove();
      map = null;
    };
  });

  // Day/Night and Map/Satellite
  $effect(() => {
    const s = styleFor(prefs.style, hub.night);
    const key = typeof s === 'string' ? s : 'satellite';
    if (!map || key === shownStyle) return;
    shownStyle = key;
    offline = false;
    ready = false;
    watchStyle();
    map.setStyle(s, { diff: false });
  });

  // new points
  $effect(() => {
    void lines;
    void here;
    update();
    if (follow && here && map) map.easeTo({ center: [here.lon, here.lat], zoom: map.getZoom() < 14 ? 16 : map.getZoom(), duration: 400 });
  });

  // fit when asked (a new activity opened, the recording finished)
  let lastFit = 0;
  // fit once the first style (real or plain) is ready
  $effect(() => {
    if (ready && fit && lastFit === 0) {
      lastFit = fit;
      fitRoute(false);
    }
  });
  $effect(() => {
    if (fit !== lastFit && map && ready) {
      lastFit = fit;
      fitRoute();
    }
  });
</script>

<div class="mapwrap" style={`height:${height}`}>
  <div class="map" bind:this={el}></div>
  {#if failed}<div class="fail muted small">{L('The map could not load. The route is still being recorded.')}</div>{/if}
  {#if offline}<div class="offl tiny">{L('No signal: map hidden, route still recorded')}</div>{/if}
  {#if controls}
    <div class="ctl">
      <button class="mbtn" onclick={() => prefs.setStyle(prefs.style === 'map' ? 'satellite' : 'map')} aria-label={prefs.style === 'map' ? L('Satellite view') : L('Map view')} title={prefs.style === 'map' ? L('Satellite view') : L('Map view')}><Icon name="layers" size={20} /></button>
      <button class="mbtn" class:on={follow} onclick={recenter} aria-label={L('Centre on me')} title={L('Centre on me')}><Icon name="locate" size={20} /></button>
    </div>
  {/if}
</div>

<style>
  .mapwrap {
    position: relative;
    border-radius: var(--radius-lg);
    overflow: hidden;
    border: var(--border) solid var(--line);
    background: var(--surface2);
    min-height: 220px;
  }
  .map {
    position: absolute;
    inset: 0;
  }
  .fail {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 20px;
    text-align: center;
  }
  .offl {
    position: absolute;
    left: 10px;
    top: 10px;
    padding: 4px 10px;
    border-radius: 999px;
    background: var(--surface-solid);
    color: var(--muted);
    border: var(--border) solid var(--line);
    max-width: calc(100% - 80px);
  }
  .ctl {
    position: absolute;
    top: 10px;
    right: 10px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .mbtn {
    width: 44px;
    height: 44px;
    border-radius: 12px;
    border: var(--border) solid var(--line-strong);
    background: var(--surface-solid);
    color: var(--text);
    display: grid;
    place-items: center;
    box-shadow: var(--shadow);
    cursor: pointer;
  }
  .mbtn.on {
    background: var(--accent);
    color: var(--on-accent);
    border-color: var(--accent);
  }
  .mapwrap :global(.maplibregl-ctrl-attrib) {
    font-size: 10px;
  }
</style>
