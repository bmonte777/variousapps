/**
 * Obstacle clearance checks. Every waypoint and every leg (including the climb out from the
 * take-off point and the return at RTH height) is tested against every mapped obstacle.
 * Heights are compared above the take-off point.
 */
import { dist, polyDist, segPolyDist } from './geo';
import type { Mission, Obstacle, Plan, PlanOptions, TakeOff, Warning, XY } from './types';

export interface Hit {
  obstacle: Obstacle;
  /** Horizontal distance to the obstacle footprint (minus canopy), metres. */
  lateral: number;
  /** Drone height minus obstacle top, metres (negative = below the top). */
  vertical: number;
  wp: number | null;
  leg: string | null;
}

/** Obstacle top above the take-off point. */
export const topAboveTakeoff = (o: Obstacle, t: TakeOff) => o.ground + o.height - t.ground;

function severity(h: Hit, o: Pick<PlanOptions, 'minClearance' | 'minLateral'>): Warning['level'] | null {
  if (h.vertical >= o.minClearance) return null;
  if (h.lateral < o.minLateral * 0.5 || (h.lateral === 0 && h.vertical < 0)) return 'danger';
  if (h.lateral < o.minLateral) return h.vertical < o.minClearance / 2 ? 'danger' : 'caution';
  if (h.lateral < o.minLateral * 2 && h.vertical < o.minClearance / 2) return 'caution';
  return null;
}

export function checkMission(m: Mission, obstacles: Obstacle[], takeoff: TakeOff, opt: PlanOptions): { worst: Map<string, { hit: Hit; level: Warning['level'] }>; ceiling: number[] } {
  const worst = new Map<string, { hit: Hit; level: Warning['level'] }>();
  const rank = { info: 0, caution: 1, danger: 2 } as const;
  const consider = (hit: Hit) => {
    const level = severity(hit, opt);
    if (!level) return;
    const prev = worst.get(hit.obstacle.id);
    if (!prev || rank[level] > rank[prev.level] || (level === prev.level && hit.vertical - hit.lateral < prev.hit.vertical - prev.hit.lateral)) {
      worst.set(hit.obstacle.id, { hit, level });
    }
  };
  for (const o of obstacles) {
    const top = topAboveTakeoff(o, takeoff);
    const r = o.radius ?? 0;
    // Waypoints
    m.wps.forEach((w, i) => consider({ obstacle: o, lateral: Math.max(0, polyDist(w, o.poly) - r), vertical: w.h - top, wp: i, leg: null }));
    // Legs between waypoints: take the lower end height along the leg (curves can dip slightly).
    for (let i = 1; i < m.wps.length; i++) {
      const a = m.wps[i - 1], b = m.wps[i];
      consider({ obstacle: o, lateral: Math.max(0, segPolyDist(a, b, o.poly) - r), vertical: Math.min(a.h, b.h) - top, wp: i, leg: `${i}→${i + 1}` });
    }
    // Climb-out: DJI Fly ("safely") climbs at take-off, then flies level to the first point.
    const first = m.wps[0];
    consider({ obstacle: o, lateral: Math.max(0, segPolyDist(takeoff.pos, first, o.poly) - r), vertical: first.h - top, wp: 0, leg: 'take-off → first point' });
    // Return home at RTH height (or the last height if higher).
    const last = m.wps[m.wps.length - 1];
    consider({ obstacle: o, lateral: Math.max(0, segPolyDist(last, takeoff.pos, o.poly) - r), vertical: Math.max(last.h, opt.rthHeight) - top, wp: m.wps.length - 1, leg: 'return home' });
  }
  const ceiling = m.wps.map((w, i) => (w.h > opt.maxHeight ? i : -1)).filter((i) => i >= 0);
  return { worst, ceiling };
}

export function clearanceWarnings(missions: Mission[], obstacles: Obstacle[], takeoff: TakeOff, opt: PlanOptions): Warning[] {
  const out: Warning[] = [];
  for (const m of missions) {
    const { worst, ceiling } = checkMission(m, obstacles, takeoff, opt);
    for (const { hit, level } of worst.values()) {
      const where = hit.leg ? `on the leg ${hit.leg}` : `at waypoint ${(hit.wp ?? 0) + 1}`;
      const v = hit.vertical >= 0 ? `${hit.vertical.toFixed(0)} m above its top` : `${(-hit.vertical).toFixed(0)} m below its top`;
      out.push({
        level, mission: m.id, wp: hit.wp ?? undefined,
        message: `${m.id}: passes ${hit.lateral.toFixed(0)} m from ${hit.obstacle.name || hit.obstacle.kind} ${where}, ${v}${hit.obstacle.estimated ? ' (its height is an estimate)' : ''}.`,
        fix: `Raise ${m.id} by ${Math.ceil(opt.minClearance - hit.vertical)} m, or enter the real height of ${hit.obstacle.name || 'this obstacle'}.`,
        action: { kind: 'raise', mission: m.id, by: Math.ceil(opt.minClearance - hit.vertical) },
      });
    }
    if (ceiling.length) out.push({ level: 'danger', mission: m.id, message: `${m.id}: ${ceiling.length} waypoint(s) above the ${opt.maxHeight} m ceiling.`, fix: 'Lower the top rings or the cap.' });
  }
  return out;
}

/** Highest obstacle top (above take-off) within `band` metres horizontally of a circle. */
export function maxTopNearRing(centre: XY, radius: number, band: number, obstacles: Obstacle[], takeoff: TakeOff): { top: number; obstacle: Obstacle | null } {
  let best = { top: -Infinity, obstacle: null as Obstacle | null };
  const samples = Math.max(36, Math.ceil((2 * Math.PI * radius) / 3));
  for (const o of obstacles) {
    const r = o.radius ?? 0;
    let near = false;
    for (let i = 0; i < samples && !near; i++) {
      const b = (i / samples) * 2 * Math.PI;
      const p = { x: centre.x + radius * Math.sin(b), y: centre.y + radius * Math.cos(b) };
      if (polyDist(p, o.poly) - r <= band) near = true;
    }
    if (near) {
      const top = topAboveTakeoff(o, takeoff);
      if (top > best.top) best = { top, obstacle: o };
    }
  }
  return best;
}

/** Highest obstacle top within `band` of a polyline. */
export function maxTopNearPath(path: XY[], band: number, obstacles: Obstacle[], takeoff: TakeOff): number {
  let top = -Infinity;
  for (const o of obstacles) {
    const r = o.radius ?? 0;
    for (let i = 1; i < path.length; i++) {
      if (segPolyDist(path[i - 1], path[i], o.poly) - r <= band) { top = Math.max(top, topAboveTakeoff(o, takeoff)); break; }
    }
  }
  return top;
}

export const planDistanceTo = (p: Plan, at: XY) => dist(p.takeoff.pos, at);
