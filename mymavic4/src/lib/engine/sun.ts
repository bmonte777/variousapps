/** Sun position and the light windows that matter for splat capture and golden-hour video. */
import SunCalc from 'suncalc';

export interface SunPos { time: Date; elevation: number; azimuth: number }
export interface LightDay {
  date: string;
  sunrise: Date; noon: Date; sunset: Date;
  noonElevation: number;
  /** Window around solar noon where the sun stays within 3° of its highest (most stable light). */
  splatWindow: [Date, Date];
  /** Afternoon window with the sun between 12° and 2° above the horizon. */
  goldenPM: [Date, Date] | null;
  goldenPMAzimuth: [number, number] | null;
  /** Morning equivalent. */
  goldenAM: [Date, Date] | null;
  /** Shadow length of a 10 m object at solar noon, metres. */
  noonShadow10m: number;
}

export function sunAt(time: Date, lat: number, lon: number): SunPos {
  const p = SunCalc.getPosition(time, lat, lon);
  return { time, elevation: (p.altitude * 180) / Math.PI, azimuth: ((p.azimuth * 180) / Math.PI + 180 + 360) % 360 };
}

function scan(from: Date, to: Date, lat: number, lon: number, test: (s: SunPos) => boolean): [Date, Date] | null {
  let start: Date | null = null, end: Date | null = null;
  for (let t = from.getTime(); t <= to.getTime(); t += 60_000) {
    const s = sunAt(new Date(t), lat, lon);
    if (test(s)) { if (!start) start = s.time; end = s.time; } else if (start) break;
  }
  return start && end ? [start, end] : null;
}

/** `date` is any time on the local day of interest. */
export function lightDay(date: Date, lat: number, lon: number): LightDay {
  const t = SunCalc.getTimes(date, lat, lon);
  const noonEl = sunAt(t.solarNoon, lat, lon).elevation;
  const splat = scan(t.sunrise, t.sunset, lat, lon, (s) => s.elevation >= noonEl - 3) ?? [t.solarNoon, t.solarNoon];
  const goldenPM = scan(t.solarNoon, t.sunset, lat, lon, (s) => s.elevation <= 12 && s.elevation >= 2);
  const goldenAM = scan(t.sunrise, t.solarNoon, lat, lon, (s) => s.elevation >= 2 && s.elevation <= 12);
  return {
    date: date.toISOString().slice(0, 10),
    sunrise: t.sunrise, noon: t.solarNoon, sunset: t.sunset, noonElevation: noonEl,
    splatWindow: splat, goldenPM, goldenAM,
    goldenPMAzimuth: goldenPM ? [sunAt(goldenPM[0], lat, lon).azimuth, sunAt(goldenPM[1], lat, lon).azimuth] : null,
    noonShadow10m: 10 / Math.tan((Math.max(noonEl, 1) * Math.PI) / 180),
  };
}

/** Bearing (from the subject) that puts the golden-hour sun behind the camera. */
export function sunBehindCameraBearing(day: LightDay): number | null {
  if (!day.goldenPMAzimuth) return null;
  return Math.round((day.goldenPMAzimuth[0] + day.goldenPMAzimuth[1]) / 2);
}

/** Shadow length of something `heightM` tall at a sun elevation. */
export function shadowLength(heightM: number, elevation: number): number {
  return elevation <= 0.5 ? Infinity : heightM / Math.tan((elevation * Math.PI) / 180);
}

/**
 * Hot spot: with the camera straight down, the point exactly opposite the sun (where the drone's
 * own shadow falls, and everything looks washed out) is inside the frame when the sun is higher
 * than 90° minus half the diagonal field of view.
 */
export function hotspotLimit(hfov: number, vfov: number): number {
  const r = (d: number) => (d * Math.PI) / 180;
  const half = (Math.atan(Math.hypot(Math.tan(r(hfov / 2)), Math.tan(r(vfov / 2)))) * 180) / Math.PI;
  return 90 - half;
}

export type LightJob = 'map' | 'splat' | 'video' | 'pano';

export interface BestStart { time: Date; reason: string }

/**
 * Suggested start time for a job on a day, for a flight of `minutes`:
 *  map   — sun high enough for short shadows (≥ 30°) but under the hot-spot limit; else around noon
 *  splat — overcast: late morning; clear: the most stable light around solar noon
 *  video — the start of the evening golden hour
 *  pano  — a little after sunrise or before sunset for low, warm light; clear midday otherwise
 */
export function bestStart(day: Date, lat: number, lon: number, job: LightJob, sunny: boolean, minutes: number, hotLimit = 48): BestStart {
  const t = SunCalc.getTimes(day, lat, lon);
  const at = (d: Date) => sunAt(d, lat, lon).elevation;
  const minus = (d: Date, m: number) => new Date(d.getTime() - m * 60_000);
  if (job === 'video' || job === 'pano') {
    const g = scan(t.solarNoon, t.sunset, lat, lon, (s) => s.elevation <= 12 && s.elevation >= 2);
    if (g) return { time: g[0], reason: `golden hour begins (sun ${at(g[0]).toFixed(0)}° high, low warm light)` };
    return { time: minus(t.sunset, 60), reason: 'an hour before sunset' };
  }
  if (job === 'splat') {
    if (!sunny) { const d = new Date(t.solarNoon); d.setHours(11, 0, 0, 0); return { time: d, reason: 'overcast light is even all day; late morning leaves time for every battery' }; }
    return { time: minus(t.solarNoon, minutes / 2), reason: `centred on solar noon: shortest shadows and the light changes least during the flights (sun ${at(t.solarNoon).toFixed(0)}° high)` };
  }
  // Mapping.
  const ok = scan(t.sunrise, t.solarNoon, lat, lon, (s) => s.elevation >= 30);
  if (!ok) return { time: minus(t.solarNoon, minutes / 2), reason: `the sun stays below 30° today; noon gives the shortest shadows (${at(t.solarNoon).toFixed(0)}°)` };
  const noonEl = at(t.solarNoon);
  if (noonEl <= hotLimit) return { time: minus(t.solarNoon, minutes / 2), reason: `around solar noon: shortest shadows, sun ${noonEl.toFixed(0)}° (below the ${hotLimit.toFixed(0)}° hot-spot limit)` };
  const morning = scan(t.sunrise, t.solarNoon, lat, lon, (s) => s.elevation >= 32 && s.elevation <= hotLimit - 2);
  if (morning) return { time: morning[0], reason: `morning window with the sun between 32° and ${(hotLimit - 2).toFixed(0)}° — short shadows, no hot spot (noon is too high at ${noonEl.toFixed(0)}°)` };
  return { time: ok[0], reason: 'first time the sun is 30° high' };
}
