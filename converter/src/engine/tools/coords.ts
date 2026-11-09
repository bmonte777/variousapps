import { fail, fmt, num, pad, safe, sel, deg, rad, type Tool, type Ctx } from './util';

const G = 'Place and navigation';

/** Parse "38.7223, -9.1393", "38°43'20.3"N 9°8'21.5"W", "38 43.338 N, 9 8.358 W". */
export function parseLatLon(text: string): [number, number] {
  const t = text.trim().replace(/[′’']/g, "'").replace(/[″”"]|''/g, '"').replace(/º/g, '°');
  if (!t) return fail('Enter a coordinate.');
  const plain = /^(-?\d+(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d+(?:[.,]\d+)?)$/.exec(t);
  if (plain) return chk(Number(plain[1].replace(',', '.')), Number(plain[2].replace(',', '.')));
  const re = /(-?\d+(?:[.,]\d+)?)\s*°?\s*(?:(\d+(?:[.,]\d+)?)\s*'?)?\s*(?:(\d+(?:[.,]\d+)?)\s*"?)?\s*([NSEWnsew])/g;
  const vals: { v: number; h: string }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    let x = Math.abs(Number(m[1].replace(',', '.'))) + (m[2] ? Number(m[2].replace(',', '.')) / 60 : 0) + (m[3] ? Number(m[3].replace(',', '.')) / 3600 : 0);
    const h = m[4].toUpperCase();
    if (h === 'S' || h === 'W') x = -x;
    vals.push({ v: x, h });
  }
  if (vals.length !== 2) return fail('Could not read that. Try 38.7223, -9.1393 or 38°43\'20"N 9°8\'21"W.');
  const lat = vals.find((q) => q.h === 'N' || q.h === 'S'), lon = vals.find((q) => q.h === 'E' || q.h === 'W');
  if (!lat || !lon) return fail('Give one N/S and one E/W value.');
  return chk(lat.v, lon.v);
}
function chk(lat: number, lon: number): [number, number] {
  if (Math.abs(lat) > 90) return fail('Latitude must be between −90 and 90.');
  if (Math.abs(lon) > 180) return fail('Longitude must be between −180 and 180.');
  return [lat, lon];
}
function dms(x: number, pos: string, neg: string, c: Ctx) {
  const h = x < 0 ? neg : pos; x = Math.abs(x);
  let d = Math.floor(x), m = Math.floor((x - d) * 60), s = ((x - d) * 60 - m) * 60;
  if (Number(s.toFixed(3)) >= 60) { s = 0; m++; } if (m >= 60) { m = 0; d++; }
  return `${d}° ${m}′ ${fmt(s, c, 5)}″ ${h}`;
}
function ddm(x: number, pos: string, neg: string, c: Ctx) {
  const h = x < 0 ? neg : pos; x = Math.abs(x);
  const d = Math.floor(x);
  return `${d}° ${fmt((x - d) * 60, c, 8)}′ ${h}`;
}

// UTM (WGS84)
export function toUTM(lat: number, lon: number) {
  const a = 6378137, f = 1 / 298.257223563, k0 = 0.9996, e2 = f * (2 - f), ep2 = e2 / (1 - e2);
  let zone = Math.floor((lon + 180) / 6) + 1;
  if (lat >= 56 && lat < 64 && lon >= 3 && lon < 12) zone = 32;
  if (lat >= 72 && lat < 84) { if (lon >= 0 && lon < 9) zone = 31; else if (lon < 21) zone = 33; else if (lon < 33) zone = 35; else if (lon < 42) zone = 37; }
  const lon0 = rad((zone - 1) * 6 - 180 + 3), p = rad(lat), l = rad(lon);
  const N = a / Math.sqrt(1 - e2 * Math.sin(p) ** 2), T = Math.tan(p) ** 2, C = ep2 * Math.cos(p) ** 2, A = Math.cos(p) * (l - lon0);
  const M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * p - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * p) + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * p) - (35 * e2 ** 3 / 3072) * Math.sin(6 * p));
  const x = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000;
  let y = k0 * (M + N * Math.tan(p) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720));
  if (lat < 0) y += 10000000;
  const bands = 'CDEFGHJKLMNPQRSTUVWX';
  const band = lat >= 84 ? 'X' : lat < -80 ? 'C' : bands[Math.floor((lat + 80) / 8)];
  return { zone, band, easting: x, northing: y, south: lat < 0 };
}
export function fromUTM(zone: number, south: boolean, E: number, N: number): [number, number] {
  const a = 6378137, f = 1 / 298.257223563, k0 = 0.9996, e2 = f * (2 - f), ep2 = e2 / (1 - e2);
  const x = E - 500000, y = south ? N - 10000000 : N;
  const M = y / k0, mu = M / (a * (1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256));
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const p1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu) + (151 * e1 ** 3 / 96) * Math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
  const N1 = a / Math.sqrt(1 - e2 * Math.sin(p1) ** 2), T1 = Math.tan(p1) ** 2, C1 = ep2 * Math.cos(p1) ** 2, R1 = a * (1 - e2) / (1 - e2 * Math.sin(p1) ** 2) ** 1.5, D = x / (N1 * k0);
  const lat = p1 - (N1 * Math.tan(p1) / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * D ** 4 / 24 + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * D ** 6 / 720);
  const lon = (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * D ** 5 / 120) / Math.cos(p1);
  return [deg(lat), (zone - 1) * 6 - 180 + 3 + deg(lon)];
}

export function maidenhead(lat: number, lon: number, pairs = 4): string {
  let x = lon + 180, y = lat + 90, s = '';
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWX', a = 'abcdefghijklmnopqrstuvwx';
  let w = 20, h = 10;
  s += A[Math.floor(x / w)] + A[Math.floor(y / h)]; x %= w; y %= h;
  for (let i = 1; i < pairs; i++) {
    if (i % 2 === 1) { w /= 10; h /= 10; s += Math.floor(x / w) + '' + Math.floor(y / h); }
    else { w /= 24; h /= 24; s += a[Math.floor(x / w)] + a[Math.floor(y / h)]; }
    x %= w; y %= h;
  }
  return s.slice(0, pairs * 2);
}
export function fromMaidenhead(loc: string): [number, number] {
  const s = loc.trim();
  if (!/^[A-Ra-r]{2}(\d\d([A-Xa-x]{2}(\d\d)?)?)?$/.test(s)) return fail('Maidenhead locator looks like JN18du.');
  const u = s.toUpperCase();
  let lon = (u.charCodeAt(0) - 65) * 20 - 180, lat = (u.charCodeAt(1) - 65) * 10 - 90, w = 20, h = 10;
  const pairs = u.length / 2;
  for (let i = 1; i < pairs; i++) {
    const a = u[i * 2], b = u[i * 2 + 1];
    if (i % 2 === 1) { w /= 10; h /= 10; lon += Number(a) * w; lat += Number(b) * h; }
    else { w /= 24; h /= 24; lon += (a.charCodeAt(0) - 65) * w; lat += (b.charCodeAt(0) - 65) * h; }
  }
  return [lat + h / 2, lon + w / 2];
}

const B32 = '0123456789bcdefghjkmnpqrstuvwxyz';
export function geohash(lat: number, lon: number, len = 9): string {
  let la = [-90, 90], lo = [-180, 180], bit = 0, ch = 0, even = true, out = '';
  while (out.length < len) {
    const r = even ? lo : la, v = even ? lon : lat, mid = (r[0] + r[1]) / 2;
    if (v >= mid) { ch = ch * 2 + 1; r[0] = mid; } else { ch = ch * 2; r[1] = mid; }
    even = !even;
    if (++bit === 5) { out += B32[ch]; bit = 0; ch = 0; }
  }
  return out;
}
export function fromGeohash(h: string): [number, number] {
  let la = [-90, 90], lo = [-180, 180], even = true;
  for (const c of h.toLowerCase()) {
    const i = B32.indexOf(c); if (i < 0) return fail(`"${c}" is not a geohash character.`);
    for (let b = 4; b >= 0; b--) { const r = even ? lo : la, mid = (r[0] + r[1]) / 2; if ((i >> b) & 1) r[0] = mid; else r[1] = mid; even = !even; }
  }
  return [(la[0] + la[1]) / 2, (lo[0] + lo[1]) / 2];
}

// Open Location Code (Plus Code), encode only
export function plusCode(lat: number, lon: number, len = 10): string {
  const A = '23456789CFGHJMPQRVWX';
  let la = Math.min(179.999999999, lat + 90), lo = lon + 180;
  let code = '';
  let res = 20;
  let latV = Math.floor(la * 8000 * 3125), lonV = Math.floor(lo * 8000 * 1024);
  // grid refinement digits (5 rows × 4 cols) – only needed beyond 10
  const pair: string[] = [];
  let lat0 = Math.floor(la * 8000), lon0 = Math.floor(lo * 8000);
  void latV; void lonV; void res;
  for (let i = 0; i < 5; i++) { pair.unshift(A[lat0 % 20], A[lon0 % 20]); lat0 = Math.floor(lat0 / 20); lon0 = Math.floor(lon0 / 20); }
  const flat = pair.join('');
  code = flat.slice(0, 8) + '+' + flat.slice(8, 10);
  if (len < 10) code = flat.slice(0, 8).slice(0, len) + (len < 8 ? '0'.repeat(8 - len) : '') + '+';
  return code;
}

export function bearingTo(lat1: number, lon1: number, lat2: number, lon2: number) {
  const p1 = rad(lat1), p2 = rad(lat2), dl = rad(lon2 - lon1);
  const y = Math.sin(dl) * Math.cos(p2), x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  const brg = (deg(Math.atan2(y, x)) + 360) % 360;
  const dp = rad(lat2 - lat1);
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return { bearing: brg, km: 2 * 6371.0088 * Math.asin(Math.sqrt(h)) };
}
const POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export const compass = (b: number) => POINTS[Math.round((((b % 360) + 360) % 360) / 22.5) % 16];

export const coordTools: Tool[] = [
  {
    id: 'latlon', name: 'Coordinates', group: G, blurb: 'Decimal degrees, degrees-minutes-seconds, UTM, Maidenhead, geohash and Plus Code (WGS84).',
    fields: [{ id: 'text', label: 'Latitude and longitude', kind: 'text', default: '38.7223, -9.1393', hint: '38.7223, -9.1393 · 38°43\'20"N 9°8\'21"W · UTM 29S 487000 4285000 · JN18du' }],
    run: safe((v, ctx) => {
      const t = v.text.trim();
      let lat: number, lon: number;
      const utm = /^(?:UTM\s*)?(\d{1,2})\s*([C-HJ-NP-X])\s+(\d+(?:\.\d+)?)\s*(?:m?E)?[\s,]+(\d+(?:\.\d+)?)/i.exec(t);
      if (utm) [lat, lon] = fromUTM(Number(utm[1]), /[C-M]/i.test(utm[2]), Number(utm[3]), Number(utm[4]));
      else if (/^[A-Ra-r]{2}\d\d([A-Xa-x]{2}(\d\d)?)?$/.test(t)) [lat, lon] = fromMaidenhead(t);
      else [lat, lon] = parseLatLon(t);
      const u = toUTM(lat, lon);
      return [
        { label: 'Decimal degrees', value: `${fmt(lat, ctx, 9)}, ${fmt(lon, ctx, 9)}` },
        { label: 'Degrees, minutes, seconds', value: `${dms(lat, 'N', 'S', ctx)}  ${dms(lon, 'E', 'W', ctx)}` },
        { label: 'Degrees, decimal minutes', value: `${ddm(lat, 'N', 'S', ctx)}  ${ddm(lon, 'E', 'W', ctx)}` },
        { label: 'UTM', value: `${u.zone}${u.band}  ${Math.round(u.easting)} E  ${Math.round(u.northing)} N` },
        { label: 'Maidenhead (6)', value: maidenhead(lat, lon, 3) },
        { label: 'Maidenhead (8)', value: maidenhead(lat, lon, 4) },
        { label: 'Geohash (9)', value: geohash(lat, lon, 9) },
        { label: 'Plus Code (10)', value: plusCode(lat, lon) },
        { label: 'Map link', value: `geo:${lat.toFixed(6)},${lon.toFixed(6)}` },
      ];
    }),
  },
  {
    id: 'geohash', name: 'Geohash', group: G, blurb: 'Geohash string to the centre point it describes.',
    fields: [{ id: 'text', label: 'Geohash', kind: 'text', default: 'eyckpxdn1' }],
    run: safe((v, ctx) => { const [la, lo] = fromGeohash(v.text.trim()); return [{ label: 'Centre', value: `${fmt(la, ctx, 9)}, ${fmt(lo, ctx, 9)}` }]; }),
  },
  {
    id: 'bearing', name: 'Bearing and distance', group: G, blurb: 'Great-circle distance and initial bearing between two points. Compass points from degrees.',
    fields: [
      { id: 'a', label: 'From', kind: 'text', default: '38.7223, -9.1393' },
      { id: 'b', label: 'To', kind: 'text', default: '41.1579, -8.6291' },
    ],
    run: safe((v, ctx) => {
      const [a, b] = [parseLatLon(v.a), parseLatLon(v.b)];
      const r = bearingTo(a[0], a[1], b[0], b[1]);
      return [{ label: 'Distance', value: `${fmt(r.km, ctx, 6)} km` }, { label: 'Distance (miles)', value: `${fmt(r.km / 1.609344, ctx, 6)} mi` }, { label: 'Distance (nautical)', value: `${fmt(r.km / 1.852, ctx, 6)} nmi` }, { label: 'Initial bearing', value: `${fmt(r.bearing, ctx, 5)}° ${compass(r.bearing)}` }, { label: 'Mil (NATO)', value: fmt(r.bearing * 6400 / 360, ctx, 5) }];
    }),
  },
  {
    id: 'slope', name: 'Slope and grade', group: G, blurb: 'Percent grade, degrees and ratio, from any one of them.',
    fields: [
      { id: 'mode', label: 'Value is', kind: 'select', default: 'pct', options: sel(['pct', 'Percent grade'], ['deg', 'Angle in degrees'], ['ratio', 'Ratio 1 : n (rise : run)']) },
      { id: 'x', label: 'Value', kind: 'number', default: '8' },
    ],
    run: safe((v, ctx) => {
      const x = num(v, 'x', 'the value', ctx);
      let t: number;
      if (v.mode === 'pct') t = x / 100; else if (v.mode === 'deg') { if (Math.abs(x) >= 90) fail('Angle must be under 90°.'); t = Math.tan(rad(x)); } else { if (!x) fail('Ratio cannot be zero.'); t = 1 / x; }
      return [{ label: 'Percent', value: fmt(t * 100, ctx, 6) + ' %' }, { label: 'Degrees', value: fmt(deg(Math.atan(t)), ctx, 6) + '°' }, { label: 'Ratio', value: t ? `1 : ${fmt(1 / Math.abs(t), ctx, 5)}` : 'level' }, { label: 'Rise per 100 m', value: fmt(t * 100, ctx, 5) + ' m' }];
    }),
  },
  {
    id: 'compass', name: 'Compass points', group: G, blurb: 'Degrees to 16-point compass and back.',
    fields: [{ id: 'text', label: 'Degrees or point', kind: 'text', default: '247.5' }],
    run: safe((v, ctx) => {
      const t = v.text.trim().toUpperCase();
      const i = POINTS.indexOf(t);
      if (i >= 0) return [{ label: 'Degrees', value: fmt(i * 22.5, ctx, 5) + '°' }];
      const n = Number(t.replace(',', '.').replace('°', ''));
      if (!isFinite(n)) fail('Enter degrees or a point such as WSW.');
      return [{ label: 'Point', value: compass(n) }, { label: 'Normalised', value: fmt(((n % 360) + 360) % 360, ctx, 6) + '°' }];
    }),
  },
];
export { pad };
