/**
 * Splat coverage check.
 *
 * A Gaussian splat can only rebuild surfaces that the photos see clearly from several different
 * directions. This module builds a height model of the subject and its surroundings (from the DGT
 * LiDAR surface when available, otherwise from the outline, wall/tower heights and obstacles),
 * scatters sample points over the subject's walls and roofs, and counts — for each point — the
 * photos that see it: inside the frame, facing it, close enough for detail and not blocked by
 * anything in between. Points seen from at least five clearly different directions are "good",
 * two to four "thin", one or none "not seen".
 *
 * `gapFill` then proposes the fewest extra viewpoints that fix the weak zones, checked against
 * the height model for clearance, as a short extra flight.
 */
import { MAVIC4PRO } from './drone';
import { bearing, bbox, inside } from './geo';
import { CAMERA_MODES, camFor, modeForCamera, type CameraMode } from './camera';
import type { LidarModel } from './lidar';
import type { Mission, Obstacle, Subject, Waypoint, XY } from './types';

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

// ------------------------------------------------------------------ height model

/** Height model on a regular grid (metres above sea level) plus which cells belong to the subject. */
export class Scene {
  readonly maxH: number;
  constructor(
    readonly x0: number, readonly y0: number, readonly step: number, readonly nx: number, readonly ny: number,
    readonly h: Float32Array, readonly subject: Uint8Array, readonly ground: number, readonly source: 'lidar' | 'blocks',
  ) {
    let m = -Infinity;
    for (let i = 0; i < h.length; i++) if (h[i] > m) m = h[i];
    this.maxH = m;
  }
  idx(x: number, y: number): number {
    const i = Math.floor((x - this.x0) / this.step), j = Math.floor((y - this.y0) / this.step);
    return i < 0 || j < 0 || i >= this.nx || j >= this.ny ? -1 : j * this.nx + i;
  }
  /** Surface height at a point (−Infinity outside the model). */
  at(x: number, y: number): number { const k = this.idx(x, y); return k < 0 ? -Infinity : this.h[k]; }
  cell(i: number, j: number): XY { return { x: this.x0 + (i + 0.5) * this.step, y: this.y0 + (j + 0.5) * this.step }; }
}

function gridAround(pts: XY[], margin: number, step: number, cap = 160000) {
  const b = bbox(pts);
  let s = step;
  let nx = Math.ceil((b.maxX - b.minX + 2 * margin) / s), ny = Math.ceil((b.maxY - b.minY + 2 * margin) / s);
  while (nx * ny > cap) { s *= 1.25; nx = Math.ceil((b.maxX - b.minX + 2 * margin) / s); ny = Math.ceil((b.maxY - b.minY + 2 * margin) / s); }
  return { x0: b.minX - margin, y0: b.minY - margin, step: s, nx, ny };
}

/** Height model from the LiDAR surface (real roofs, battlements, towers, trees). */
export function sceneFromLidar(model: LidarModel, subjectPoly: XY[], margin = 60): Scene | null {
  const g = gridAround(subjectPoly, margin, Math.max(1, model.res));
  const h = new Float32Array(g.nx * g.ny), sub = new Uint8Array(g.nx * g.ny);
  let good = 0, gsum = 0, gn = 0;
  for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
    const p = { x: g.x0 + (i + 0.5) * g.step, y: g.y0 + (j + 0.5) * g.step };
    const s = model.surface(p);
    const k = j * g.nx + i;
    if (Number.isFinite(s)) { h[k] = s; good++; } else h[k] = NaN;
    if (inside(p, subjectPoly)) sub[k] = 1;
    else { const gr = model.ground(p); if (Number.isFinite(gr)) { gsum += gr; gn++; } }
  }
  if (good < h.length * 0.6) return null;
  const ground = gn ? gsum / gn : 0;
  for (let k = 0; k < h.length; k++) if (!Number.isFinite(h[k])) h[k] = ground;
  return new Scene(g.x0, g.y0, g.step, g.nx, g.ny, h, sub, ground, 'lidar');
}

/** Height model from the outline and heights: walls, open courtyard, tall parts, nearby obstacles. */
export function sceneFromBlocks(subject: Subject, obstacles: Obstacle[], margin = 60, step = 1): Scene {
  const g = gridAround(subject.poly, margin, step);
  const h = new Float32Array(g.nx * g.ny), sub = new Uint8Array(g.nx * g.ny);
  const base = subject.ground;
  const near = obstacles.filter((o) => o.kind !== 'subject' && o.poly.length >= 1);
  for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
    const p = { x: g.x0 + (i + 0.5) * g.step, y: g.y0 + (j + 0.5) * g.step };
    const k = j * g.nx + i;
    let z = base;
    if (inside(p, subject.poly)) {
      sub[k] = 1;
      const c = subject.courtyard;
      z = c && Math.hypot(p.x - c.centre.x, p.y - c.centre.y) < c.radius ? base : base + subject.wallHeight;
      for (const t of subject.tallParts ?? []) if ((t.poly.length >= 3 && inside(p, t.poly)) || (t.poly.length === 1 && Math.hypot(p.x - t.poly[0].x, p.y - t.poly[0].y) <= (t.radius ?? 3))) z = Math.max(z, base + t.height);
    } else {
      for (const o of near) {
        const hit = o.poly.length >= 3 ? inside(p, o.poly) : Math.hypot(p.x - o.poly[0].x, p.y - o.poly[0].y) <= (o.radius ?? 3);
        if (hit) z = Math.max(z, o.ground + o.height);
      }
    }
    h[k] = z;
  }
  return new Scene(g.x0, g.y0, g.step, g.nx, g.ny, h, sub, base, 'blocks');
}

// ------------------------------------------------------------------ surface samples

export interface Sample { x: number; y: number; z: number; nx: number; ny: number; nz: number; area: number; kind: 'wall' | 'roof' }

/**
 * Points over the subject: roof points on its top surface, wall points on every step down to a
 * lower neighbour (outer walls, courtyard walls, tower sides, roof edges), every `wallStep` metres
 * up the wall.
 */
export function surfaceSamples(scene: Scene, opts: { wallStep?: number; roofStep?: number; minStep?: number; maxSamples?: number } = {}): Sample[] {
  const wallStep = opts.wallStep ?? 1.5, minStep = opts.minStep ?? 1.5;
  const roofEvery = Math.max(1, Math.round((opts.roofStep ?? 2) / scene.step));
  const out: Sample[] = [];
  const { nx, ny, step, h, subject: sub } = scene;
  const nb: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    if (!sub[k]) continue;
    const c = scene.cell(i, j), top = h[k];
    if (i % roofEvery === 0 && j % roofEvery === 0) out.push({ x: c.x, y: c.y, z: top, nx: 0, ny: 0, nz: 1, area: (roofEvery * step) ** 2, kind: 'roof' });
    for (const [di, dj] of nb) {
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
      const low = h[jj * nx + ii];
      if (top - low < minStep) continue;
      const bx = c.x + (di * step) / 2, by = c.y + (dj * step) / 2;
      const bands = Math.max(1, Math.round((top - low) / wallStep));
      const bh = (top - low) / bands;
      for (let b = 0; b < bands; b++) out.push({ x: bx, y: by, z: low + bh * (b + 0.5), nx: di, ny: dj, nz: 0, area: step * bh, kind: 'wall' });
    }
  }
  const max = opts.maxSamples ?? 9000;
  if (out.length <= max) return out;
  const every = out.length / max;
  const thin: Sample[] = [];
  for (let f = 0; f < out.length; f += every) { const s = out[Math.floor(f)]; thin.push({ ...s, area: s.area * every }); }
  return thin;
}

// ------------------------------------------------------------------ views and visibility

export interface View { x: number; y: number; z: number; head: number; pitch: number; hfov: number; vfov: number; widthPx: number }

/** Every planned photo as a camera view (height above sea level = take-off ground + waypoint height). */
export function viewsFromMissions(missions: Mission[], takeoffGround: number): View[] {
  const out: View[] = [];
  for (const m of missions) {
    if (m.kind !== 'photo' || m.id === 'T0') continue;
    const mode: CameraMode = m.cameraMode ?? modeForCamera(m.camera);
    const c = camFor(mode);
    for (const w of m.wps) {
      if (w.act !== 'photo') continue;
      for (const p of w.shots ?? [w.pitch]) out.push({ x: w.x, y: w.y, z: takeoffGround + w.h, head: w.head, pitch: p, hfov: c.hfov, vfov: c.vfov, widthPx: CAMERA_MODES[mode].widthPx });
    }
  }
  return out;
}

/** Is the straight line from the sample to the camera clear of the height model? */
export function lineClear(scene: Scene, s: Sample, v: { x: number; y: number; z: number }): boolean {
  const ox = s.x + s.nx * 0.35, oy = s.y + s.ny * 0.35, oz = s.z + s.nz * 0.35 + 0.05;
  const dx = v.x - ox, dy = v.y - oy, dz = v.z - oz;
  const horiz = Math.hypot(dx, dy);
  const n = Math.max(1, Math.ceil(horiz / (scene.step * 0.8)));
  for (let k = 1; k < n; k++) {
    const t = k / n;
    const z = oz + dz * t;
    if (z > scene.maxH) return true;
    const ground = scene.at(ox + dx * t, oy + dy * t);
    if (ground > z + 0.25) return false;
  }
  return true;
}

export interface CoverageOptions {
  /** Ignore views coarser than this (mm per pixel). */
  maxGsdMm?: number;
  /** Two views count as different directions when at least this many degrees apart. */
  minAngleSep?: number;
  /** Ignore views more glancing than this angle from the surface's face. */
  maxIncidence?: number;
}

const MAXDIR = 10;

/** Running tally per sample: views, distinct directions, finest detail. */
export class CoverageTally {
  readonly views: Uint16Array;
  readonly angles: Uint8Array;
  readonly bestGsd: Float32Array;
  private dirs: Float32Array;
  private readonly cosSep: number;
  private readonly cosInc: number;
  readonly maxGsd: number;
  constructor(readonly scene: Scene, readonly samples: Sample[], opts: CoverageOptions = {}) {
    const n = samples.length;
    this.views = new Uint16Array(n); this.angles = new Uint8Array(n); this.bestGsd = new Float32Array(n).fill(Infinity);
    this.dirs = new Float32Array(n * MAXDIR * 3);
    this.cosSep = Math.cos(rad(opts.minAngleSep ?? 15));
    this.cosInc = Math.cos(rad(opts.maxIncidence ?? 75));
    this.maxGsd = opts.maxGsdMm ?? 40;
  }
  clone(): CoverageTally {
    const c = Object.create(CoverageTally.prototype) as CoverageTally;
    Object.assign(c, this, { views: this.views.slice(), angles: this.angles.slice(), bestGsd: this.bestGsd.slice(), dirs: this.dirs.slice() });
    return c;
  }

  /** Would view v see sample i? Returns the unit direction sample→camera and detail, or null. */
  sees(i: number, v: View): { d: [number, number, number]; gsd: number } | null {
    const s = this.samples[i];
    const dx = v.x - s.x, dy = v.y - s.y, dz = v.z - s.z;
    const r = Math.hypot(dx, dy, dz);
    if (r < 1) return null;
    const ux = dx / r, uy = dy / r, uz = dz / r;
    // Facing: the surface must face the camera, not too glancing.
    if (ux * s.nx + uy * s.ny + uz * s.nz < this.cosInc) return null;
    // Inside the frame: angles of the sample seen from the camera.
    const az = deg(Math.atan2(-dx, -dy));
    let dh = ((az - v.head + 540) % 360) - 180;
    const el = deg(Math.atan2(-dz, Math.hypot(dx, dy)));
    const dv = el - v.pitch;
    // Near straight down the heading means little: use the true angle off the optical axis.
    if (Math.abs(v.pitch) > 70) {
      const ax = Math.cos(rad(v.pitch)) * Math.sin(rad(v.head)), ay = Math.cos(rad(v.pitch)) * Math.cos(rad(v.head)), azz = Math.sin(rad(v.pitch));
      const off = deg(Math.acos(Math.max(-1, Math.min(1, -(ux * ax + uy * ay + uz * azz)))));
      if (off > Math.hypot(v.hfov, v.vfov) / 2) return null;
      dh = 0;
    } else if (Math.abs(dh) > v.hfov / 2 || Math.abs(dv) > v.vfov / 2) return null;
    const gsd = ((2 * r * Math.tan(rad(v.hfov / 2))) / v.widthPx) * 1000;
    if (gsd > this.maxGsd) return null;
    if (!lineClear(this.scene, s, v)) return null;
    return { d: [ux, uy, uz], gsd };
  }

  /** Count one direction for sample i if it differs enough from those already counted. */
  private addDir(i: number, d: [number, number, number]): boolean {
    const a = this.angles[i];
    const base = i * MAXDIR * 3;
    for (let k = 0; k < Math.min(a, MAXDIR); k++) {
      const o = base + k * 3;
      if (this.dirs[o] * d[0] + this.dirs[o + 1] * d[1] + this.dirs[o + 2] * d[2] > this.cosSep) return false;
    }
    if (a < MAXDIR) { const o = base + a * 3; this.dirs[o] = d[0]; this.dirs[o + 1] = d[1]; this.dirs[o + 2] = d[2]; }
    if (a < 255) this.angles[i] = a + 1;
    return true;
  }

  add(v: View, only?: number[]): number {
    let newly = 0;
    const idx = only ?? this.samples.map((_, i) => i);
    for (const i of idx) {
      const r = this.sees(i, v);
      if (!r) continue;
      if (this.views[i] < 65535) this.views[i]++;
      if (r.gsd < this.bestGsd[i]) this.bestGsd[i] = r.gsd;
      if (this.addDir(i, r.d)) newly++;
    }
    return newly;
  }
}

export type CovClass = 'good' | 'thin' | 'none';
export const covClass = (angles: number): CovClass => (angles >= 5 ? 'good' : angles >= 2 ? 'thin' : 'none');

export interface Zone {
  /** Where (local metres) and how high above the subject's base. */
  x: number; y: number; zMin: number; zMax: number;
  /** Direction the surface faces ('up' for roofs). */
  faces: string;
  kind: 'wall' | 'roof';
  area: number;
  worst: CovClass;
  samples: number[];
  label: string;
}

export interface CoverageResult {
  samples: Sample[];
  cls: CovClass[];
  angles: number[];
  /** Surface shares (0–1) by area. */
  good: number; thin: number; none: number;
  totalArea: number;
  zones: Zone[];
  views: number;
  source: 'lidar' | 'blocks';
}

const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const facing = (s: Sample) => (s.nz > 0.5 ? 'up' : COMPASS[Math.round(((deg(Math.atan2(s.nx, s.ny)) + 360) % 360) / 45) % 8]);

/** Group weak points into zones (8 m cells × facing), biggest first. */
export function weakZones(scene: Scene, samples: Sample[], angles: ArrayLike<number>, maxZones = 24): Zone[] {
  const groups = new Map<string, number[]>();
  samples.forEach((s, i) => {
    if (angles[i] >= 5) return;
    const key = `${Math.floor(s.x / 8)},${Math.floor(s.y / 8)},${facing(s)},${s.kind}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(i);
  });
  const zones: Zone[] = [];
  for (const idx of groups.values()) {
    const ss = idx.map((i) => samples[i]);
    const area = ss.reduce((a, s) => a + s.area, 0);
    if (area < 4) continue;
    const zMin = Math.min(...ss.map((s) => s.z)) - scene.ground, zMax = Math.max(...ss.map((s) => s.z)) - scene.ground;
    const worst: CovClass = idx.some((i) => angles[i] <= 1) ? 'none' : 'thin';
    const f = facing(ss[0]);
    const inner = ss[0].kind === 'wall' && scene.subject[scene.idx(ss[0].x + ss[0].nx * scene.step, ss[0].y + ss[0].ny * scene.step)] === 1;
    zones.push({
      x: ss.reduce((a, s) => a + s.x, 0) / ss.length, y: ss.reduce((a, s) => a + s.y, 0) / ss.length, zMin, zMax, faces: f, kind: ss[0].kind, area, worst, samples: idx,
      label: ss[0].kind === 'roof' ? `Roof / top surface, ${Math.round(area)} m²` : `${inner ? 'Inner wall' : 'Wall'} facing ${f}, ${Math.max(0, Math.round(zMin))}–${Math.round(zMax)} m up, ${Math.round(area)} m²`,
    });
  }
  return zones.sort((a, b) => (a.worst === b.worst ? b.area - a.area : a.worst === 'none' ? -1 : 1)).slice(0, maxZones);
}

export function summariseCoverage(tally: CoverageTally, nViews: number): CoverageResult {
  const { samples, scene } = tally;
  const angles = Array.from(tally.angles);
  const cls = angles.map(covClass);
  let g = 0, t = 0, n = 0, tot = 0;
  samples.forEach((s, i) => { tot += s.area; if (cls[i] === 'good') g += s.area; else if (cls[i] === 'thin') t += s.area; else n += s.area; });
  return { samples, cls, angles, good: tot ? g / tot : 0, thin: tot ? t / tot : 0, none: tot ? n / tot : 0, totalArea: tot, zones: weakZones(scene, samples, angles), views: nViews, source: scene.source };
}

/** All in one go (tests, small plans). The app feeds views in chunks to stay responsive. */
export function coverage(scene: Scene, samples: Sample[], views: View[], opts: CoverageOptions = {}): CoverageResult {
  const t = new CoverageTally(scene, samples, opts);
  for (const v of views) t.add(v);
  return summariseCoverage(t, views.length);
}

// ------------------------------------------------------------------ gap fill

export interface GapFillOptions {
  takeoff: XY;
  takeoffGround: number;
  minClearance: number;
  minLateral: number;
  maxHeight: number;
  minAgl: number;
  mode: CameraMode;
  /** Distance to the surface for the new photos, metres. */
  distance: number;
  maxPoints?: number;
}

/**
 * Fewest extra viewpoints that lift the weak zones: candidates around each zone (along its face,
 * at several heights and sideways angles), kept only where the drone has room, then picked
 * greedily by how many still-weak points each one adds a new direction to.
 */
export function gapFill(tally: CoverageTally, zones: Zone[], o: GapFillOptions): Waypoint[] {
  const scene = tally.scene;
  const c = camFor(o.mode);
  const work = tally.clone();
  const weak = new Set<number>();
  for (const z of zones) for (const i of z.samples) weak.add(i);
  const need = (i: number) => Math.max(0, 5 - work.angles[i]);
  const roomy = (x: number, y: number, z: number) => {
    if (z - o.takeoffGround > o.maxHeight || z - o.takeoffGround < 2) return false;
    const below = scene.at(x, y);
    if (Number.isFinite(below) && z - below < o.minAgl) return false;
    const r = o.minLateral, st = Math.max(scene.step, r / 4);
    for (let dy = -r; dy <= r; dy += st) for (let dx = -r; dx <= r; dx += st) {
      if (dx * dx + dy * dy > r * r) continue;
      const hgt = scene.at(x + dx, y + dy);
      if (Number.isFinite(hgt) && hgt + o.minClearance > z) return false;
    }
    return true;
  };
  type Cand = { v: View; wp: Waypoint };
  const cands: Cand[] = [];
  for (const z of zones) {
    const s = tally.samples[z.samples[Math.floor(z.samples.length / 2)]];
    const mid = { x: z.x, y: z.y, z: scene.ground + (z.zMin + z.zMax) / 2 };
    const isRoof = s.nz > 0.5;
    const baseDir = isRoof ? 0 : deg(Math.atan2(s.nx, s.ny));
    const elevs = isRoof ? [50, 70, 88] : [12, 32, 52, 70];
    const sides = isRoof ? [0, 90, 180, 270] : [-35, 0, 35];
    for (const dist of [o.distance, o.distance * 0.65, o.distance * 1.4]) for (const e of elevs) for (const a of sides) {
      const hd = rad(baseDir + a);
      const hz = dist * Math.cos(rad(e));
      const p = { x: mid.x + hz * Math.sin(hd), y: mid.y + hz * Math.cos(hd), z: mid.z + dist * Math.sin(rad(e)) };
      if (!roomy(p.x, p.y, p.z)) continue;
      const head = bearing(p, mid);
      const pitch = Math.max(-90, Math.min(20, -deg(Math.atan2(p.z - mid.z, Math.hypot(p.x - mid.x, p.y - mid.y)))));
      const v: View = { x: p.x, y: p.y, z: p.z, head, pitch, hfov: c.hfov, vfov: c.vfov, widthPx: CAMERA_MODES[o.mode].widthPx };
      cands.push({ v, wp: { x: p.x, y: p.y, h: Math.round(p.z - o.takeoffGround), pitch: Math.round(pitch), head: ((head + 540) % 360) - 180, tag: 'G', act: 'photo' } });
    }
  }
  const picked: Cand[] = [];
  const weakIdx = [...weak];
  const maxN = o.maxPoints ?? 60;
  // Pre-compute which weak samples each candidate sees (with direction), then greedy.
  const seen = cands.map((cd) => weakIdx.map((i) => (work.sees(i, cd.v) ? i : -1)).filter((i) => i >= 0));
  const used = new Uint8Array(cands.length);
  while (picked.length < maxN) {
    let best = -1, bestGain = 0;
    for (let k = 0; k < cands.length; k++) {
      if (used[k]) continue;
      let gain = 0;
      for (const i of seen[k]) if (need(i) > 0) gain += tally.samples[i].area;
      if (gain > bestGain) { bestGain = gain; best = k; }
    }
    if (best < 0 || bestGain < 6) break;
    used[best] = 1;
    work.add(cands[best].v, seen[best]);
    picked.push(cands[best]);
  }
  // Fly them in a short loop: nearest neighbour from the take-off point.
  const order: Cand[] = [];
  let cur: XY = o.takeoff;
  const left = [...picked];
  while (left.length) {
    let bi = 0, bd = Infinity;
    left.forEach((cd, i) => { const d = Math.hypot(cd.v.x - cur.x, cd.v.y - cur.y); if (d < bd) { bd = d; bi = i; } });
    const [n] = left.splice(bi, 1);
    order.push(n);
    cur = n.v;
  }
  return order.map((cd) => cd.wp);
}

/** Lens field of view for a photo from its 35 mm-equivalent focal length (EXIF). */
export function modeFromFocal(f35: number | null | undefined): CameraMode {
  if (!f35) return 'wide25';
  if (f35 > 120) return 'tele50';
  if (f35 > 45) return 'medium48';
  return 'wide25';
}

export const COVERAGE_CAMERA = MAVIC4PRO.cameras.wide;
