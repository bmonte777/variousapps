/** "Test connections": checks each online service the app uses, from this PC, and says what failed. */
import { http, httpBytes, isTauri } from './platform';
import { settings } from './state.svelte';
import { BASEMAPS, LABEL_TILES, dgtMapUrl } from './basemaps';
import { esriGeocodeUrl, maptilerGeocodeUrl, nominatimUrl, forecastUrl, OVERPASS_MIRRORS, overpassQuery } from './engine';
import { elevations, overpassOnce } from './services';
import { dgtLoginTest } from './lidar';

export interface Check { name: string; ok: boolean | null; detail: string }

const LISBON = { lat: 38.6916, lon: -9.2160 };

function tileXY(z: number, lat: number, lon: number) {
  const n = 2 ** z;
  const x = Math.floor(((lon + 180) / 360) * n);
  const r = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n);
  return { x, y };
}
function bbox3857(z: number, x: number, y: number) {
  const size = (2 * Math.PI * 6378137) / 2 ** z, o = Math.PI * 6378137;
  return `${x * size - o},${o - (y + 1) * size},${(x + 1) * size - o},${o - y * size}`;
}
const isImage = (b: Uint8Array) => (b[0] === 0x89 && b[1] === 0x50) || (b[0] === 0xff && b[1] === 0xd8) || (b[0] === 0x52 && b[1] === 0x49);

async function timed<T>(fn: () => Promise<T>): Promise<{ v?: T; e?: string; ms: number }> {
  const t = performance.now();
  try { return { v: await fn(), ms: Math.round(performance.now() - t) }; } catch (e) { return { e: (e as Error).message || String(e), ms: Math.round(performance.now() - t) }; }
}

export async function runChecks(onUpdate: (list: Check[]) => void): Promise<Check[]> {
  const list: Check[] = [];
  const push = (c: Check) => { list.push(c); onUpdate([...list]); };
  const t17 = tileXY(17, LISBON.lat, LISBON.lon);

  // Imagery, fetched the way the map does (inside the window) and through the app.
  const esriUrl = BASEMAPS.esri.tiles('')[0].replace('{z}', '17').replace('{x}', String(t17.x)).replace('{y}', String(t17.y));
  let r: { v?: Uint8Array; e?: string; ms: number } = await timed(async () => { const res = await window.fetch(esriUrl); if (!res.ok) throw new Error(`HTTP ${res.status}`); return new Uint8Array(await res.arrayBuffer()) as Uint8Array; });
  push({ name: 'Esri satellite (map)', ok: !!r.v && isImage(r.v), detail: r.e ?? `image received · ${r.ms} ms` });
  r = await timed(async () => { const res = await window.fetch(LABEL_TILES[1].replace('{z}', '12').replace('{x}', String(tileXY(12, LISBON.lat, LISBON.lon).x)).replace('{y}', String(tileXY(12, LISBON.lat, LISBON.lon).y))); if (!res.ok) throw new Error(`HTTP ${res.status}`); return new Uint8Array(await res.arrayBuffer()); });
  push({ name: 'Place names layer', ok: !!r.v && isImage(r.v), detail: r.e ?? `OK · ${r.ms} ms` });
  r = await timed(() => httpBytes(dgtMapUrl(bbox3857(17, t17.x, t17.y))));
  push({ name: 'DGT OrtoSat 2023', ok: !!r.v && isImage(r.v), detail: r.e ?? (r.v && isImage(r.v) ? `image received · ${r.ms} ms` : `answered, but not with an image: ${new TextDecoder().decode(r.v!.slice(0, 160))}`) });
  if (settings.maptilerKey) {
    const m = await timed(async () => { const res = await http(maptilerGeocodeUrl('Lisboa', settings.maptilerKey)); return res; });
    const st = m.v?.status;
    push({ name: 'MapTiler key', ok: st === 200, detail: m.e ?? (st === 200 ? `OK · ${m.ms} ms` : st === 403 || st === 401 ? `refused (HTTP ${st}). The key is probably limited to a website (e.g. Mytravels). In MapTiler, make a key with no website limit for this app.` : `HTTP ${st}`) });
  } else push({ name: 'MapTiler key', ok: null, detail: 'not set (optional — terrain falls back to Open-Meteo)' });

  // Search.
  const es = await timed(async () => { const res = await http(esriGeocodeUrl('Castelo de Alter do Chão')); if (!res.ok) throw new Error(`HTTP ${res.status}`); return (res.json() as { candidates?: unknown[] }).candidates?.length ?? 0; });
  push({ name: 'Place search — Esri', ok: (es.v ?? 0) > 0, detail: es.e ?? `${es.v} result(s) · ${es.ms} ms` });
  const no = await timed(async () => { const res = await http(nominatimUrl('Ponte 25 de Abril'), { headers: { 'User-Agent': 'MyMavic4/1.0 (personal drone mission planner)' } }); if (!res.ok) throw new Error(`HTTP ${res.status}`); return (res.json() as unknown[]).length; });
  push({ name: 'Place search — OpenStreetMap', ok: (no.v ?? 0) > 0, detail: no.e ?? `${no.v} result(s) · ${no.ms} ms` });

  // Data.
  // Each building server with a real query (central Lisbon, 150 m) — they are tried together when planning.
  const q = overpassQuery({ lat: 38.7107, lon: -9.1366 }, 150);
  const ovs = await Promise.all(OVERPASS_MIRRORS.map((u) => timed(() => overpassOnce(u, q, undefined, 60000))));
  ovs.forEach((o, i) => push({ name: `Buildings — ${new URL(OVERPASS_MIRRORS[i]).host}`, ok: !o.e, detail: o.e ?? `${o.v!.elements.length} map features · ${(o.ms / 1000).toFixed(1)} s` }));
  if (ovs.every((o) => o.e)) push({ name: 'Buildings (summary)', ok: false, detail: 'All OpenStreetMap building servers failed right now. Planning still works with a drawn outline and LiDAR.' });
  const el = await timed(() => elevations([LISBON]));
  push({ name: 'Terrain heights', ok: !!el.v && Number.isFinite(el.v.values[0]), detail: el.e ?? `${el.v!.values[0]?.toFixed(1)} m from ${el.v!.source} · ${el.ms} ms` });
  const fc = await timed(async () => { const res = await http(forecastUrl(LISBON.lat, LISBON.lon)); if (!res.ok) throw new Error(`HTTP ${res.status}`); return res.status; });
  push({ name: 'Weather forecast (Open-Meteo)', ok: !!fc.v, detail: fc.e ?? `OK · ${fc.ms} ms` });

  // Accounts.
  if (!isTauri) push({ name: 'DGT LiDAR account', ok: null, detail: 'only in the Windows app' });
  else if (!settings.dgtUser || !settings.dgtPassword) push({ name: 'DGT LiDAR account', ok: null, detail: 'not set' });
  else {
    const d = await timed(() => dgtLoginTest());
    push({ name: 'DGT LiDAR account', ok: !d.e, detail: d.e ?? `signed in · ${d.ms} ms` });
  }
  push({ name: 'Google key (3D view)', ok: settings.googleKey ? null : null, detail: settings.googleKey ? 'set — checked when the 3D view opens' : 'not set' });
  return list;
}
