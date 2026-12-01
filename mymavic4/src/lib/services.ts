/** Network services: place search, OpenStreetMap, terrain heights, forecast. */
import {
  parseCoords, maptilerGeocodeUrl, parseMaptilerGeocode, nominatimUrl, parseNominatim, esriGeocodeUrl, parseEsriGeocode, type Place,
  OVERPASS_URL, overpassQuery, parseOverpass, LocalFrame, type OsmFeature, type LatLon,
  tileFor, maptilerTerrainUrl, elevationFromPixels, openMeteoElevationUrl, parseOpenMeteoElevation,
  forecastUrl, parseHours, summarise, type DaySummary, type OpenMeteo, type HourRow,
} from './engine';
import { http, httpBytes } from './platform';
import { settings } from './state.svelte';

/**
 * Place search: coordinates and map links first (no internet needed), then MapTiler (with a key),
 * Esri and OpenStreetMap in turn. If every service fails, the error says which and why.
 */
export async function searchPlaces(q: string, near?: LatLon): Promise<Place[]> {
  const c = parseCoords(q);
  if (c) return [{ name: `${c.lat.toFixed(6)}, ${c.lon.toFixed(6)}`, ...c, kind: 'coordinates' }];
  const problems: string[] = [];
  let anyAnswer = false;
  const tryOne = async (name: string, run: () => Promise<Place[]>) => {
    try { const r = await run(); anyAnswer = true; return r; } catch (e) { problems.push(`${name}: ${(e as Error).message || e}`); return []; }
  };
  if (settings.maptilerKey) {
    const r = await tryOne('MapTiler', async () => {
      const res = await http(maptilerGeocodeUrl(q, settings.maptilerKey, near));
      if (res.status === 403 || res.status === 401) throw new Error(`key refused (HTTP ${res.status}) — if the key is limited to a website, make one without that limit for this app`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return parseMaptilerGeocode(res.json());
    });
    if (r.length) return r;
  }
  const esri = await tryOne('Esri', async () => {
    const res = await http(esriGeocodeUrl(q, near));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return parseEsriGeocode(res.json());
  });
  if (esri.length) return esri;
  const osm = await tryOne('OpenStreetMap', async () => {
    const res = await http(nominatimUrl(q), { headers: { 'User-Agent': 'MyMavic4/1.0 (personal drone mission planner)', 'Accept-Language': 'pt-PT,en' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return parseNominatim(res.json());
  });
  if (osm.length) return osm;
  if (!anyAnswer) throw new Error(`Place search could not reach any service. ${problems.join(' · ')}`);
  return [];
}

const OVERPASS_MIRRORS = [OVERPASS_URL, 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];

/** Buildings, towers, trees and lines around a point. Tries three Overpass servers in turn. */
export async function fetchOsm(at: LatLon, frame: LocalFrame, radius = 250): Promise<OsmFeature[]> {
  const body = 'data=' + encodeURIComponent(overpassQuery(at, radius));
  let last = '';
  for (const url of OVERPASS_MIRRORS) {
    try {
      const r = await http(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'MyMavic4' }, body, timeoutMs: 45000 });
      if (r.ok) return parseOverpass(r.json(), frame);
      last = `${new URL(url).host} answered ${r.status}`;
    } catch (e) {
      last = `${new URL(url).host}: ${(e as Error).message || 'no answer'}`;
    }
  }
  throw new Error(`Could not load the map data (${last}). Check the internet connection and try again.`);
}

// ---------- Terrain ----------
const tileCache = new Map<string, Promise<Uint8ClampedArray>>();

async function terrainTile(z: number, x: number, y: number): Promise<Uint8ClampedArray> {
  const key = `${z}/${x}/${y}`;
  if (!tileCache.has(key)) {
    tileCache.set(key, (async () => {
      const bytes = await httpBytes(maptilerTerrainUrl(z, x, y, settings.maptilerKey));
      const bmp = await createImageBitmap(new Blob([bytes as BlobPart], { type: 'image/webp' }));
      const c = new OffscreenCanvas(bmp.width, bmp.height);
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(bmp, 0, 0);
      return g.getImageData(0, 0, bmp.width, bmp.height).data;
    })());
  }
  return tileCache.get(key)!;
}

/** Ground heights (m ASL). MapTiler terrain when a key is set (fine detail), else Open-Meteo (90 m). */
export async function elevations(points: LatLon[]): Promise<{ values: number[]; source: string }> {
  if (!points.length) return { values: [], source: '' };
  if (settings.maptilerKey) {
    try {
      const values = await Promise.all(points.map(async (p) => {
        const t = tileFor(p, 14, 512);
        return elevationFromPixels(await terrainTile(t.z, t.x, t.y), 512, t.px, t.py);
      }));
      return { values: values.map((v) => Math.round(v * 10) / 10), source: 'MapTiler terrain' };
    } catch { /* fall back */ }
  }
  const out: number[] = [];
  for (let i = 0; i < points.length; i += 90) {
    const r = await http(openMeteoElevationUrl(points.slice(i, i + 90)));
    out.push(...parseOpenMeteoElevation(r.json()));
  }
  return { values: out, source: 'Open-Meteo (90 m)' };
}

export async function forecast(at: LatLon): Promise<{ days: DaySummary[]; hours: HourRow[] }> {
  const r = await http(forecastUrl(at.lat, at.lon));
  if (!r.ok) throw new Error(`Forecast server answered ${r.status}`);
  const hours = parseHours(r.json<OpenMeteo>());
  return { days: summarise(hours), hours };
}
