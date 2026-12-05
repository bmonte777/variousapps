/**
 * More capture patterns: façade scan, area grids (grid, crosshatch, oblique 4/5), corridors and
 * cinematic recipes. Heights here are take-off-relative unless a `hAt` function is given
 * (terrain following: returns the take-off-relative height for a point).
 */
import { MAVIC4PRO, type CameraSpec } from './drone';
import { bearing, centroid, dist, inside, polar, polyDist, rad } from './geo';
import type { Waypoint, XY } from './types';

export interface Footprint { across: number; along: number }

/** Ground footprint of one photo at slant distance d. */
export function footprint(cam: CameraSpec, d: number): Footprint {
  return { across: 2 * d * Math.tan(rad(cam.hfov / 2)), along: 2 * d * Math.tan(rad(cam.vfov / 2)) };
}

// ---------------------------------------------------------------- façade
export interface FacadeSpec {
  a: XY; b: XY;
  /** Point inside the building (to know which side is outside). */
  inside: XY;
  standoff: number;
  /** Lowest and highest row centre heights (take-off relative). */
  hLow: number; hHigh: number;
  overlapH?: number; overlapV?: number;
  pitch?: number;
  tag?: string;
  cam?: CameraSpec;
}

/** Serpentine rows parallel to a wall, camera square on to it. */
export function facadeScan(s: FacadeSpec): Waypoint[] {
  const cam = s.cam ?? MAVIC4PRO.cameras.wide;
  const fp = footprint(cam, s.standoff);
  const stepH = fp.across * (1 - (s.overlapH ?? 0.75));
  const stepV = fp.along * (1 - (s.overlapV ?? 0.65));
  const L = dist(s.a, s.b);
  const ux = (s.b.x - s.a.x) / L, uy = (s.b.y - s.a.y) / L;
  let nx = -uy, ny = ux; // a normal
  const mid = { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 };
  if ((s.inside.x - mid.x) * nx + (s.inside.y - mid.y) * ny > 0) { nx = -nx; ny = -ny; } // point outward
  const ext = fp.across / 2;
  const cols = Math.max(2, Math.ceil((L + 2 * ext - fp.across) / stepH) + 1);
  const span = (cols - 1) * stepH;
  const rows = Math.max(1, Math.ceil((s.hHigh - s.hLow) / stepV) + 1);
  const face = bearing({ x: 0, y: 0 }, { x: -nx, y: -ny });
  const out: Waypoint[] = [];
  for (let r = 0; r < rows; r++) {
    const h = rows === 1 ? s.hLow : s.hLow + ((s.hHigh - s.hLow) * r) / (rows - 1);
    for (let c0 = 0; c0 < cols; c0++) {
      const c = r % 2 === 0 ? c0 : cols - 1 - c0;
      const t = -((span - L) / 2) + c * stepH;
      out.push({ x: s.a.x + ux * t + nx * s.standoff, y: s.a.y + uy * t + ny * s.standoff, h: Math.round(h), pitch: s.pitch ?? 0, head: face, tag: s.tag ?? 'F', act: 'photo' });
    }
  }
  return out;
}

// ---------------------------------------------------------------- area grids
export interface GridSpec {
  poly: XY[];
  /** Height above ground (used with hAt) or above take-off. */
  h: number;
  /** Line direction, compass degrees (default: longest edge). */
  direction?: number;
  pitch?: number;
  /** Fixed camera heading (oblique passes); default = along the flight line. */
  lookHeading?: number;
  overlapFront?: number;
  overlapSide?: number;
  tag?: string;
  hAt?: (p: XY, agl: number) => number;
  cam?: CameraSpec;
}

export function longestEdgeBearing(poly: XY[]): number {
  let best = 0, b = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const d = dist(p, q);
    if (d > best) { best = d; b = bearing(p, q); }
  }
  return b;
}

/** Shift a polygon by an offset (used to keep oblique footprints over the area). */
export const shiftPoly = (poly: XY[], dx: number, dy: number) => poly.map((p) => ({ x: p.x + dx, y: p.y + dy }));

/** Lawn-mower lines over a polygon, one waypoint per photo, serpentine order. */
export function areaGrid(s: GridSpec): Waypoint[] {
  const cam = s.cam ?? MAVIC4PRO.cameras.wide;
  const pitch = s.pitch ?? -90;
  const slant = s.h / Math.sin(rad(Math.max(20, Math.abs(pitch))));
  const fp = footprint(cam, slant);
  const front = fp.along * (1 - (s.overlapFront ?? 0.8));
  const side = fp.across * (1 - (s.overlapSide ?? 0.7));
  const dir = s.direction ?? longestEdgeBearing(s.poly);
  const th = rad(dir);
  // Rotate so flight lines run along +u.
  const toUV = (p: XY) => ({ u: p.x * Math.sin(th) + p.y * Math.cos(th), v: p.x * Math.cos(th) - p.y * Math.sin(th) });
  const fromUV = (u: number, v: number): XY => ({ x: u * Math.sin(th) + v * Math.cos(th), y: u * Math.cos(th) - v * Math.sin(th) });
  const uv = s.poly.map(toUV);
  const vMin = Math.min(...uv.map((q) => q.v)), vMax = Math.max(...uv.map((q) => q.v));
  const out: Waypoint[] = [];
  let line = 0;
  for (let v = vMin + side / 2; v <= vMax - side / 2 + side * 0.5 + 1e-6; v += side, line++) {
    const xs: number[] = [];
    for (let i = 0; i < uv.length; i++) {
      const a = uv[i], b = uv[(i + 1) % uv.length];
      if ((a.v <= v && b.v > v) || (b.v <= v && a.v > v)) xs.push(a.u + ((v - a.v) / (b.v - a.v)) * (b.u - a.u));
    }
    if (xs.length < 2) continue;
    const u0 = Math.min(...xs) - front / 2, u1 = Math.max(...xs) + front / 2;
    const n = Math.max(1, Math.ceil((u1 - u0) / front));
    const pts: XY[] = [];
    for (let k = 0; k <= n; k++) pts.push(fromUV(u0 + ((u1 - u0) * k) / n, v));
    if (line % 2 === 1) pts.reverse();
    const head = s.lookHeading ?? bearing(pts[0], pts[pts.length - 1]);
    for (const p of pts) {
      const h = s.hAt ? s.hAt(p, s.h) : s.h;
      out.push({ x: p.x, y: p.y, h: Math.round(h), pitch, head, tag: `${s.tag ?? 'G'}${line + 1}`, act: 'photo' });
    }
  }
  return out;
}

export type AreaPattern = 'grid' | 'crosshatch' | 'oblique4' | 'oblique5' | 'spiral' | 'spiral3d';

/** Grid, crosshatch (two perpendicular passes) or oblique 4/5 (four looking directions ± a nadir pass). */
export function areaPattern(pattern: AreaPattern, base: GridSpec, obliquePitch = -45): Waypoint[][] {
  const dir = base.direction ?? longestEdgeBearing(base.poly);
  if (pattern === 'grid') return [areaGrid({ ...base, direction: dir, tag: 'G' })];
  if (pattern === 'spiral') return [spiralPass({ ...base, tag: 'SP' })];
  if (pattern === 'spiral3d') {
    const off = base.h / Math.tan(rad(Math.abs(obliquePitch)));
    const out = [spiralPass({ ...base, tag: 'SP' })];
    ['N', 'E', 'S', 'W'].forEach((t, i) => {
      const look = dir + i * 90;
      const back = polar({ x: 0, y: 0 }, off, look + 180);
      out.push(spiralPass({ ...base, poly: shiftPoly(base.poly, back.x, back.y), pitch: obliquePitch, lookHeading: ((look + 540) % 360) - 180, tag: `S${t}` }));
    });
    return out;
  }
  if (pattern === 'crosshatch') {
    const p = base.pitch ?? -60;
    return [areaGrid({ ...base, direction: dir, pitch: p, tag: 'X' }), areaGrid({ ...base, direction: dir + 90, pitch: p, tag: 'Y' })];
  }
  const passes: Waypoint[][] = [];
  const offset = base.h / Math.tan(rad(Math.abs(obliquePitch)));
  ['N', 'E', 'S', 'W'].forEach((t, i) => {
    const look = dir + i * 90;
    const back = polar({ x: 0, y: 0 }, offset, look + 180);
    passes.push(areaGrid({ ...base, poly: shiftPoly(base.poly, back.x, back.y), direction: dir, pitch: obliquePitch, lookHeading: ((look + 540) % 360) - 180, tag: `O${t}` }));
  });
  if (pattern === 'oblique5') passes.push(areaGrid({ ...base, direction: dir, pitch: -90, tag: 'G' }));
  return passes;
}

/**
 * Spiral from the outside in (Archimedean), line spacing from the side overlap, photo spacing from
 * the front overlap; points are kept inside the area. Good for round sites and quarries; smoother
 * for the drone than a lawn-mower grid.
 */
export function spiralPass(s: GridSpec): Waypoint[] {
  const cam = s.cam ?? MAVIC4PRO.cameras.wide;
  const pitch = s.pitch ?? -90;
  const slant = s.h / Math.sin(rad(Math.max(20, Math.abs(pitch))));
  const fp = footprint(cam, slant);
  const front = fp.along * (1 - (s.overlapFront ?? 0.8));
  const side = fp.across * (1 - (s.overlapSide ?? 0.7));
  const c = centroid(s.poly);
  const rMax = Math.max(...s.poly.map((p) => Math.hypot(p.x - c.x, p.y - c.y))) + side / 2;
  const out: Waypoint[] = [];
  let th = 0;
  const keep = (p: XY) => inside(p, s.poly) || polyDist(p, s.poly) < side / 2;
  for (let guard = 0; guard < 20000; guard++) {
    const r = rMax - (side * th) / (2 * Math.PI);
    if (r < side / 3) break;
    const p = { x: c.x + r * Math.sin(th), y: c.y + r * Math.cos(th) };
    // Tangent direction (clockwise as θ grows, radius shrinking).
    const dth = 0.01, r2 = rMax - (side * (th + dth)) / (2 * Math.PI);
    const q = { x: c.x + r2 * Math.sin(th + dth), y: c.y + r2 * Math.cos(th + dth) };
    if (keep(p)) {
      const head = s.lookHeading ?? bearing(p, q);
      out.push({ x: p.x, y: p.y, h: Math.round(s.hAt ? s.hAt(p, s.h) : s.h), pitch, head: ((head + 540) % 360) - 180, tag: s.tag ?? 'SP', act: 'photo' });
    }
    th += front / Math.max(r, 1);
  }
  return out;
}

// ---------------------------------------------------------------- corridor
export interface CorridorSpec {
  line: XY[];
  width: number;
  h: number;
  /** Nadir (−90) or oblique looking at the centre line (e.g. −45). */
  pitch?: number;
  overlapFront?: number;
  overlapSide?: number;
  hAt?: (p: XY, agl: number) => number;
  cam?: CameraSpec;
}

function offsetLine(line: XY[], d: number): XY[] {
  return line.map((p, i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
    const L = dist(a, b) || 1;
    return { x: p.x + (-(b.y - a.y) / L) * d, y: p.y + ((b.x - a.x) / L) * d };
  });
}

function closestOn(line: XY[], p: XY): XY {
  let best = line[0], bd = Infinity;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L)) : 0;
    const q = { x: a.x + t * dx, y: a.y + t * dy }, d = dist(p, q);
    if (d < bd) { bd = d; best = q; }
  }
  return best;
}

function resample(line: XY[], step: number): XY[] {
  const out: XY[] = [line[0]];
  let carry = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], L = dist(a, b);
    let t = step - carry;
    while (t <= L) { out.push({ x: a.x + ((b.x - a.x) * t) / L, y: a.y + ((b.y - a.y) * t) / L }); t += step; }
    carry = L - (t - step);
  }
  const last = line[line.length - 1];
  if (dist(out[out.length - 1], last) > step * 0.3) out.push(last);
  return out;
}

/** Parallel passes along a line (bridges, walls, coastline). Oblique passes look in at the centre line. */
export function corridor(s: CorridorSpec): Waypoint[][] {
  const cam = s.cam ?? MAVIC4PRO.cameras.wide;
  const pitch = s.pitch ?? -90;
  const oblique = pitch > -80;
  const slant = s.h / Math.sin(rad(Math.max(20, Math.abs(pitch))));
  const fp = footprint(cam, slant);
  const front = fp.along * (1 - (s.overlapFront ?? 0.8));
  const side = fp.across * (1 - (s.overlapSide ?? 0.7));
  const passes: Waypoint[][] = [];
  const offsets: number[] = [];
  if (oblique) {
    const out = s.width / 2 + s.h / Math.tan(rad(Math.abs(pitch)));
    offsets.push(out, -out);
  } else {
    const n = Math.max(1, Math.ceil(s.width / side));
    for (let k = 0; k < n; k++) offsets.push(-((n - 1) * side) / 2 + k * side);
  }
  offsets.forEach((o, k) => {
    let pts = resample(offsetLine(s.line, o), front);
    if (k % 2 === 1) pts = pts.reverse();
    const wps: Waypoint[] = pts.map((p, i) => {
      const next = pts[Math.min(pts.length - 1, i + 1)], prev = pts[Math.max(0, i - 1)];
      const along = bearing(prev, next);
      const head = oblique ? bearing(p, closestOn(s.line, p)) : along;
      return { x: p.x, y: p.y, h: Math.round(s.hAt ? s.hAt(p, s.h) : s.h), pitch, head: ((head + 540) % 360) - 180, tag: `K${k + 1}`, act: 'photo' as const };
    });
    passes.push(wps);
  });
  return passes;
}

// ---------------------------------------------------------------- cinematic recipes
export interface RecipeCtx { C: XY; Rs: number; aimH: number; bearing: number; toTk: (hs: number) => number; minHs: (path: XY[]) => number; ceilingHs: number }

const look = (p: XY, C: XY, hs: number, aimH: number) => ({ head: bearing(p, C), pitch: -Math.min(89, Math.round((Math.atan2(hs - aimH, Math.max(1, dist(p, C))) * 180) / Math.PI)) });

function build(tag: string, pts: { p: XY; hs: number }[], ctx: RecipeCtx, headOverride?: number): Waypoint[] {
  const req = ctx.minHs(pts.map((q) => q.p));
  return pts.map(({ p, hs }) => {
    const h = Math.min(ctx.ceilingHs, Math.max(hs, req));
    const l = look(p, ctx.C, h, ctx.aimH);
    return { x: p.x, y: p.y, h: ctx.toTk(h), pitch: l.pitch, head: headOverride ?? l.head, tag, act: 'video' as const };
  });
}

/** Straight push towards the subject at a gentle height. */
export function pushIn(ctx: RecipeCtx): Waypoint[] {
  const h = ctx.aimH + (ctx.Rs + 60) * Math.tan(rad(14));
  return build('PI', [ctx.Rs + 130, ctx.Rs + 80, ctx.Rs + 35].map((r) => ({ p: polar(ctx.C, r, ctx.bearing), hs: h })), ctx);
}
/** Pull back and up, revealing the setting. */
export function pullOut(ctx: RecipeCtx): Waypoint[] {
  return build('PO', [[ctx.Rs + 30, 0.6], [ctx.Rs + 90, 0.9], [ctx.Rs + 170, 1.2]].map(([r, k]) => ({ p: polar(ctx.C, r, ctx.bearing), hs: ctx.aimH + r * Math.tan(rad(12)) * k + 6 })), ctx);
}
/** Sideways slide past the subject, camera heading fixed. */
export function truck(ctx: RecipeCtx): Waypoint[] {
  const d = ctx.Rs + 60, base = polar(ctx.C, d, ctx.bearing);
  const side = (s: number) => polar(base, s, ctx.bearing + 90);
  const hs = ctx.aimH + d * Math.tan(rad(12));
  return build('TR', [-70, 0, 70].map((s) => ({ p: side(s), hs })), ctx, bearing(base, ctx.C));
}
/** Vertical rise with the camera tilting down (crane / jib). */
export function crane(ctx: RecipeCtx): Waypoint[] {
  const p = polar(ctx.C, ctx.Rs + 40, ctx.bearing), p2 = polar(ctx.C, ctx.Rs + 43, ctx.bearing);
  return build('CR', [{ p, hs: ctx.aimH + 4 }, { p: p2, hs: ctx.aimH + 60 }], ctx);
}
/** 90° partial orbit, slow and low. */
export function arc(ctx: RecipeCtx): Waypoint[] {
  const r = ctx.Rs + 45, hs = ctx.aimH + r * Math.tan(rad(15));
  return build('AR', Array.from({ length: 7 }, (_, i) => ({ p: polar(ctx.C, r, ctx.bearing - 45 + i * 15), hs })), ctx);
}
