import { settings } from './settings.svelte';

const R = 6371008.8;
const rad = (d: number) => (d * Math.PI) / 180;

export function haversine(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function bearing(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const y = Math.sin(rad(lng2 - lng1)) * Math.cos(rad(lat2));
  const x = Math.cos(rad(lat1)) * Math.sin(rad(lat2)) - Math.sin(rad(lat1)) * Math.cos(rad(lat2)) * Math.cos(rad(lng2 - lng1));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Ramer–Douglas–Peucker on [lng, lat] pairs, tolerance in metres. Returns kept indices. */
export function simplifyIdx(lng: number[], lat: number[], tolM: number): number[] {
  const n = lng.length;
  if (n < 3) return Array.from({ length: n }, (_, i) => i);
  const k = Math.cos(rad(lat[0])) * 111320;
  const xs = lng.map((v) => v * k);
  const ys = lat.map((v) => v * 110540);
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let best = -1;
    let bd = 0;
    const dx = xs[b] - xs[a];
    const dy = ys[b] - ys[a];
    const len = Math.hypot(dx, dy) || 1e-9;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * xs[i] - dx * ys[i] + xs[b] * ys[a] - ys[b] * xs[a]) / len;
      if (d > bd) {
        bd = d;
        best = i;
      }
    }
    if (best > 0 && bd > tolM) {
      keep[best] = 1;
      stack.push([a, best], [best, b]);
    }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(i);
  return out;
}

/** Google polyline encoding (precision 5) — used for small list previews. */
export function encodeLine(pts: [number, number][]): string {
  let out = '';
  let pLat = 0;
  let pLng = 0;
  const enc = (v: number) => {
    v = v < 0 ? ~(v << 1) : v << 1;
    let s = '';
    while (v >= 0x20) {
      s += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
      v >>= 5;
    }
    return s + String.fromCharCode(v + 63);
  };
  for (const [lng, lat] of pts) {
    const la = Math.round(lat * 1e5);
    const ln = Math.round(lng * 1e5);
    out += enc(la - pLat) + enc(ln - pLng);
    pLat = la;
    pLng = ln;
  }
  return out;
}

export function decodeLine(s: string): [number, number][] {
  const out: [number, number][] = [];
  let i = 0;
  let lat = 0;
  let lng = 0;
  while (i < s.length) {
    let b;
    let shift = 0;
    let res = 0;
    do {
      b = s.charCodeAt(i++) - 63;
      res |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lat += res & 1 ? ~(res >> 1) : res >> 1;
    shift = 0;
    res = 0;
    do {
      b = s.charCodeAt(i++) - 63;
      res |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lng += res & 1 ? ~(res >> 1) : res >> 1;
    out.push([lng / 1e5, lat / 1e5]);
  }
  return out;
}

// ---------------- formatting ----------------
const imp = () => settings.units === 'imperial';

export function fmtDist(m: number, digits = 1): string {
  if (!isFinite(m)) return '—';
  if (imp()) {
    const ft = m * 3.28084;
    return ft < 5280 ? `${Math.round(ft)} ft` : `${(m / 1609.344).toFixed(digits)} mi`;
  }
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(digits)} km`;
}

export function fmtHeight(m: number): string {
  if (!isFinite(m)) return '—';
  return imp() ? `${Math.round(m * 3.28084)} ft` : `${Math.round(m)} m`;
}

export function heightUnit() {
  return imp() ? 'ft' : 'm';
}
export function heightVal(m: number) {
  return imp() ? m * 3.28084 : m;
}

export function fmtSpeed(ms: number): string {
  if (!isFinite(ms)) return '—';
  return imp() ? `${(ms * 2.23694).toFixed(1)} mph` : `${(ms * 3.6).toFixed(1)} km/h`;
}
export function speedUnit() {
  return imp() ? 'mph' : 'km/h';
}
export function speedVal(ms: number) {
  return imp() ? ms * 2.23694 : ms * 3.6;
}

export function fmtDur(s: number): string {
  if (!isFinite(s)) return '—';
  s = Math.round(s);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

export function fmtHours(s: number): string {
  return `${(s / 3600).toFixed(1)} h`;
}

export function fmtDate(ms: number, opts: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short', year: 'numeric' }): string {
  return new Date(ms).toLocaleDateString('en-GB', opts);
}
export function fmtTime(ms: number): string {
  return new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}
export function fmtDateTime(ms: number): string {
  return `${fmtDate(ms)} · ${fmtTime(ms)}`;
}

export function fmtTemp(c: number) {
  if (!isFinite(c)) return '—';
  return imp() ? `${Math.round(c * 1.8 + 32)}°F` : `${Math.round(c)}°C`;
}

export function compass(deg: number) {
  const d = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return d[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
}

export function ymd(ms: number) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
