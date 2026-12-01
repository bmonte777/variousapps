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
