/**
 * Local flat-earth frame and 2-D geometry. Missions span a few hundred metres, so an
 * equirectangular projection around the subject is accurate to centimetres.
 * The constants match the reference planner used for the Alter do Chão missions.
 */
import type { LatLon, XY } from './types';

export const KY = 110574;

export class LocalFrame {
  readonly kx: number;
  constructor(readonly origin: LatLon) {
    this.kx = 111320 * Math.cos((origin.lat * Math.PI) / 180);
  }
  toXY(p: LatLon): XY {
    return { x: (p.lon - this.origin.lon) * this.kx, y: (p.lat - this.origin.lat) * KY };
  }
  toLL(p: XY): LatLon {
    return { lat: this.origin.lat + p.y / KY, lon: this.origin.lon + p.x / this.kx };
  }
}

export const rad = (d: number) => (d * Math.PI) / 180;
export const deg = (r: number) => (r * 180) / Math.PI;

/** Compass bearing a → b in degrees, -180..180 (0 = north, clockwise positive). */
export function bearing(a: XY, b: XY): number {
  const v = deg(Math.atan2(b.x - a.x, b.y - a.y));
  return ((v + 180) % 360 + 360) % 360 - 180;
}
export const norm360 = (b: number) => ((b % 360) + 360) % 360;

/** Point at distance r and compass bearing b from c. */
export function polar(c: XY, r: number, b: number): XY {
  return { x: c.x + r * Math.sin(rad(b)), y: c.y + r * Math.cos(rad(b)) };
}

export const dist = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y);

export function segDist(p: XY, a: XY, b: XY): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const L = dx * dx + dy * dy;
  const t = L === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

export function inside(p: XY, poly: XY[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

/** 0 inside the polygon, else distance to its edge. A one-point polygon is a point. */
export function polyDist(p: XY, poly: XY[]): number {
  if (poly.length === 1) return dist(p, poly[0]);
  if (poly.length >= 3 && inside(p, poly)) return 0;
  let m = Infinity;
  for (let i = 0; i < poly.length; i++) m = Math.min(m, segDist(p, poly[i], poly[(i + 1) % poly.length]));
  return m;
}

/** Shortest distance between segment a-b and a polygon (0 if they touch). */
export function segPolyDist(a: XY, b: XY, poly: XY[]): number {
  const L = dist(a, b);
  const n = Math.max(1, Math.ceil(L / 2));
  let m = Infinity;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    m = Math.min(m, polyDist({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, poly));
    if (m === 0) break;
  }
  return m;
}

export function area(poly: XY[]): number {
  let s = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) s += poly[j].x * poly[i].y - poly[i].x * poly[j].y;
  return s / 2;
}

/** Area centroid (falls back to vertex mean for degenerate shapes). */
export function centroid(poly: XY[]): XY {
  const A = area(poly);
  if (Math.abs(A) < 1e-6) {
    const n = poly.length || 1;
    return { x: poly.reduce((s, p) => s + p.x, 0) / n, y: poly.reduce((s, p) => s + p.y, 0) / n };
  }
  let cx = 0, cy = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const f = poly[j].x * poly[i].y - poly[i].x * poly[j].y;
    cx += (poly[j].x + poly[i].x) * f;
    cy += (poly[j].y + poly[i].y) * f;
  }
  return { x: cx / (6 * A), y: cy / (6 * A) };
}

/** Distance from c to the furthest vertex: the radius the subject occupies around its centre. */
export function radiusFrom(c: XY, poly: XY[]): number {
  return poly.reduce((m, p) => Math.max(m, dist(c, p)), 0);
}

export function bbox(points: XY[]) {
  return points.reduce(
    (b, p) => ({ minX: Math.min(b.minX, p.x), maxX: Math.max(b.maxX, p.x), minY: Math.min(b.minY, p.y), maxY: Math.max(b.maxY, p.y) }),
    { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity },
  );
}
