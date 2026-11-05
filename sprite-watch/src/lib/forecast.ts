import { destination, distanceKm, type LatLon } from './geo.ts';
import type { CellSeries, Forecast, GridPoint, GridSpec } from './types.ts';

const KM_PER_DEG = 111.195;
const HOURLY = [
  'cape',
  'lifted_index',
  'precipitation',
  'showers',
  'cloud_cover',
  'cloud_cover_low',
  'cloud_cover_mid',
  'cloud_cover_high',
].join(',');

export const MODELS: { id: string; label: string }[] = [
  { id: 'best_match', label: 'Best match (automatic)' },
  { id: 'ecmwf_ifs025', label: 'ECMWF IFS' },
  { id: 'icon_seamless', label: 'DWD ICON' },
  { id: 'gfs_seamless', label: 'NOAA GFS' },
];

/** A square lattice around the observer, trimmed to a circle. Cell (0,0) is the observer's own spot. */
export function buildGrid(center: LatLon, radiusKm: number, n = 7): GridSpec {
  const stepKm = radiusKm / n;
  const dLat = stepKm / KM_PER_DEG;
  const cosLat = Math.max(0.2, Math.cos((center.lat * Math.PI) / 180));
  const dLon = stepKm / (KM_PER_DEG * cosLat);
  const points: GridPoint[] = [];
  for (let i = -n; i <= n; i++) {
    for (let j = -n; j <= n; j++) {
      const lat = center.lat + i * dLat;
      if (lat > 89 || lat < -89) continue;
      const lon = wrapLon(center.lon + j * dLon);
      const distKm = distanceKm(center, { lat, lon });
      if (distKm <= radiusKm * 1.02) points.push({ lat, lon, i, j, distKm });
    }
  }
  return { center, radiusKm, stepKm, n, points };
}

function wrapLon(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

export function pointIndex(grid: GridSpec): Map<string, number> {
  const m = new Map<string, number>();
  grid.points.forEach((p, k) => m.set(`${p.i},${p.j}`, k));
  return m;
}

/** index of the grid cell nearest to a place, or -1 if it falls outside the lattice */
export function nearestCell(grid: GridSpec, idx: Map<string, number>, at: LatLon): number {
  const dLat = grid.stepKm / KM_PER_DEG;
  const cosLat = Math.max(0.2, Math.cos((grid.center.lat * Math.PI) / 180));
  const dLon = grid.stepKm / (KM_PER_DEG * cosLat);
  let dl = at.lon - grid.center.lon;
  if (dl > 180) dl -= 360;
  if (dl < -180) dl += 360;
  const i = Math.round((at.lat - grid.center.lat) / dLat);
  const j = Math.round(dl / dLon);
  return idx.get(`${i},${j}`) ?? -1;
}

interface ApiLocation {
  hourly?: Record<string, (number | null)[]>;
}

async function fetchBatch(points: GridPoint[], days: number, model: string): Promise<ApiLocation[]> {
  const q = new URLSearchParams({
    latitude: points.map((p) => p.lat.toFixed(3)).join(','),
    longitude: points.map((p) => p.lon.toFixed(3)).join(','),
    hourly: HOURLY,
    forecast_days: String(days),
    timeformat: 'unixtime',
    timezone: 'GMT',
    cell_selection: 'nearest', // storms form over the sea too, so never snap to land
  });
  if (model !== 'best_match') q.set('models', model);
  const url = `https://api.open-meteo.com/v1/forecast?${q}`;

  let lastError = 'unknown error';
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 1500));
    let res: Response;
    try {
      res = await fetch(url);
    } catch {
      lastError = 'no connection';
      continue;
    }
    if (res.ok) {
      const json = await res.json();
      return Array.isArray(json) ? json : [json];
    }
    let reason = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      if (body?.reason) reason = String(body.reason);
    } catch {
      /* keep the status text */
    }
    lastError = reason;
    if (res.status !== 429 && res.status < 500) break;
  }
  throw new Error(`Forecast service: ${lastError}`);
}

const take = (h: Record<string, (number | null)[]> | undefined, key: string, len: number): (number | null)[] => {
  const a = h?.[key];
  return a && a.length === len ? a : new Array<number | null>(len).fill(null);
};

export async function fetchForecast(
  center: LatLon,
  radiusKm: number,
  horizonHours: number,
  model: string,
): Promise<Forecast> {
  const grid = buildGrid(center, radiusKm);
  const days = Math.max(1, Math.min(5, Math.ceil(horizonHours / 24)));
  const batches: GridPoint[][] = [];
  for (let k = 0; k < grid.points.length; k += 80) batches.push(grid.points.slice(k, k + 80));
  const parts = await Promise.all(batches.map((b) => fetchBatch(b, days, model)));
  const locations = parts.flat();
  if (locations.length !== grid.points.length) throw new Error('Forecast service returned an incomplete grid');

  const times = (locations[0].hourly?.time ?? []) as number[];
  if (!times.length) throw new Error('Forecast service returned no hours');
  const len = times.length;

  const cells: CellSeries[] = locations.map((loc) => ({
    cape: take(loc.hourly, 'cape', len),
    li: take(loc.hourly, 'lifted_index', len),
    precip: take(loc.hourly, 'precipitation', len),
    showers: take(loc.hourly, 'showers', len),
    total: take(loc.hourly, 'cloud_cover', len),
    low: take(loc.hourly, 'cloud_cover_low', len),
    mid: take(loc.hourly, 'cloud_cover_mid', len),
    high: take(loc.hourly, 'cloud_cover_high', len),
  }));

  // Start from the current hour so the first column is "now".
  const nowSec = Math.floor(Date.now() / 1000);
  let first = 0;
  while (first < len - 1 && times[first + 1] <= nowSec) first++;
  const last = Math.min(len, first + horizonHours);
  const slice = (a: (number | null)[]) => a.slice(first, last);
  return {
    fetchedAt: Date.now(),
    model,
    times: times.slice(first, last),
    grid,
    cells: cells.map((c) => ({
      cape: slice(c.cape),
      li: slice(c.li),
      precip: slice(c.precip),
      showers: slice(c.showers),
      total: slice(c.total),
      low: slice(c.low),
      mid: slice(c.mid),
      high: slice(c.high),
    })),
  };
}

export { destination };
