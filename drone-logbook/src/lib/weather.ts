import type { Weather } from './models';
import { http } from './platform';

const HOURLY = 'temperature_2m,wind_speed_10m,wind_gusts_10m,wind_direction_10m,cloud_cover,precipitation';

/**
 * Weather for the take-off hour from Open-Meteo (free, no key).
 * Older than ~6 days: the historical archive (ERA5). More recent: the forecast API's past hours.
 */
export async function weatherAt(lat: number, lng: number, timeMs: number): Promise<Weather> {
  const d = new Date(timeMs);
  const day = d.toISOString().slice(0, 10);
  const ageDays = (Date.now() - timeMs) / 86400000;
  const useArchive = ageDays > 6;
  const base = useArchive ? 'https://archive-api.open-meteo.com/v1/archive' : 'https://api.open-meteo.com/v1/forecast';
  const url = `${base}?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&start_date=${day}&end_date=${day}&hourly=${HOURLY}&timezone=UTC&wind_speed_unit=kmh`;
  const res = await http(url, { timeoutMs: 20000 });
  if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
  const j = res.json<{ hourly: Record<string, (number | string | null)[]> }>();
  const times = j.hourly.time as string[];
  // nearest hour
  const target = Math.round(timeMs / 3600000) * 3600000;
  let idx = 0;
  let best = Infinity;
  times.forEach((t, i) => {
    const ms = Date.parse(t + 'Z');
    const diff = Math.abs(ms - target);
    if (diff < best) {
      best = diff;
      idx = i;
    }
  });
  const num = (k: string) => {
    const v = j.hourly[k]?.[idx];
    return typeof v === 'number' ? v : NaN;
  };
  const w: Weather = {
    hourUtc: times[idx] + 'Z',
    windKmh: num('wind_speed_10m'),
    gustKmh: num('wind_gusts_10m'),
    windDir: num('wind_direction_10m'),
    tempC: num('temperature_2m'),
    cloudPct: num('cloud_cover'),
    precipMm: num('precipitation'),
    source: useArchive ? 'archive' : 'forecast',
  };
  if (!isFinite(w.windKmh) && !isFinite(w.tempC)) throw new Error('No weather for that hour yet');
  return w;
}
