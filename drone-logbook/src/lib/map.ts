import { addProtocol as mlAddProtocol, LngLatBounds, Map as MLMapClass, Marker, NavigationControl, ScaleControl, setWorkerUrl, type GeoJSONSource, type LngLatBoundsLike, type Map as MLMap, type StyleSpecification } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { decodeLine, fmtDist, haversine, simplifyIdx } from './geo';
import type { Flight, Media, Track } from './models';
import { httpBytes } from './platform';
import type { BaseStyle, Palette, Theme } from './themes';

export const STYLE_URL: Record<BaseStyle, string> = {
  positron: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
  voyager: 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json',
  'dark-matter': 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
};
export const STYLE_LABEL: Record<BaseStyle, string> = { positron: 'Positron (light)', voyager: 'Voyager (colour)', 'dark-matter': 'Dark Matter (dark)' };

// ---------------- offline tile cache ----------------
const CACHE = 'dl-map-v1';
let protocolAdded = false;

async function cachedGet(url: string): Promise<ArrayBuffer> {
  let cache: Cache | null = null;
  try {
    cache = await caches.open(CACHE);
    const hit = await cache.match(url);
    if (hit) return await hit.arrayBuffer();
  } catch {
    cache = null;
  }
  let buf: ArrayBuffer | null = null;
  let type = 'application/octet-stream';
  try {
    const r = await fetch(url);
    if (r.ok) {
      buf = await r.arrayBuffer();
      type = r.headers.get('content-type') || type;
    }
  } catch {
    try {
      const r = await httpBytes(url);
      if (r.status >= 200 && r.status < 300) {
        buf = r.data.buffer.slice(r.data.byteOffset, r.data.byteOffset + r.data.byteLength) as ArrayBuffer;
        type = r.headers['content-type'] || type;
      }
    } catch {
      /* offline */
    }
  }
  if (!buf) {
    if (/\.(pbf|mvt)(\?|$)/.test(url) || url.includes('/vector/')) return new ArrayBuffer(0);
    throw new Error('offline');
  }
  try {
    await cache?.put(url, new Response(buf.slice(0), { headers: { 'content-type': type } }));
  } catch {
    /* quota */
  }
  return buf;
}

function addProtocol() {
  if (protocolAdded) return;
  protocolAdded = true;
  setWorkerUrl(new URL(workerUrl, document.baseURI).href);
  mlAddProtocol('cached', async (params: { url: string; type?: string }) => {
    const url = params.url.replace(/^cached:\/\//, 'https://');
    const data = await cachedGet(url);
    if (params.type === 'json') return { data: JSON.parse(new TextDecoder().decode(data)) };
    if (params.type === 'string') return { data: new TextDecoder().decode(data) };
    return { data };
  });
}

const styleCache = new Map<string, StyleSpecification>();

async function loadStyle(id: BaseStyle): Promise<StyleSpecification> {
  const hit = styleCache.get(id);
  if (hit) return JSON.parse(JSON.stringify(hit));
  const raw = JSON.parse(new TextDecoder().decode(await cachedGet(STYLE_URL[id]))) as StyleSpecification;
  for (const [k, src] of Object.entries(raw.sources)) {
    const s = src as { type: string; url?: string; tiles?: string[] };
    if (s.url?.startsWith('https://')) {
      try {
        const tj = JSON.parse(new TextDecoder().decode(await cachedGet(s.url))) as { tiles: string[]; minzoom?: number; maxzoom?: number; attribution?: string };
        const next: Record<string, unknown> = { ...s, tiles: tj.tiles.map((t) => t.replace(/^https:\/\//, 'cached://')) };
        delete next.url;
        if (tj.maxzoom != null) next.maxzoom = tj.maxzoom;
        if (tj.minzoom != null) next.minzoom = tj.minzoom;
        if (tj.attribution) next.attribution = tj.attribution;
        (raw.sources as Record<string, unknown>)[k] = next;
      } catch {
        /* leave as is */
      }
    } else if (s.tiles) s.tiles = s.tiles.map((t) => t.replace(/^https:\/\//, 'cached://'));
  }
  if (typeof raw.glyphs === 'string') raw.glyphs = raw.glyphs.replace(/^https:\/\//, 'cached://');
  if (typeof raw.sprite === 'string') raw.sprite = raw.sprite.replace(/^https:\/\//, 'cached://');
  styleCache.set(id, raw);
  return JSON.parse(JSON.stringify(raw));
}

function blankStyle(p: Palette): StyleSpecification {
  return {
    version: 8,
    glyphs: 'cached://tiles.basemaps.cartocdn.com/fonts/{fontstack}/{range}.pbf',
    sources: {},
    layers: [{ id: 'background', type: 'background', paint: { 'background-color': p.mapBg } }],
  };
}

// ---------------- map controller ----------------
type Scene =
  | { kind: 'overview'; flights: Flight[]; selected?: string }
  | { kind: 'flight'; flight: Flight; track: Track; media: Media[] }
  | { kind: 'heat'; flights: Flight[]; sites: { id: string; name: string; lat: number; lng: number; count: number }[]; tracks: Track[] }
  | { kind: 'empty' };

export interface MapEvents {
  onFlightClick?: (id: string) => void;
  onTrackPick?: (t: number, lat: number, lng: number) => void;
  onMediaClick?: (id: string) => void;
  onSiteClick?: (id: string) => void;
}

export class MapController {
  map: MLMap | null = null;
  private scene: Scene = { kind: 'empty' };
  private theme!: Theme;
  private night = false;
  private styleId: BaseStyle = 'positron';
  private colorBy: 'height' | 'speed' = 'height';
  private aircraft: Marker | null = null;
  private fontStack: string[] = ['Open Sans Regular'];
  private ready = false;
  private events: MapEvents = {};
  private styleSeq = 0;
  private pendingFit = true;

  init(el: HTMLElement, theme: Theme, night: boolean, styleId: BaseStyle, events: MapEvents) {
    addProtocol();
    this.theme = theme;
    this.night = night;
    this.styleId = styleId;
    this.events = events;
    const p = night ? theme.night : theme.day;
    this.map = new MLMapClass({
      container: el,
      style: blankStyle(p),
      center: [-9.14, 38.72],
      zoom: 5,
      attributionControl: { compact: true },
      canvasContextAttributes: { preserveDrawingBuffer: true },
      maxPitch: 70,
      dragRotate: true,
    });
    const m = this.map;
    m.addControl(new NavigationControl({ visualizePitch: true }), 'top-right');
    m.addControl(new ScaleControl({ unit: 'metric' }), 'bottom-left');
    m.on('load', () => this.loadBase());
    this.bindEvents();
  }

  private bindEvents() {
    const m = this.map!;
    m.on('click', (e) => {
      const feats = m.queryRenderedFeatures(e.point, { layers: ['media-pt', 'site-pt', 'ov-pt', 'ov-line', 'track-hit'].filter((l) => m.getLayer(l)) });
      const f = feats[0];
      if (!f) return;
      const props = f.properties as Record<string, unknown>;
      if (f.layer.id === 'media-pt') this.events.onMediaClick?.(String(props.id));
      else if (f.layer.id === 'site-pt') this.events.onSiteClick?.(String(props.id));
      else if (f.layer.id === 'ov-line' || f.layer.id === 'ov-pt') this.events.onFlightClick?.(String(props.id));
      else if (f.layer.id === 'track-hit' && this.scene.kind === 'flight') {
        const tr = this.scene.track;
        let bi = 0;
        let bd = Infinity;
        for (let i = 0; i < tr.t.length; i++) {
          const d = haversine(tr.lat[i], tr.lng[i], e.lngLat.lat, e.lngLat.lng);
          if (d < bd) {
            bd = d;
            bi = i;
          }
        }
        this.events.onTrackPick?.(tr.t[bi], tr.lat[bi], tr.lng[bi]);
      }
    });
    for (const l of ['media-pt', 'site-pt', 'ov-pt', 'ov-line', 'track-hit']) {
      m.on('mouseenter', l, () => (m.getCanvas().style.cursor = 'pointer'));
      m.on('mouseleave', l, () => (m.getCanvas().style.cursor = ''));
    }
  }

  private async loadBase() {
    const m = this.map;
    if (!m) return;
    const seq = ++this.styleSeq;
    const p = this.pal();
    let style: StyleSpecification;
    try {
      style = await loadStyle(this.styleId);
    } catch {
      style = blankStyle(p);
    }
    if (seq !== this.styleSeq) return;
    const sym = style.layers.find((l) => l.type === 'symbol' && (l.layout as Record<string, unknown> | undefined)?.['text-font']);
    const tf = (sym?.layout as Record<string, unknown> | undefined)?.['text-font'];
    if (Array.isArray(tf) && typeof tf[0] === 'string') this.fontStack = [tf[0] as string];
    m.setStyle(style, { diff: false });
    m.once('styledata', () => {
      if (seq !== this.styleSeq) return;
      this.ready = true;
      this.render();
    });
  }

  setLook(theme: Theme, night: boolean, styleId: BaseStyle) {
    const styleChanged = styleId !== this.styleId;
    this.theme = theme;
    this.night = night;
    this.styleId = styleId;
    if (!this.map) return;
    if (styleChanged) {
      this.ready = false;
      this.loadBase();
    } else this.render();
  }

  setColorBy(c: 'height' | 'speed') {
    this.colorBy = c;
    this.render();
  }

  show(scene: Scene, fit = true) {
    this.scene = scene;
    this.pendingFit = fit;
    this.render();
  }

  private pal(): Palette {
    return this.night ? this.theme.night : this.theme.day;
  }

  private clear() {
    const m = this.map!;
    for (const id of ['dim-label', 'dim-tick', 'dim-line', 'media-sel', 'media-pt', 'home-lbl', 'home-pt', 'track-hit', 'track', 'track-casing', 'track-shadow', 'ov-sel', 'ov-pt', 'ov-line', 'heat', 'heat-lines', 'site-lbl', 'site-pt', 'pick-pt']) {
      if (m.getLayer(id)) m.removeLayer(id);
    }
    for (const id of ['track', 'dims', 'dimpts', 'media', 'home', 'ov', 'ovpts', 'heat', 'heatlines', 'sites', 'pick']) {
      if (m.getSource(id)) m.removeSource(id);
    }
  }

  private render() {
    const m = this.map;
    if (!m || !this.ready) return;
    this.clear();
    const s = this.scene;
    const p = this.pal();
    if (s.kind === 'overview') this.renderOverview(s.flights, s.selected, p);
    else if (s.kind === 'flight') this.renderFlight(s.flight, s.track, s.media, p);
    else if (s.kind === 'heat') this.renderHeat(s, p);
    if (s.kind !== 'flight') this.aircraft?.remove();
    this.pendingFit = false;
  }

  private fit(b: LngLatBoundsLike, maxZoom = 17) {
    const pad = getComputedStyle(document.documentElement);
    const bottom = parseInt(pad.getPropertyValue('--map-pad-bottom')) || 0;
    const left = parseInt(pad.getPropertyValue('--map-pad-left')) || 0;
    try {
      this.map!.fitBounds(b, { padding: { top: 70, bottom: bottom + 40, left: left + 40, right: 60 }, maxZoom, duration: 600 });
    } catch {
      /* bad bounds */
    }
  }

  private renderOverview(flights: Flight[], selected: string | undefined, p: Palette) {
    const m = this.map!;
    const feats = flights
      .filter((f) => f.preview)
      .map((f) => ({ type: 'Feature' as const, properties: { id: f.id, sel: f.id === selected ? 1 : 0 }, geometry: { type: 'LineString' as const, coordinates: decodeLine(f.preview) } }));
    m.addSource('ov', { type: 'geojson', data: { type: 'FeatureCollection', features: feats } });
    m.addLayer({ id: 'ov-line', type: 'line', source: 'ov', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': p.track[1], 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 2, 14, 4], 'line-opacity': 0.75 } });
    // take-off dots keep every flight visible when zoomed far out
    m.addSource('ovpts', { type: 'geojson', data: { type: 'FeatureCollection', features: feats.map((f) => ({ type: 'Feature' as const, properties: f.properties, geometry: { type: 'Point' as const, coordinates: f.geometry.coordinates[0] } })) } });
    m.addLayer({ id: 'ov-pt', type: 'circle', source: 'ovpts', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 6, 12, 4], 'circle-color': p.accent, 'circle-stroke-color': p.surface, 'circle-stroke-width': 2 } });
    m.addLayer({ id: 'ov-sel', type: 'line', source: 'ov', filter: ['==', ['get', 'sel'], 1], layout: { 'line-cap': 'round' }, paint: { 'line-color': p.track[2], 'line-width': 5 } });
    if (this.pendingFit && feats.length) {
      const b = new LngLatBounds();
      for (const f of feats) for (const c of f.geometry.coordinates) b.extend(c as [number, number]);
      this.fit(b, 13);
    }
  }

  private renderFlight(f: Flight, tr: Track, media: Media[], p: Palette) {
    const m = this.map!;
    const n = tr.t.length;
    if (!n) return;
    const vals = this.colorBy === 'height' ? tr.h : tr.spd;
    const max = Math.max(1, ...vals);
    const feats: GeoJSON.Feature[] = [];
    // segments of ~4 samples, coloured by the value at their start
    const stepN = n > 4000 ? 4 : n > 1500 ? 2 : 1;
    for (let i = 0; i < n - 1; i += stepN) {
      const j = Math.min(n - 1, i + stepN);
      feats.push({ type: 'Feature', properties: { v: Math.max(0, vals[i]) / max }, geometry: { type: 'LineString', coordinates: [[tr.lng[i], tr.lat[i]], [tr.lng[j], tr.lat[j]]] } });
    }
    m.addSource('track', { type: 'geojson', data: { type: 'FeatureCollection', features: feats } });
    m.addLayer({ id: 'track-casing', type: 'line', source: 'track', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': p.trackCasing, 'line-width': this.theme.dimensioned ? 3 : 7, 'line-opacity': 0.85 } });
    m.addLayer({
      id: 'track',
      type: 'line',
      source: 'track',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ['interpolate', ['linear'], ['get', 'v'], 0, p.track[0], 0.5, p.track[1], 1, p.track[2]], 'line-width': this.theme.dimensioned ? 1.6 : 4 },
    });
    m.addLayer({ id: 'track-hit', type: 'line', source: 'track', paint: { 'line-color': '#000', 'line-opacity': 0, 'line-width': 22 } });

    if (this.theme.dimensioned) this.renderDimensions(tr, p);

    m.addSource('home', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [tr.home.lng || tr.lng[0], tr.home.lat || tr.lat[0]] } } });
    m.addLayer({ id: 'home-pt', type: 'circle', source: 'home', paint: { 'circle-radius': 11, 'circle-color': p.surface, 'circle-stroke-color': p.accent, 'circle-stroke-width': 2.5 } });
    m.addLayer({ id: 'home-lbl', type: 'symbol', source: 'home', layout: { 'text-field': 'H', 'text-font': this.fontStack, 'text-size': 13, 'text-allow-overlap': true }, paint: { 'text-color': p.accentText } });

    const mfeats = media.filter((x) => x.lat != null).map((x) => ({ type: 'Feature' as const, properties: { id: x.id, video: x.type === 'video' ? 1 : 0 }, geometry: { type: 'Point' as const, coordinates: [x.lng!, x.lat!] } }));
    m.addSource('media', { type: 'geojson', data: { type: 'FeatureCollection', features: mfeats } });
    m.addLayer({ id: 'media-pt', type: 'circle', source: 'media', paint: { 'circle-radius': 7, 'circle-color': ['case', ['==', ['get', 'video'], 1], p.accent2, p.accent], 'circle-stroke-color': p.surface, 'circle-stroke-width': 2 } });
    m.addLayer({ id: 'media-sel', type: 'circle', source: 'media', filter: ['==', ['get', 'id'], ''], paint: { 'circle-radius': 13, 'circle-color': 'transparent', 'circle-stroke-color': p.marker, 'circle-stroke-width': 3 } });

    m.addSource('pick', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    m.addLayer({ id: 'pick-pt', type: 'circle', source: 'pick', paint: { 'circle-radius': 9, 'circle-color': 'transparent', 'circle-stroke-color': p.text, 'circle-stroke-width': 2, 'circle-stroke-opacity': 0.8 } });

    if (!this.aircraft) {
      const el = document.createElement('div');
      el.className = 'aircraft-marker';
      el.innerHTML = `<svg viewBox="0 0 40 40" width="34" height="34"><g fill="none" stroke-width="3"><circle cx="9" cy="9" r="6"/><circle cx="31" cy="9" r="6"/><circle cx="9" cy="31" r="6"/><circle cx="31" cy="31" r="6"/><path d="M13 13 27 27M27 13 13 27"/></g><rect x="15" y="13" width="10" height="14" rx="3"/><path d="M20 4 24 11H16Z"/></svg>`;
      this.aircraft = new Marker({ element: el, rotationAlignment: 'map' });
    }
    this.aircraft.getElement().style.setProperty('--ac', p.marker);
    this.aircraft.getElement().style.setProperty('--ac-bg', p.surface);
    this.aircraft.setLngLat([tr.lng[0], tr.lat[0]]).addTo(m);

    if (this.pendingFit) {
      const b = new LngLatBounds();
      for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 400))) b.extend([tr.lng[i], tr.lat[i]]);
      b.extend([tr.lng[n - 1], tr.lat[n - 1]]);
      this.fit(b, 18);
    }
    void f;
  }

  /** Blueprint: the path as dimensioned legs — offset dimension line, end ticks and a length label. */
  private renderDimensions(tr: Track, p: Palette) {
    const m = this.map!;
    const idx = simplifyIdx(tr.lng, tr.lat, 25);
    const legs: GeoJSON.Feature[] = [];
    const pts: GeoJSON.Feature[] = [];
    for (let k = 0; k < idx.length - 1; k++) {
      const a = idx[k];
      const b = idx[k + 1];
      const d = haversine(tr.lat[a], tr.lng[a], tr.lat[b], tr.lng[b]);
      if (d < 30) continue;
      legs.push({ type: 'Feature', properties: { label: fmtDist(d, 2) }, geometry: { type: 'LineString', coordinates: [[tr.lng[a], tr.lat[a]], [tr.lng[b], tr.lat[b]]] } });
    }
    for (const i of idx) pts.push({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [tr.lng[i], tr.lat[i]] } });
    m.addSource('dims', { type: 'geojson', data: { type: 'FeatureCollection', features: legs } });
    m.addSource('dimpts', { type: 'geojson', data: { type: 'FeatureCollection', features: pts } });
    m.addLayer({ id: 'dim-line', type: 'line', source: 'dims', paint: { 'line-color': p.track[0], 'line-width': 0.8, 'line-offset': 14, 'line-dasharray': [6, 3], 'line-opacity': 0.8 } });
    m.addLayer({ id: 'dim-tick', type: 'circle', source: 'dimpts', paint: { 'circle-radius': 3.2, 'circle-color': p.mapBg, 'circle-stroke-color': p.track[0], 'circle-stroke-width': 1.2 } });
    m.addLayer({
      id: 'dim-label',
      type: 'symbol',
      source: 'dims',
      layout: { 'symbol-placement': 'line-center', 'text-field': ['get', 'label'], 'text-font': this.fontStack, 'text-size': 11, 'text-offset': [0, -1.5], 'text-letter-spacing': 0.08, 'text-keep-upright': true },
      paint: { 'text-color': p.track[0], 'text-halo-color': p.mapBg, 'text-halo-width': 2 },
    });
  }

  private renderHeat(s: Extract<Scene, { kind: 'heat' }>, p: Palette) {
    const m = this.map!;
    const pts: GeoJSON.Feature[] = [];
    const lines: GeoJSON.Feature[] = [];
    for (const tr of s.tracks) {
      const step = Math.max(1, Math.floor(tr.t.length / 300));
      for (let i = 0; i < tr.t.length; i += step) pts.push({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [tr.lng[i], tr.lat[i]] } });
    }
    for (const f of s.flights) {
      if (f.preview) lines.push({ type: 'Feature', properties: { id: f.id }, geometry: { type: 'LineString', coordinates: decodeLine(f.preview) } });
      if (!s.tracks.length && f.preview) for (const c of decodeLine(f.preview)) pts.push({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: c } });
    }
    m.addSource('heat', { type: 'geojson', data: { type: 'FeatureCollection', features: pts } });
    m.addSource('heatlines', { type: 'geojson', data: { type: 'FeatureCollection', features: lines } });
    m.addLayer({ id: 'heat-lines', type: 'line', source: 'heatlines', minzoom: 11, paint: { 'line-color': p.track[1], 'line-width': 1.5, 'line-opacity': 0.6 } });
    m.addLayer({
      id: 'heat',
      type: 'heatmap',
      source: 'heat',
      maxzoom: 16,
      paint: {
        'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 3, 12, 10, 18, 15, 30],
        'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 3, 0.6, 14, 1.4],
        'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 12, 0.85, 16, 0.25],
        'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(0,0,0,0)', 0.15, hexA(p.track[0], 0.45), 0.45, p.track[1], 0.8, p.track[2], 1, p.marker],
      },
    });
    const sites = s.sites.map((x) => ({ type: 'Feature' as const, properties: { id: x.id, name: x.name, count: x.count }, geometry: { type: 'Point' as const, coordinates: [x.lng, x.lat] } }));
    m.addSource('sites', { type: 'geojson', data: { type: 'FeatureCollection', features: sites } });
    m.addLayer({ id: 'site-pt', type: 'circle', source: 'sites', paint: { 'circle-radius': ['interpolate', ['linear'], ['get', 'count'], 1, 7, 20, 14, 100, 20], 'circle-color': p.surface, 'circle-stroke-color': p.accent, 'circle-stroke-width': 2.5, 'circle-opacity': 0.92 } });
    m.addLayer({
      id: 'site-lbl',
      type: 'symbol',
      source: 'sites',
      layout: { 'text-field': ['concat', ['get', 'name'], ' · ', ['to-string', ['get', 'count']]], 'text-font': this.fontStack, 'text-size': 12, 'text-offset': [0, 1.6], 'text-anchor': 'top', 'text-optional': true },
      paint: { 'text-color': p.text, 'text-halo-color': p.surface, 'text-halo-width': 1.6 },
    });
    if (this.pendingFit && sites.length) {
      const b = new LngLatBounds();
      for (const x of sites) b.extend(x.geometry.coordinates as [number, number]);
      this.fit(b, 12);
    }
  }

  /** Move the replay aircraft to a time (seconds). */
  setReplay(t: number) {
    if (this.scene.kind !== 'flight' || !this.aircraft) return;
    const tr = this.scene.track;
    const i = indexAt(tr, t);
    if (i < 0) return;
    this.aircraft.setLngLat([tr.lng[i], tr.lat[i]]);
    this.aircraft.setRotation(tr.yaw[i] || 0);
  }

  follow(t: number) {
    if (this.scene.kind !== 'flight' || !this.map) return;
    const tr = this.scene.track;
    const i = indexAt(tr, t);
    if (i < 0) return;
    const b = this.map.getBounds();
    if (!b.contains([tr.lng[i], tr.lat[i]])) this.map.easeTo({ center: [tr.lng[i], tr.lat[i]], duration: 400 });
  }

  highlightMedia(id: string | null) {
    const m = this.map;
    if (!m?.getLayer('media-sel')) return;
    m.setFilter('media-sel', ['==', ['get', 'id'], id || '']);
  }

  setPick(lat: number | null, lng?: number) {
    const src = this.map?.getSource('pick') as GeoJSONSource | undefined;
    if (!src) return;
    src.setData({ type: 'FeatureCollection', features: lat == null ? [] : [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [lng!, lat] } }] });
  }

  flyTo(lat: number, lng: number, zoom = 16) {
    this.map?.flyTo({ center: [lng, lat], zoom, duration: 700 });
  }

  resize() {
    this.map?.resize();
  }

  /** PNG of the current map view (for the PDF summary). */
  snapshot(): Promise<string | null> {
    const m = this.map;
    if (!m) return Promise.resolve(null);
    return new Promise((res) => {
      const done = () => {
        try {
          res(m.getCanvas().toDataURL('image/png'));
        } catch {
          res(null);
        }
      };
      m.once('render', done);
      m.triggerRepaint();
      setTimeout(done, 1500);
    });
  }

  destroy() {
    this.map?.remove();
    this.map = null;
  }
}

export function indexAt(tr: Track, t: number): number {
  const n = tr.t.length;
  if (!n) return -1;
  let lo = 0;
  let hi = n - 1;
  if (t <= tr.t[0]) return 0;
  if (t >= tr.t[hi]) return hi;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (tr.t[mid] <= t) lo = mid;
    else hi = mid;
  }
  return t - tr.t[lo] < tr.t[hi] - t ? lo : hi;
}

function hexA(hex: string, a: number) {
  const h = hex.replace('#', '');
  if (h.length !== 6) return hex;
  return `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},${a})`;
}

export const mapCtl = new MapController();
