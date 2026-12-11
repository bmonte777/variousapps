/**
 * Suggest a take-off spot when none is given: the nearest open ground around the subject, clear
 * of buildings, trees and power lines (LiDAR checks that nothing stands there when available).
 */
import { centroid, inside, polyDist, radiusFrom, type LocalFrame, type OsmFeature, type LidarModel, type XY, type LatLon } from '../../src/lib/engine';

const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];

export interface TakeoffPick { pos: LatLon; name: string; distance: number; checked: string }

export function suggestTakeoff(frame: LocalFrame, shape: XY[], feats: OsmFeature[], lidar: LidarModel | null, opts: { allowInside?: boolean } = {}): TakeoffPick {
  const c = centroid(shape);
  const R = shape.length > 1 ? radiusFrom(c, shape) : 0;
  const closedPolys = feats.filter((f) => f.closed && f.poly.length >= 3).map((f) => f.poly);
  const points = feats.filter((f) => f.poly.length === 1).map((f) => f.poly[0]);
  const lines = feats.filter((f) => !f.closed && f.poly.length >= 2 && /line|cable/.test(f.tags.power ?? f.tags.aerialway ?? ''));
  const water = feats.filter((f) => f.closed && (f.tags.natural === 'water' || f.tags.waterway)).map((f) => f.poly);

  const segDist = (p: XY, poly: XY[]) => {
    let best = Infinity;
    for (let i = 0; i < poly.length - 1; i++) {
      const a = poly[i], b = poly[i + 1];
      const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L));
      best = Math.min(best, Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)));
    }
    return best;
  };

  const open = (p: XY): boolean => {
    if (shape.length >= 3 && !opts.allowInside && (inside(p, shape) || polyDist(p, shape) < 15)) return false;
    if (closedPolys.some((poly) => inside(p, poly) || polyDist(p, poly) < 8)) return false;
    if (points.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 6)) return false;
    if (lines.some((l) => segDist(p, l.poly) < 25)) return false;
    if (water.some((poly) => inside(p, poly))) return false;
    if (lidar) {
      const probe = [p, { x: p.x + 5, y: p.y }, { x: p.x - 5, y: p.y }, { x: p.x, y: p.y + 5 }, { x: p.x, y: p.y - 5 }];
      const tall = probe.map((q) => lidar.above(q));
      if (tall.some((h) => !Number.isFinite(h) || h > 1.5)) return false;
      const g = probe.map((q) => lidar.ground(q));
      if (Math.max(...g) - Math.min(...g) > 2.5) return false; // too steep to stand and launch
    }
    return true;
  };

  const start = opts.allowInside ? 0 : R + 20;
  for (let d = start; d <= R + 160; d += 10) {
    const ring: { p: XY; brg: number }[] = [];
    const steps = d === 0 ? 1 : 24;
    for (let k = 0; k < steps; k++) {
      // Prefer the south side (sun behind you when watching the drone at midday), then around.
      const brg = (180 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 15 + 360) % 360;
      const rad = (brg * Math.PI) / 180;
      ring.push({ p: { x: c.x + d * Math.sin(rad), y: c.y + d * Math.cos(rad) }, brg });
    }
    const hit = ring.find((r) => open(r.p));
    if (hit) {
      const name = d === 0 ? 'Auto: open ground in the middle of the area' : `Auto: open ground about ${Math.round(d - R)} m ${COMPASS[Math.round(hit.brg / 45) % 8]} of the subject`;
      return { pos: frame.toLL(hit.p), name, distance: Math.round(Math.hypot(hit.p.x - c.x, hit.p.y - c.y)), checked: lidar ? 'LiDAR shows open, level ground there; buildings, trees and power lines from the map are clear.' : 'Map buildings, trees and power lines are clear (no LiDAR check: confirm on site).' };
    }
  }
  const p = { x: c.x, y: c.y - (R + 40) };
  return { pos: frame.toLL(p), name: 'Auto: south of the subject (no open spot found — check it)', distance: Math.round(R + 40), checked: 'No clearly open ground was found nearby; choose the take-off yourself.' };
}
