// Sunrise / sunset for a place and local date (NOAA / SunCalc formulas, ±1 min).

const PI = Math.PI;
const rad = PI / 180;
const DAY = 86_400_000;
const J1970 = 2440588;
const J2000 = 2451545;
const J0 = 0.0009;
const e = rad * 23.4397;

const toDays = (ms: number) => ms / DAY - 0.5 + J1970 - J2000;
const fromJulian = (j: number) => (j + 0.5 - J1970) * DAY;
const solarMeanAnomaly = (d: number) => rad * (357.5291 + 0.98560028 * d);
const eclipticLongitude = (M: number) => M + rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M)) + rad * 102.9372 + PI;
const declination = (l: number) => Math.asin(Math.sin(e) * Math.sin(l));
const julianCycle = (d: number, lw: number) => Math.round(d - J0 - lw / (2 * PI));
const approxTransit = (Ht: number, lw: number, n: number) => J0 + (Ht + lw) / (2 * PI) + n;
const solarTransitJ = (ds: number, M: number, L: number) => J2000 + ds + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);

export interface SunTimes {
  sunrise: number;
  sunset: number;
  noon: number;
  polar: boolean;
}

const cache = new Map<string, SunTimes>();

/** date: 'YYYY-MM-DD' (local). */
export function sunTimes(date: string, lat: number, lon: number): SunTimes {
  const key = `${date}|${lat.toFixed(3)}|${lon.toFixed(3)}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const [y, m, d0] = date.split('-').map(Number);
  const noonLocal = new Date(y, m - 1, d0, 12).getTime();
  const lw = rad * -lon;
  const phi = rad * lat;
  const d = toDays(noonLocal);
  const n = julianCycle(d, lw);
  const ds = approxTransit(0, lw, n);
  const M = solarMeanAnomaly(ds);
  const L = eclipticLongitude(M);
  const dec = declination(L);
  const Jnoon = solarTransitJ(ds, M, L);
  const h0 = -0.833 * rad;
  const cosW = (Math.sin(h0) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec));
  let out: SunTimes;
  if (cosW < -1 || cosW > 1) {
    const noon = fromJulian(Jnoon);
    out = cosW < -1 ? { sunrise: noon - DAY / 2, sunset: noon + DAY / 2 - 1, noon, polar: true } : { sunrise: noon, sunset: noon, noon, polar: true };
  } else {
    const w = Math.acos(cosW);
    const Jset = solarTransitJ(approxTransit(w, lw, n), M, L);
    const Jrise = Jnoon - (Jset - Jnoon);
    out = { sunrise: fromJulian(Jrise), sunset: fromJulian(Jset), noon: fromJulian(Jnoon), polar: false };
  }
  cache.set(key, out);
  if (cache.size > 2000) cache.clear();
  return out;
}

export function isDaylight(t: number, lat: number, lon: number, date: string): boolean {
  const s = sunTimes(date, lat, lon);
  return t >= s.sunrise && t <= s.sunset;
}
