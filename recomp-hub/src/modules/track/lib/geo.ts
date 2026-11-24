// Track's maths, as pure functions (the screens and scripts/track.test.ts run the same code):
// clean the raw GPS fixes, then distance, active and moving time, pace and speed, elevation,
// per-km splits, calories, bounds, the route thumbnail and the GPX file.

export type ActType = 'walk' | 'ride';

/** One raw fix from the phone (TrackerService's 7 numbers). */
export interface Fix {
  lat: number;
  lon: number;
  ele: number | null; // metres (GPS height; good for climbs, not for the absolute altitude)
  acc: number; // metres
  t: number; // ms since 1970
  spd: number | null; // m/s, from the GPS chip
  seg: number; // 0, 1, 2… a new segment after every Resume
}

/** A stored point: [lat, lon, ele | null, seconds since the start, segment]. */
export type Pt = [number, number, number | null, number, number];

export const FIELDS = 7;

export function parseFlat(flat: (number | null)[]): Fix[] {
  const out: Fix[] = [];
  for (let i = 0; i + FIELDS <= flat.length; i += FIELDS) {
    const lat = flat[i];
    const lon = flat[i + 1];
    const t = flat[i + 4];
    if (lat == null || lon == null || t == null || !isFinite(lat) || !isFinite(lon)) continue;
    const ele = flat[i + 2];
    const spd = flat[i + 5];
    out.push({ lat, lon, ele: ele == null || !isFinite(ele) ? null : ele, acc: flat[i + 3] ?? 50, t, spd: spd == null || !isFinite(spd) ? null : spd, seg: flat[i + 6] ?? 0 });
  }
  return out;
}

const R = 6371008.8;
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in metres. */
export function haversine(la1: number, lo1: number, la2: number, lo2: number): number {
  const p1 = rad(la1);
  const p2 = rad(la2);
  const dp = p2 - p1;
  const dl = rad(lo2 - lo1);
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}
export const dist = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => haversine(a.lat, a.lon, b.lat, b.lon);

/** Above this speed a fix is a GPS jump, not you (m/s): 25 km/h on foot, 90 km/h on a bike. */
export const MAX_SPEED: Record<ActType, number> = { walk: 7, ride: 25 };
/** Below this speed you are standing still (m/s): 1.8 km/h on foot, 3.6 km/h on a bike. */
export const MOVING: Record<ActType, number> = { walk: 0.5, ride: 1 };
/** Fixes less precise than this are left out (m), unless the whole recording is that poor. */
export const GOOD_ACC = 35;
export const POOR_ACC = 80;

/**
 * The fixes that make the route: imprecise ones out, jumps out, and standing-still jitter folded.
 * After five jumps in a row the GPS has truly moved on (a tunnel, a lost lock): the route carries on
 * from there as a new piece, without a straight line across the gap.
 */
export function clean(fixes: Fix[], type: ActType): Fix[] {
  const sorted = [...fixes].sort((a, b) => a.t - b.t);
  const limit = sorted.some((f) => f.acc <= GOOD_ACC) ? GOOD_ACC : POOR_ACC;
  const out: Fix[] = [];
  let last: Fix | null = null;
  let rejected = 0;
  let piece = 0; // extra pieces after a lost lock, folded into the segment number
  let rawSeg = -1;
  for (const f0 of sorted) {
    if (f0.acc > limit) continue;
    if (!last || f0.seg !== rawSeg) {
      rawSeg = f0.seg;
      piece = 0;
      const first = { ...f0, seg: f0.seg * 1000 };
      out.push(first);
      last = first;
      rejected = 0;
      continue;
    }
    const f = { ...f0, seg: f0.seg * 1000 + piece };
    const d = dist(last, f);
    const dt = (f.t - last.t) / 1000;
    if (dt <= 0) continue;
    if (d / dt > MAX_SPEED[type]) {
      rejected++;
      if (rejected >= 5) {
        piece++;
        f.seg = f0.seg * 1000 + piece;
        out.push(f);
        last = f;
        rejected = 0;
      }
      continue;
    }
    rejected = 0;
    // standing still: the chip's own (Doppler) speed says so, and the GPS wanders a few metres;
    // keep the time, not the zig-zag
    if (f.spd != null && f.spd < MOVING[type] * 0.6 && d < 25) continue;
    if (d < Math.max(3, Math.min(f.acc, last.acc) * 0.5)) continue;
    out.push(f);
    last = f;
  }
  return smooth(out);
}

/**
 * A light moving average (5 fixes, inside each piece) so GPS wobble does not add metres that were
 * never walked or ridden; the first and last fix of each piece stay where they were.
 */
export function smooth(track: Fix[], half = 2): Fix[] {
  const out = track.map((f) => ({ ...f }));
  let a = 0;
  while (a < track.length) {
    let b = a;
    while (b + 1 < track.length && track[b + 1].seg === track[a].seg) b++;
    for (let i = a + 1; i < b; i++) {
      const k = Math.min(half, i - a, b - i);
      let la = 0;
      let lo = 0;
      for (let j = i - k; j <= i + k; j++) {
        la += track[j].lat;
        lo += track[j].lon;
      }
      out[i].lat = la / (2 * k + 1);
      out[i].lon = lo / (2 * k + 1);
    }
    a = b + 1;
  }
  return out;
}

export interface Stats {
  distance: number; // m
  elapsed: number; // s, start to finish
  active: number; // s, minus the pauses
  moving: number; // s, actually moving
  avgSpeed: number; // m/s over the moving time
  maxSpeed: number; // m/s (over at least 20 s)
  gain: number; // m climbed
  loss: number; // m descended
  eleMin: number | null;
  eleMax: number | null;
  kcal: number | null;
  points: number;
}

/** Elevation smoothed (moving average of 5), then climbs counted with a 3 m hysteresis. */
export function elevation(pts: { ele: number | null }[]): { gain: number; loss: number; min: number | null; max: number | null; smooth: (number | null)[] } {
  const raw = pts.map((p) => p.ele);
  const smooth = raw.map((_, i) => {
    let s = 0;
    let n = 0;
    for (let j = Math.max(0, i - 2); j <= Math.min(raw.length - 1, i + 2); j++) {
      const v = raw[j];
      if (v != null) {
        s += v;
        n++;
      }
    }
    return raw[i] == null || !n ? null : s / n;
  });
  let gain = 0;
  let loss = 0;
  let ref: number | null = null;
  let min: number | null = null;
  let max: number | null = null;
  for (const v of smooth) {
    if (v == null) continue;
    min = min == null ? v : Math.min(min, v);
    max = max == null ? v : Math.max(max, v);
    if (ref == null) ref = v;
    else if (v - ref >= 3) {
      gain += v - ref;
      ref = v;
    } else if (ref - v >= 3) {
      loss += ref - v;
      ref = v;
    }
  }
  return { gain, loss, min, max, smooth };
}

/** MET (energy per kg per hour) for the average moving speed (Compendium of Physical Activities). */
export function met(type: ActType, kmh: number): number {
  if (type === 'walk') {
    if (kmh < 3.2) return 2.8;
    if (kmh < 4.5) return 3.5;
    if (kmh < 5.5) return 4.3;
    if (kmh < 6.5) return 5;
    if (kmh < 7.5) return 7;
    return 8.3; // running pace
  }
  if (kmh < 16) return 4;
  if (kmh < 19) return 6.8;
  if (kmh < 22.5) return 8;
  if (kmh < 25.5) return 10;
  return 12;
}

export interface Times {
  startedAt: number;
  endedAt: number;
  pausedMs: number;
}

export function stats(track: Fix[], type: ActType, times: Times, weightKg: number | null = null): Stats {
  let distance = 0;
  let moving = 0;
  const cum: number[] = [0];
  for (let i = 1; i < track.length; i++) {
    const a = track[i - 1];
    const b = track[i];
    if (a.seg !== b.seg) {
      cum.push(distance);
      continue;
    }
    const d = dist(a, b);
    const dt = (b.t - a.t) / 1000;
    distance += d;
    cum.push(distance);
    if (dt > 0 && dt <= 30 && d / dt >= MOVING[type]) moving += dt;
    else if (dt > 30 && d / dt >= MOVING[type]) moving += d / Math.max(MOVING[type] * 2, d / dt); // a sparse stretch: count it at a sensible pace
  }
  // the fastest stretch of at least 20 s (single fixes are too jumpy)
  let maxSpeed = 0;
  let j = 0;
  for (let i = 1; i < track.length; i++) {
    while (j < i && track[i].seg !== track[j].seg) j++;
    while (j < i - 1 && track[i].t - track[j + 1].t >= 20000) j++;
    const dt = (track[i].t - track[j].t) / 1000;
    if (dt >= 20 && track[i].seg === track[j].seg) maxSpeed = Math.max(maxSpeed, (cum[i] - cum[j]) / dt);
  }
  maxSpeed = Math.min(maxSpeed, MAX_SPEED[type]);
  const elapsed = Math.max(0, (times.endedAt - times.startedAt) / 1000);
  const active = Math.max(0, elapsed - times.pausedMs / 1000);
  moving = Math.min(moving, active || moving);
  const avgSpeed = moving > 0 ? distance / moving : 0;
  const el = elevation(track);
  const kcal = weightKg && moving > 0 ? Math.round(met(type, avgSpeed * 3.6) * weightKg * (moving / 3600)) : null;
  return { distance, elapsed, active, moving, avgSpeed, maxSpeed, gain: Math.round(el.gain), loss: Math.round(el.loss), eleMin: el.min, eleMax: el.max, kcal, points: track.length };
}

export interface Split {
  km: number; // 1, 2, 3… (the last one can be a part: 0.42)
  secs: number; // moving time for this split
  gain: number;
}

/** Per-kilometre splits: the moving time of each km (the last one a part km). */
export function splits(track: Fix[], type: ActType): Split[] {
  const out: Split[] = [];
  let km = 0; // distance into the current split
  let secs = 0;
  let gain = 0;
  const el = elevation(track).smooth;
  for (let i = 1; i < track.length; i++) {
    const a = track[i - 1];
    const b = track[i];
    if (a.seg !== b.seg) continue;
    let d = dist(a, b);
    const dt = (b.t - a.t) / 1000;
    const isMoving = dt > 0 && dt <= 30 && d / dt >= MOVING[type];
    const de = el[i] != null && el[i - 1] != null ? Math.max(0, el[i]! - el[i - 1]!) : 0;
    let frac = 1;
    while (km + d >= 1000) {
      const part = (1000 - km) / dist(a, b);
      if (isMoving) secs += dt * part;
      gain += de * part;
      out.push({ km: out.length + 1, secs: Math.round(secs), gain: Math.round(gain) });
      frac -= part;
      d -= 1000 - km;
      km = 0;
      secs = 0;
      gain = 0;
    }
    km += d;
    if (isMoving) secs += dt * frac;
    gain += de * frac;
  }
  if (km >= 50) out.push({ km: Math.round(km / 10) / 100, secs: Math.round(secs), gain: Math.round(gain) });
  return out;
}

/** The fixes as stored with an activity (6 decimals ≈ 11 cm). */
export function toPts(track: Fix[], startedAt: number): Pt[] {
  const r6 = (v: number) => Math.round(v * 1e6) / 1e6;
  return track.map((f) => [r6(f.lat), r6(f.lon), f.ele == null ? null : Math.round(f.ele * 10) / 10, Math.round((f.t - startedAt) / 100) / 10, f.seg]);
}
export function fromPts(pts: Pt[], startedAt: number): Fix[] {
  return pts.map((p) => ({ lat: p[0], lon: p[1], ele: p[2], acc: 5, t: startedAt + p[3] * 1000, spd: null, seg: p[4] }));
}

export interface Bounds {
  south: number;
  west: number;
  north: number;
  east: number;
}
export function bounds(pts: { lat: number; lon: number }[]): Bounds | null {
  if (!pts.length) return null;
  let s = 90,
    w = 180,
    n = -90,
    e = -180;
  for (const p of pts) {
    s = Math.min(s, p.lat);
    n = Math.max(n, p.lat);
    w = Math.min(w, p.lon);
    e = Math.max(e, p.lon);
  }
  return { south: s, west: w, north: n, east: e };
}

/** The route's pieces as [lon, lat] lines (one per segment), for the map. */
export function lines(track: { lat: number; lon: number; seg: number }[]): [number, number][][] {
  const out: [number, number][][] = [];
  let cur: [number, number][] = [];
  let seg: number | null = null;
  for (const p of track) {
    if (seg !== null && p.seg !== seg) {
      if (cur.length) out.push(cur);
      cur = [];
    }
    seg = p.seg;
    cur.push([p.lon, p.lat]);
  }
  if (cur.length) out.push(cur);
  return out;
}

/** Douglas–Peucker on screen-like coordinates (metres), for thumbnails. */
export function simplify<T extends { lat: number; lon: number }>(pts: T[], tol: number): T[] {
  if (pts.length <= 2) return pts.slice();
  const lat0 = rad(pts[0].lat);
  const xy = pts.map((p) => [rad(p.lon) * Math.cos(lat0) * R, rad(p.lat) * R]);
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let best = -1;
    let bestD = tol;
    const [ax, ay] = xy[a];
    const [bx, by] = xy[b];
    const L2 = (bx - ax) ** 2 + (by - ay) ** 2;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = xy[i];
      let d: number;
      if (!L2) d = Math.hypot(px - ax, py - ay);
      else {
        const t = Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / L2));
        d = Math.hypot(px - (ax + t * (bx - ax)), py - (ay + t * (by - ay)));
      }
      if (d > bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best > 0) {
      keep[best] = 1;
      stack.push([a, best], [best, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

/** An SVG path of the route fitted into w×h (for the activity list, no map needed). */
export function thumbPath(track: { lat: number; lon: number; seg: number }[], w: number, h: number, pad = 6): string {
  if (track.length < 2) return '';
  const b = bounds(track)!;
  const kx = Math.cos(rad((b.north + b.south) / 2));
  const spanX = Math.max((b.east - b.west) * kx, 1e-6);
  const spanY = Math.max(b.north - b.south, 1e-6);
  const s = Math.min((w - 2 * pad) / spanX, (h - 2 * pad) / spanY);
  const ox = (w - spanX * s) / 2;
  const oy = (h - spanY * s) / 2;
  const tol = Math.max(spanX, spanY) * 111000 / 120;
  let d = '';
  for (const line of lines(track)) {
    const pts = simplify(line.map(([lon, lat]) => ({ lon, lat })), tol);
    pts.forEach((p, i) => {
      const x = ox + (p.lon - b.west) * kx * s;
      const y = oy + (b.north - p.lat) * s;
      d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
    });
  }
  return d;
}

/** The elevation profile: [distance m, height m] pairs, thinned to about n points. */
export function profile(track: Fix[], n = 160): [number, number][] {
  const el = elevation(track).smooth;
  const out: [number, number][] = [];
  let d = 0;
  for (let i = 0; i < track.length; i++) {
    if (i > 0 && track[i].seg === track[i - 1].seg) d += dist(track[i - 1], track[i]);
    if (el[i] != null) out.push([d, el[i]!]);
  }
  if (out.length <= n) return out;
  const step = out.length / n;
  const thin: [number, number][] = [];
  for (let i = 0; i < n; i++) thin.push(out[Math.floor(i * step)]);
  thin.push(out[out.length - 1]);
  return thin;
}

/* ---------- words and numbers ---------- */
export function clock(secs: number): string {
  const s = Math.max(0, Math.round(secs));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(ss)}` : `${m}:${p(ss)}`;
}
/** Pace in min/km ("12:04"), or "–" when not moving. */
export function pace(mps: number): string {
  if (!mps || mps < 0.3) return '–';
  return clock(1000 / mps);
}
export function kmh(mps: number): number {
  return mps * 3.6;
}

/** "Morning walk", "Evening ride"… from the local start hour. */
export function partOfDay(startedAt: number): 'Night' | 'Morning' | 'Afternoon' | 'Evening' {
  const h = new Date(startedAt).getHours();
  if (h < 5) return 'Night';
  if (h < 12) return 'Morning';
  if (h < 18) return 'Afternoon';
  if (h < 22) return 'Evening';
  return 'Night';
}

/* ---------- GPX 1.1 ---------- */
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function gpx(name: string, type: ActType, track: Fix[]): string {
  const segs = lines(track).length ? groupBySeg(track) : [];
  const body = segs
    .map(
      (seg) =>
        '    <trkseg>\n' +
        seg.map((p) => `      <trkpt lat="${p.lat.toFixed(6)}" lon="${p.lon.toFixed(6)}">${p.ele != null ? `<ele>${p.ele.toFixed(1)}</ele>` : ''}<time>${new Date(p.t).toISOString()}</time></trkpt>`).join('\n') +
        '\n    </trkseg>',
    )
    .join('\n');
  const time = track.length ? new Date(track[0].t).toISOString() : new Date().toISOString();
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<gpx version="1.1" creator="Recomp Hub" xmlns="http://www.topografix.com/GPX/1/1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.topografix.com/GPX/1/1 http://www.topografix.com/GPX/1/1/gpx.xsd">\n' +
    `  <metadata><name>${esc(name)}</name><time>${time}</time></metadata>\n` +
    `  <trk>\n    <name>${esc(name)}</name>\n    <type>${type === 'ride' ? 'cycling' : 'walking'}</type>\n${body}\n  </trk>\n</gpx>\n`
  );
}

function groupBySeg(track: Fix[]): Fix[][] {
  const out: Fix[][] = [];
  let cur: Fix[] = [];
  let seg: number | null = null;
  for (const p of track) {
    if (seg !== null && p.seg !== seg) {
      if (cur.length) out.push(cur);
      cur = [];
    }
    seg = p.seg;
    cur.push(p);
  }
  if (cur.length) out.push(cur);
  return out;
}
