/**
 * LiDAR heights from DGT's national survey of mainland Portugal (10 points/m², 2024).
 *
 * DGT publishes two height grids in ETRS89 / PT-TM06 (EPSG:3763), in 1 km tiles:
 *   MDS — surface model: the top of whatever is there (roofs, towers, trees)
 *   MDT — terrain model: the bare ground
 * Surface minus terrain is the height of each object above its own ground. That gives real
 * heights for every building around the subject, finds trees, poles and cranes that are not on
 * the map at all, measures the subject itself, and gives a precise ground model for
 * terrain-following and the height-above-ground checks.
 *
 * Pure maths: the app downloads and decodes the tiles, this module only reads the numbers.
 */
import proj4 from 'proj4';
import { LocalFrame, area, inside, polyDist, segDist, bbox } from './geo';
import { TerrainGrid } from './terrain';
import type { LatLon, Obstacle, XY } from './types';

export const PTTM06 = '+proj=tmerc +lat_0=39.66825833333333 +lon_0=-8.133108333333334 +k=1 +x_0=0 +y_0=0 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs';
const tm = proj4('EPSG:4326', PTTM06);

/** WGS84 → PT-TM06 metres. */
export function toPTTM06(ll: LatLon): XY {
  const [x, y] = tm.forward([ll.lon, ll.lat]);
  return { x, y };
}
/** PT-TM06 metres → WGS84. */
export function fromPTTM06(p: XY): LatLon {
  const [lon, lat] = tm.inverse([p.x, p.y]);
  return { lat, lon };
}

/** Mainland Portugal, where the DGT survey exists. */
export function inMainlandPortugal(ll: LatLon): boolean {
  return ll.lat > 36.9 && ll.lat < 42.2 && ll.lon > -9.6 && ll.lon < -6.15;
}

/** One decoded GeoTIFF tile. x0/y0 are the outer edges of the top-left pixel (y0 = north edge). */
export interface Raster {
  x0: number;
  y0: number;
  res: number;
  w: number;
  h: number;
  data: ArrayLike<number>;
  nodata?: number | null;
}

/** Several tiles read as one surface. */
export class Mosaic {
  constructor(readonly tiles: Raster[]) {}
  /** Value at a PT-TM06 point (nearest pixel); NaN outside or on no-data. */
  at(x: number, y: number): number {
    for (const t of this.tiles) {
      const i = Math.floor((x - t.x0) / t.res), j = Math.floor((t.y0 - y) / t.res);
      if (i < 0 || j < 0 || i >= t.w || j >= t.h) continue;
      const v = t.data[j * t.w + i];
      if (v == null || !Number.isFinite(v) || (t.nodata != null && v === t.nodata) || v < -1000) return NaN;
      return v;
    }
    return NaN;
  }
  get res(): number { return this.tiles.length ? Math.min(...this.tiles.map((t) => t.res)) : 2; }
}

/** Distance to the outline itself (also for points inside it). */
function edgeDist(p: XY, poly: XY[]): number {
  let m = Infinity;
  for (let i = 0; i < poly.length; i++) m = Math.min(m, segDist(p, poly[i], poly[(i + 1) % poly.length]));
  return m;
}

const pct = (vals: number[], p: number) => {
  if (!vals.length) return NaN;
  const s = [...vals].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.round((p / 100) * (s.length - 1))))];
};

/**
 * Surface and terrain models tied to a project's local frame. Local metres → PT-TM06 uses an
 * affine fit around the origin (exact enough over a few km: the error is millimetres).
 */
export class LidarModel {
  private ax: [number, number, number];
  private ay: [number, number, number];
  constructor(readonly dsm: Mosaic, readonly dtm: Mosaic, readonly frame: LocalFrame) {
    const o = toPTTM06(frame.toLL({ x: 0, y: 0 }));
    const ex = toPTTM06(frame.toLL({ x: 100, y: 0 }));
    const ny = toPTTM06(frame.toLL({ x: 0, y: 100 }));
    this.ax = [o.x, (ex.x - o.x) / 100, (ny.x - o.x) / 100];
    this.ay = [o.y, (ex.y - o.y) / 100, (ny.y - o.y) / 100];
  }
  get res(): number { return Math.max(this.dsm.res, this.dtm.res); }
  pt(p: XY): XY { return { x: this.ax[0] + this.ax[1] * p.x + this.ax[2] * p.y, y: this.ay[0] + this.ay[1] * p.x + this.ay[2] * p.y }; }
  /** Bare ground, metres above sea level. */
  ground(p: XY): number { const q = this.pt(p); return this.dtm.at(q.x, q.y); }
  /** Top surface, metres above sea level. */
  surface(p: XY): number { const q = this.pt(p); return this.dsm.at(q.x, q.y); }
  /** Height of whatever is there above its own ground (0 on open ground). */
  above(p: XY): number {
    const s = this.surface(p), g = this.ground(p);
    return Number.isFinite(s) && Number.isFinite(g) ? Math.max(0, s - g) : NaN;
  }
  covers(p: XY): boolean { return Number.isFinite(this.ground(p)) && Number.isFinite(this.surface(p)); }
}

/** Sample points on a grid inside a polygon (or a circle for single-point obstacles). */
export function samplesIn(poly: XY[], step: number, radius = 0): XY[] {
  if (poly.length === 1) {
    const c = poly[0], r = Math.max(radius, step), out: XY[] = [];
    for (let y = -r; y <= r; y += step) for (let x = -r; x <= r; x += step) if (x * x + y * y <= r * r) out.push({ x: c.x + x, y: c.y + y });
    return out.length ? out : [c];
  }
  const b = bbox(poly), out: XY[] = [];
  for (let y = b.minY + step / 2; y < b.maxY; y += step) for (let x = b.minX + step / 2; x < b.maxX; x += step) if (inside({ x, y }, poly)) out.push({ x, y });
  if (!out.length) out.push({ x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 });
  return out;
}

export interface Measure {
  /** Number of LiDAR samples used. */
  n: number;
  /** Robust top (98th percentile of height above ground). */
  top: number;
  median: number;
  /** Ground under it (lowest quarter of the terrain samples around it). */
  ground: number;
}

/** Heights inside a footprint. Ground is read on a ring just outside, so walls do not hide it. */
export function measure(model: LidarModel, poly: XY[], radius = 0): Measure | null {
  const step = Math.max(model.res, 0.5);
  const pts = samplesIn(poly, step, radius);
  const hs = pts.map((p) => model.above(p)).filter(Number.isFinite);
  if (hs.length < Math.min(3, pts.length)) return null;
  const gs = pts.map((p) => model.ground(p)).filter(Number.isFinite);
  return { n: hs.length, top: pct(hs, 98), median: pct(hs, 50), ground: pct(gs, 25) };
}

/** Replace estimated/OSM heights with measured ones. Returns the updated list and how many changed. */
export function measureObstacles(model: LidarModel, obstacles: Obstacle[], keep: (o: Obstacle) => boolean = () => false): { obstacles: Obstacle[]; measured: number } {
  let measured = 0;
  const out = obstacles.map((o) => {
    if (keep(o)) return o;
    if (!model.covers(o.poly[0])) return o;
    const m = measure(model, o.poly, o.radius ?? 0);
    if (!m) return o;
    measured++;
    return { ...o, height: Math.max(1, Math.round(m.top * 10) / 10), ground: Math.round(m.ground * 10) / 10, estimated: false, lidar: true } as Obstacle;
  });
  return { obstacles: out, measured };
}

/** Convex hull (monotone chain). */
export function hull(pts: XY[]): XY[] {
  const p = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const cross = (o: XY, a: XY, b: XY) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lo: XY[] = [], up: XY[] = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return [...lo.slice(0, -1), ...up.slice(0, -1)];
}

interface Blob { cells: XY[]; max: number; ground: number[] }

/** Connected groups of grid cells above a height, on a regular grid inside a box. */
function blobs(model: LidarModel, centre: XY, radius: number, step: number, minH: number, skip: (p: XY) => boolean): Blob[] {
  const n = Math.ceil((2 * radius) / step);
  const x0 = centre.x - radius, y0 = centre.y - radius;
  const hv = new Float32Array(n * n).fill(NaN);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const p = { x: x0 + (i + 0.5) * step, y: y0 + (j + 0.5) * step };
    if ((p.x - centre.x) ** 2 + (p.y - centre.y) ** 2 > radius * radius || skip(p)) continue;
    hv[j * n + i] = model.above(p);
  }
  const seen = new Uint8Array(n * n), out: Blob[] = [];
  for (let k = 0; k < n * n; k++) {
    if (seen[k] || !(hv[k] >= minH)) continue;
    const b: Blob = { cells: [], max: 0, ground: [] }, stack = [k];
    seen[k] = 1;
    while (stack.length) {
      const c = stack.pop()!, i = c % n, j = (c - i) / n;
      const p = { x: x0 + (i + 0.5) * step, y: y0 + (j + 0.5) * step };
      b.cells.push(p); b.max = Math.max(b.max, hv[c]);
      const g = model.ground(p); if (Number.isFinite(g)) b.ground.push(g);
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue;
        const q = jj * n + ii;
        if (!seen[q] && hv[q] >= minH) { seen[q] = 1; stack.push(q); }
      }
    }
    out.push(b);
  }
  return out;
}

const blobPoly = (b: Blob, step: number): XY[] => hull(b.cells.flatMap((c) => [
  { x: c.x - step / 2, y: c.y - step / 2 }, { x: c.x + step / 2, y: c.y - step / 2 },
  { x: c.x + step / 2, y: c.y + step / 2 }, { x: c.x - step / 2, y: c.y + step / 2 },
]));

/**
 * Things the map does not know about: trees, poles, cranes, unmapped sheds. Everything at least
 * `minH` tall that is not inside a known obstacle or the subject becomes an obstacle.
 */
export function extraObstacles(model: LidarModel, centre: XY, radius: number, known: XY[][], opts: { minH?: number; step?: number; max?: number } = {}): Obstacle[] {
  const step = opts.step ?? Math.max(2, model.res);
  const minH = opts.minH ?? 3;
  const near = known.filter((k) => k.length >= 3).map((k) => ({ k, b: bbox(k) }));
  const skip = (p: XY) => near.some(({ k, b }) => p.x >= b.minX - 1.5 && p.x <= b.maxX + 1.5 && p.y >= b.minY - 1.5 && p.y <= b.maxY + 1.5 && (inside(p, k) || polyDist(p, k) < 1.5));
  const found = blobs(model, centre, radius, step, minH, skip)
    .filter((b) => b.cells.length * step * step >= 2 || b.max >= minH * 2)
    .sort((a, b) => b.max - a.max)
    .slice(0, opts.max ?? 400);
  return found.map((b, i) => {
    const poly = b.cells.length >= 3 ? blobPoly(b, step) : [b.cells[0]];
    const a = poly.length >= 3 ? Math.abs(area(poly)) : step * step;
    const thin = a <= 12;
    return {
      id: `lidar${i}`, name: thin ? `Pole/mast or small tree · ${b.max.toFixed(0)} m (LiDAR)` : a < 250 ? `Tree or structure · ${b.max.toFixed(0)} m (LiDAR)` : `Unmapped structure or trees · ${b.max.toFixed(0)} m (LiDAR)`,
      kind: thin || a < 250 ? 'tree' : 'building', poly, ground: Math.round(pct(b.ground, 25) * 10) / 10,
      height: Math.round(b.max * 10) / 10, estimated: false, radius: poly.length === 1 ? step : undefined, lidar: true,
    } as Obstacle;
  });
}

export interface SubjectMeasure {
  ground: number;
  wallHeight: number;
  topHeight: number;
  tallParts: { poly: XY[]; height: number }[];
  samples: number;
}

/**
 * Measure the subject: wall height from the band just inside its outline, the very top, and
 * separate tall parts (keep, towers, spire) as their own clearance objects.
 */
export function measureSubject(model: LidarModel, poly: XY[]): SubjectMeasure | null {
  const step = Math.max(model.res, 0.5);
  const pts = samplesIn(poly, step);
  const hs = pts.map((p) => ({ p, h: model.above(p) })).filter((s) => Number.isFinite(s.h));
  if (hs.length < 6) return null;
  const band = Math.max(3, step * 2);
  const edge = hs.filter((s) => edgeDist(s.p, poly) <= band && s.h > 1.5).map((s) => s.h);
  const tall = hs.filter((s) => s.h > 1.5).map((s) => s.h);
  const wall = pct(edge.length >= 4 ? edge : tall.length ? tall : hs.map((s) => s.h), 70);
  const top = pct(hs.map((s) => s.h), 99.5);
  // Ground: a ring 2–6 m outside the outline (the base of the walls), lowest third.
  const ring: number[] = [];
  const b = bbox(poly);
  for (let y = b.minY - 6; y <= b.maxY + 6; y += step) for (let x = b.minX - 6; x <= b.maxX + 6; x += step) {
    const p = { x, y };
    if (inside(p, poly)) continue;
    const d = polyDist(p, poly);
    if (d >= 2 && d <= 6) { const g = model.ground(p); if (Number.isFinite(g)) ring.push(g); }
  }
  const inner = pts.map((p) => model.ground(p)).filter(Number.isFinite);
  const ground = pct(ring.length ? ring : inner, 33);
  const c = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
  const r = Math.hypot(b.maxX - b.minX, b.maxY - b.minY) / 2 + step;
  const parts = blobs(model, c, r, step, wall + 4, (p) => !inside(p, poly))
    .filter((bl) => bl.cells.length * step * step >= 4)
    .sort((a, b2) => b2.max - a.max)
    .slice(0, 8)
    .map((bl) => ({ poly: bl.cells.length >= 3 ? blobPoly(bl, step) : [bl.cells[0]], height: Math.round(bl.max * 10) / 10 }));
  return { ground: Math.round(ground * 10) / 10, wallHeight: Math.round(wall * 10) / 10, topHeight: Math.round(Math.max(top, wall) * 10) / 10, tallParts: parts, samples: hs.length };
}

/** Terrain grid from the bare-ground model (replaces the coarser web terrain when LiDAR exists). */
export function lidarTerrain(model: LidarModel, pts: XY[], margin: number): TerrainGrid | null {
  let step = 5;
  let grid = TerrainGrid.around(pts, margin, step);
  while (grid.nx * grid.ny > 40000) { step += 5; grid = TerrainGrid.around(pts, margin, step); }
  const vals = grid.nodes().map((n) => model.ground(n));
  const good = vals.filter(Number.isFinite);
  if (good.length < vals.length * 0.6) return null;
  const fallback = pct(good, 50);
  return grid.fill(vals.map((v) => (Number.isFinite(v) ? v : fallback)));
}

/** The 1 km tiles (PT-TM06 bounds) needed to cover a circle — for working out what to download. */
export function bboxLL(centre: LatLon, radius: number): [number, number, number, number] {
  const f = new LocalFrame(centre);
  const sw = f.toLL({ x: -radius, y: -radius }), ne = f.toLL({ x: radius, y: radius });
  return [sw.lon, sw.lat, ne.lon, ne.lat];
}
