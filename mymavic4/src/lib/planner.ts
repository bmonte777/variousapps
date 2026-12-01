/** Project → engine inputs → Plan. Keeps the fetched map data per project in memory. */
import {
  LocalFrame, autoPlan, planArea, planCorridor, centroid, inside, toObstacles, tallPartsInside, subjectCandidates, lightDay, sunBehindCameraBearing, TerrainGrid,
  type OsmFeature, type Obstacle, type Plan, type Subject, type LatLon, type XY,
} from './engine';
import { elevations, fetchOsm } from './services';
import { settings, touch, type Project } from './state.svelte';

const osmCache = new Map<string, OsmFeature[]>();
const groundCache = new Map<string, number>();

export const frameOf = (p: Project) => new LocalFrame(p.origin!);

export async function loadArea(p: Project, force = false): Promise<OsmFeature[]> {
  const key = `${p.id}:${p.origin!.lat.toFixed(5)},${p.origin!.lon.toFixed(5)}`;
  if (!force && osmCache.has(key)) return osmCache.get(key)!;
  const feats = await fetchOsm(p.origin!, frameOf(p), 280);
  osmCache.set(key, feats);
  return feats;
}
export const cachedArea = (p: Project) => (p.origin ? osmCache.get(`${p.id}:${p.origin.lat.toFixed(5)},${p.origin.lon.toFixed(5)}`) ?? null : null);

/** Candidate subject outlines around a point (best first). */
export function candidatesAt(p: Project, feats: OsmFeature[], at: LatLon) {
  return subjectCandidates(feats, frameOf(p).toXY(at));
}

/** Use an OSM outline as the subject; guesses heights from tags, finds tall parts inside it. */
export function subjectFromFeature(p: Project, f: OsmFeature, feats: OsmFeature[]) {
  const fr = frameOf(p);
  const tall = tallPartsInside(feats, f.poly, 0);
  const h = Number((f.tags.height ?? '').replace(/[^\d.]/g, '')) || 0;
  const levels = Number(f.tags['building:levels'] ?? 0);
  const wall = h ? Math.min(h, 15) : levels ? levels * 3 + 1.5 : f.tags.historic === 'castle' ? 12 : f.tags.building === 'church' ? 14 : 9;
  const top = Math.max(wall, h, ...tall.map((t) => t.height));
  p.subject = {
    name: f.name || p.title, osmId: f.id, polyLL: f.poly.map((q) => fr.toLL(q)), ground: null, wallHeight: Math.round(wall), topHeight: Math.round(top),
    courtyard: null, tallParts: tall.map((t) => ({ name: t.name, polyLL: t.poly.map((q) => fr.toLL(q)), height: Math.round(t.height) })),
  };
  if (p.title === 'New subject' && f.name) p.title = f.name;
  touch(p);
}

/** Fill in ground heights for subject and take-off (terrain data). */
export async function refreshGrounds(p: Project): Promise<string> {
  const pts: LatLon[] = [];
  if (p.subject) pts.push(polyCentroidLL(p, p.subject.polyLL));
  if (p.takeoff) pts.push(p.takeoff.pos);
  const { values, source } = await elevations(pts);
  let i = 0;
  if (p.subject) p.subject.ground = values[i++];
  if (p.takeoff) p.takeoff.ground = values[i++];
  touch(p);
  return source;
}

export function polyCentroidLL(p: Project, poly: LatLon[]): LatLon {
  const fr = frameOf(p);
  return fr.toLL(centroid(poly.map((q) => fr.toXY(q))));
}

/** Everything around the subject that the drone must clear, with its own ground height. */
export async function buildObstacles(p: Project, feats: OsmFeature[]): Promise<Obstacle[]> {
  const fr = frameOf(p);
  const subjPoly = p.subject!.polyLL.map((q) => fr.toXY(q));
  const base = toObstacles(feats.filter((f) => f.id !== p.subject!.osmId), p.subject!.ground ?? 0)
    .filter((o) => !inside(centroid(o.poly), subjPoly))
    .filter((o) => !p.overrides[o.id]?.removed)
    .map((o) => (p.overrides[o.id]?.height != null ? { ...o, height: p.overrides[o.id].height!, estimated: false } : o));
  // Per-obstacle ground from terrain (cached), so hillside towns are handled.
  const need = base.filter((o) => !groundCache.has(o.id));
  if (need.length) {
    try {
      const { values } = await elevations(need.map((o) => fr.toLL(centroid(o.poly))));
      need.forEach((o, i) => groundCache.set(o.id, values[i]));
    } catch { /* keep subject ground */ }
  }
  for (const o of base) if (groundCache.has(o.id)) o.ground = groundCache.get(o.id)!;
  const user: Obstacle[] = p.userObstacles.map((u) => ({ id: u.id, name: u.name, kind: u.kind, poly: u.polyLL.map((q) => fr.toXY(q)), ground: p.subject!.ground ?? 0, height: u.height, estimated: false, radius: u.polyLL.length === 1 ? 3 : undefined }));
  return [...base, ...user];
}

/** Ground heights on a grid around the flights (MapTiler terrain, cached tiles). Null if unavailable. */
export async function terrainAround(p: Project, pts: XY[], margin: number): Promise<TerrainGrid | null> {
  try {
    const fr = frameOf(p);
    let step = 15;
    let grid = TerrainGrid.around(pts, margin, step);
    while (grid.nx * grid.ny > 2500) { step += 5; grid = TerrainGrid.around(pts, margin, step); }
    const { values } = await elevations(grid.nodes().map((n) => fr.toLL(n)));
    return values.every((v) => Number.isFinite(v)) ? grid.fill(values) : null;
  } catch { return null; }
}

function conditions(p: Project) {
  return { tempC: p.tempC ?? null, windKmh: p.windKmh ?? null };
}

export async function makePlan(p: Project): Promise<{ plan: Plan; obstacles: Obstacle[] }> {
  const kind = p.kind ?? 'subject';
  if (!p.origin || !p.takeoff) throw new Error('Choose the place and the take-off point first.');
  const fr = frameOf(p);
  if (kind !== 'subject') {
    const shape = (p.shapeLL ?? []).map((q) => fr.toXY(q));
    if (kind === 'area' && shape.length < 3) throw new Error('Draw the area first (at least three corners).');
    if (kind === 'corridor' && shape.length < 2) throw new Error('Draw the corridor line first (at least two points).');
    if (p.takeoff.ground == null) await refreshGrounds(p);
    const feats = await loadArea(p);
    const ground = (await elevations([fr.toLL(centroid(shape))])).values[0];
    const obstacles = toObstacles(feats, ground);
    const terrain = await terrainAround(p, [...shape, fr.toXY(p.takeoff.pos)], 150);
    const inp = {
      origin: p.origin, name: p.title, shape, ground, takeoff: { pos: fr.toXY(p.takeoff.pos), ground: p.takeoff.ground!, name: p.takeoff.name },
      obstacles, terrain, sunny: p.sunny, options: { ...settings.defaults, ...p.options, ...conditions(p), cinematic: undefined } as never,
    };
    const plan = kind === 'area' ? planArea(inp, p.area ?? {}) : planCorridor(inp, p.corridor ?? {});
    return { plan, obstacles };
  }
  if (!p.subject) throw new Error('Choose the subject first.');
  if (p.subject.ground == null || p.takeoff.ground == null) await refreshGrounds(p);
  const feats = await loadArea(p);
  const obstacles = await buildObstacles(p, feats);
  const sg = p.subject.ground!;
  const subject: Subject = {
    name: p.subject.name, poly: p.subject.polyLL.map((q) => fr.toXY(q)), ground: sg, wallHeight: p.subject.wallHeight, topHeight: p.subject.topHeight,
    courtyard: p.subject.courtyard ? { centre: fr.toXY(p.subject.courtyard.centre), radius: p.subject.courtyard.radius } : null,
    tallParts: p.subject.tallParts.map((t, i) => ({ id: `tp${i}`, name: t.name, kind: 'tower', poly: t.polyLL.map((q) => fr.toXY(q)), ground: sg, height: t.height, estimated: false })),
  };
  const day = lightDay(new Date(`${p.date}T12:00:00`), p.origin.lat, p.origin.lon);
  const terrain = await terrainAround(p, [...subject.poly, fr.toXY(p.takeoff.pos)], 200);
  const plan = autoPlan({
    origin: p.origin, subject, obstacles, terrain,
    takeoff: { pos: fr.toXY(p.takeoff.pos), ground: p.takeoff.ground!, name: p.takeoff.name },
    options: { ...settings.defaults, ...p.options, ...conditions(p), cinematic: { orbit: true, reveal: true, topDown: true, revealBearing: null, ...(p.options.cinematic ?? {}) } },
    sunBehindBearing: sunBehindCameraBearing(day), sunny: p.sunny,
  });
  return { plan, obstacles };
}

/** Outline sides long enough for a façade scan, with the compass direction they face. */
export function outlineSides(p: Project): { i: number; length: number; faces: string }[] {
  if (!p.subject || !p.origin) return [];
  const fr = frameOf(p);
  const poly = p.subject.polyLL.map((q) => fr.toXY(q));
  const c = centroid(poly);
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    let nx = -(b.y - a.y) / L, ny = (b.x - a.x) / L;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    if ((c.x - mid.x) * nx + (c.y - mid.y) * ny > 0) { nx = -nx; ny = -ny; }
    const brg = ((Math.atan2(nx, ny) * 180) / Math.PI + 360) % 360;
    return { i, length: L, faces: names[Math.round(brg / 45) % 8] };
  }).filter((s) => s.length >= 6).sort((x, y) => y.length - x.length);
}
