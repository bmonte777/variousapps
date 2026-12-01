/**
 * Open-Meteo forecast → per-day verdicts for splat capture (consistent light, calm air) and
 * golden-hour video. Network calls are done by the app's platform layer; this file only builds
 * the URL and reads the JSON.
 */
export function forecastUrl(lat: number, lon: number, days = 14, tz = 'Europe/Lisbon'): string {
  const hourly = 'cloud_cover,cloud_cover_low,wind_speed_10m,wind_gusts_10m,wind_speed_80m,precipitation_probability,precipitation,temperature_2m';
  return `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(5)}&longitude=${lon.toFixed(5)}&hourly=${hourly}&timezone=${encodeURIComponent(tz)}&forecast_days=${days}&wind_speed_unit=kmh`;
}

export interface HourRow { time: string; cloud: number; wind: number; gust: number; wind80: number; rainProb: number; rain: number; temp: number }
export type Verdict = 'best' | 'good' | 'marginal' | 'no';
export interface DaySummary {
  date: string;
  mid: { cloud: number; cloudSpread: number; wind: number; gust: number; rainProb: number; temp: number };
  golden: { cloud: number; wind: number; gust: number; rainProb: number };
  splat: { verdict: Verdict; reason: string };
  video: { verdict: Verdict; reason: string };
}

export interface OpenMeteo { hourly: { time: string[]; [series: string]: (number | null)[] | string[] } }

export function parseHours(j: OpenMeteo): HourRow[] {
  const h = j.hourly;
  const v = (k: string, i: number) => Number((h[k] as (number | null)[] | undefined)?.[i] ?? 0);
  return h.time.map((time, i) => ({
    time, cloud: v('cloud_cover', i), wind: v('wind_speed_10m', i), gust: v('wind_gusts_10m', i),
    wind80: v('wind_speed_80m', i), rainProb: v('precipitation_probability', i), rain: v('precipitation', i), temp: v('temperature_2m', i),
  }));
}

const avg = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
const max = (a: number[]) => (a.length ? Math.max(...a) : 0);

/** midHours / goldenHours are local hour ranges, e.g. [11, 14] and [15, 17]. */
export function summarise(rows: HourRow[], midHours: [number, number] = [11, 14], goldenHours: [number, number] = [15, 17]): DaySummary[] {
  const byDay = new Map<string, HourRow[]>();
  for (const r of rows) {
    const d = r.time.slice(0, 10);
    if (!byDay.has(d)) byDay.set(d, []);
    byDay.get(d)!.push(r);
  }
  const out: DaySummary[] = [];
  for (const [date, rs] of byDay) {
    const hr = (r: HourRow) => Number(r.time.slice(11, 13));
    const mid = rs.filter((r) => hr(r) >= midHours[0] && hr(r) <= midHours[1]);
    const gold = rs.filter((r) => hr(r) >= goldenHours[0] && hr(r) <= goldenHours[1]);
    const clouds = mid.map((r) => r.cloud);
    const m = { cloud: Math.round(avg(clouds)), cloudSpread: Math.round(max(clouds) - Math.min(...clouds, 100)), wind: Math.round(avg(mid.map((r) => r.wind))), gust: Math.round(max(mid.map((r) => r.gust))), rainProb: Math.round(max(mid.map((r) => r.rainProb))), temp: Math.round(avg(mid.map((r) => r.temp))) };
    const g = { cloud: Math.round(avg(gold.map((r) => r.cloud))), wind: Math.round(avg(gold.map((r) => r.wind))), gust: Math.round(max(gold.map((r) => r.gust))), rainProb: Math.round(max(gold.map((r) => r.rainProb))) };
    out.push({ date, mid: m, golden: g, splat: splatVerdict(m), video: videoVerdict(g) });
  }
  return out;
}

export function splatVerdict(m: DaySummary['mid']): { verdict: Verdict; reason: string } {
  if (m.rainProb > 40) return { verdict: 'no', reason: `Rain likely (${m.rainProb}%)` };
  if (m.gust > 35 || m.wind > 25) return { verdict: 'no', reason: `Too windy (${m.wind} km/h, gusts ${m.gust})` };
  const uniform = m.cloud <= 10 || m.cloud >= 90;
  if (!uniform) return { verdict: 'no', reason: `Patchy cloud (${m.cloud}%) — light changes between photos` };
  const calm = m.wind <= 10 && m.gust <= 20;
  const kind = m.cloud >= 90 ? 'Even overcast' : 'Clear sky';
  if (m.gust > 25) return { verdict: 'marginal', reason: `${kind}, gusty (${m.gust} km/h)` };
  return calm ? { verdict: m.cloud >= 90 ? 'best' : 'good', reason: `${kind}, calm` } : { verdict: 'good', reason: `${kind}, breezy (${m.wind} km/h)` };
}

export function videoVerdict(g: DaySummary['golden']): { verdict: Verdict; reason: string } {
  if (g.rainProb > 40) return { verdict: 'no', reason: `Rain likely (${g.rainProb}%)` };
  if (g.gust > 35) return { verdict: 'no', reason: `Gusts ${g.gust} km/h` };
  if (g.cloud <= 30) return { verdict: g.gust <= 20 ? 'best' : 'good', reason: 'Clear for golden light' };
  if (g.cloud <= 60) return { verdict: 'marginal', reason: `Some cloud (${g.cloud}%)` };
  return { verdict: 'no', reason: `Cloudy (${g.cloud}%) — little golden light` };
}
