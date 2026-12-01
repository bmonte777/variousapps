/** Project → engine inputs → Plan. Keeps the fetched map data per project in memory. */
import {
  LocalFrame, autoPlan, planArea, planCorridor, centroid, inside, toObstacles, tallPartsInside, subjectCandidates, lightDay, sunBehindCameraBearing, TerrainGrid,
  measureObstacles, extraObstacles, measureSubject, lidarTerrain, radiusFrom, planPano, packMissions, clearanceWarnings, missionTiming,
  advise, exposureLine, sceneEv, sunAt, hotspotLimit, shadowLength, bestStart, flightVerdict, rowsBetween, camFor, CAMERA_MODES, MAVIC4PRO,
  type ShotKind, type LightJob,
  sceneFromLidar, sceneFromBlocks, surfaceSamples, viewsFromMissions, CoverageTally, summariseCoverage, gapFill, distanceForGsd, modeFromFocal, splitMission,
  type Scene, type CoverageResult, type View, type Mission, type PhotoInfo,
  type OsmFeature, type Obstacle, type Plan, type Subject, type LatLon, type XY, type LidarModel, type Warning,
} from './engine';
import { elevations, fetchOsm } from './services';
import { settings, touch, type Project } from './state.svelte';
import { session } from './session.svelte';
import { lidarAround, lidarReady } from './lidar';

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
/** Like loadArea, but a failure is returned instead of thrown (planning can go on with LiDAR or a drawn outline). */
export async function loadAreaSafe(p: Project, force = false): Promise<{ feats: OsmFeature[]; error: string }> {
  try { return { feats: await loadArea(p, force), error: '' }; } catch (e) { return { feats: [], error: (e as Error).message || String(e) }; }
}
function osmNote(error: string, haveLidar: boolean): Warning | null {
  if (!error) return null;
  return haveLidar
    ? { level: 'caution', message: 'OpenStreetMap buildings could not be loaded this time, so obstacles come from LiDAR only (it sees everything taller than 3 m). Plan again later to add the map data.', fix: error }
    : { level: 'danger', message: 'No obstacle data: OpenStreetMap buildings could not be loaded and LiDAR is not available. The clearance checks cannot see buildings — plan again in a few minutes, or add your DGT account in Settings.', fix: error };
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

// ---------------------------------------------------------------- LiDAR

const lidarCache = new Map<string, LidarModel | null>();

/** LiDAR model around a point for this project (cached). Null when unavailable; errors become a note. */
export async function lidarFor(p: Project, centreLL: LatLon, radius: number): Promise<{ model: LidarModel | null; note: string }> {
  const ready = lidarReady();
  if (!ready.ok) return { model: null, note: '' };
  const key = `${p.origin!.lat.toFixed(5)},${p.origin!.lon.toFixed(5)}|${centreLL.lat.toFixed(4)},${centreLL.lon.toFixed(4)}|${Math.ceil(radius / 100)}|${settings.lidarRes}`;
  if (lidarCache.has(key)) return { model: lidarCache.get(key)!, note: '' };
  const before = session.busy;
  try {
    const m = await lidarAround(centreLL, radius, p.origin!, (msg) => (session.busy = msg));
    lidarCache.set(key, m);
    return { model: m, note: m ? '' : 'No LiDAR tiles here (the DGT survey covers mainland Portugal).' };
  } catch (e) {
    return { model: null, note: `LiDAR not used: ${(e as Error).message ?? e}` };
  } finally {
    session.busy = before;
  }
}

/** Measure the subject from LiDAR and write the heights into the project (visible and editable). */
export function applySubjectLidar(p: Project, model: LidarModel): string | null {
  if (!p.subject) return null;
  const fr = frameOf(p);
  const m = measureSubject(model, p.subject.polyLL.map((q) => fr.toXY(q)));
  if (!m) return null;
  p.subject.ground = m.ground;
  p.subject.wallHeight = Math.round(m.wallHeight * 2) / 2;
  p.subject.topHeight = Math.round(m.topHeight * 2) / 2;
  p.subject.tallParts = m.tallParts.map((t, i) => ({ name: `Tall part ${i + 1} (LiDAR)`, polyLL: t.poly.map((q) => fr.toLL(q)), height: Math.round(t.height * 2) / 2 }));
  p.subject.lidar = true;
  if (p.takeoff) {
    const g = model.ground(fr.toXY(p.takeoff.pos));
    if (Number.isFinite(g)) p.takeoff.ground = Math.round(g * 10) / 10;
  }
  touch(p);
  return `walls ${p.subject.wallHeight} m, top ${p.subject.topHeight} m${m.tallParts.length ? `, ${m.tallParts.length} tall part(s)` : ''}, ground ${m.ground} m`;
}

/** Real heights for mapped obstacles plus everything unmapped (trees, poles, cranes). */
function lidarObstacles(p: Project, model: LidarModel, base: Obstacle[], centre: XY, radius: number, exclude: XY[][]): { obstacles: Obstacle[]; measured: number; added: number } {
  const keep = (o: Obstacle) => o.kind === 'user' || p.overrides[o.id]?.height != null;
  const { obstacles, measured } = measureObstacles(model, base, keep);
  const extra = extraObstacles(model, centre, Math.min(radius, 400), [...obstacles.map((o) => o.poly), ...exclude])
    .filter((o) => !p.overrides[o.id]?.removed)
    .map((o) => (p.overrides[o.id]?.height != null ? { ...o, height: p.overrides[o.id].height! } : o));
  return { obstacles: [...obstacles, ...extra], measured, added: extra.length };
}

function conditions(p: Project) {
  return { tempC: p.tempC ?? null, windKmh: p.windKmh ?? null, shutter: plannedShutter(p) };
}

/** Local date-time of the planned start (or 11:00). */
export function startDate(p: Project): Date {
  return new Date(`${p.date}T${p.startTime ?? '11:00'}:00`);
}
export function lightJob(p: Project): LightJob {
  const k = p.kind ?? 'subject';
  return k === 'area' || k === 'corridor' ? 'map' : k === 'pano' ? 'pano' : 'splat';
}
/** Sun height at the planned start. */
export function sunAtStart(p: Project) {
  const at = p.origin ?? { lat: 39.5, lon: -8 };
  return sunAt(startDate(p), at.lat, at.lon);
}
/** Fastest shutter that keeps ISO at or under 400 in the planned light (for the blur sums). */
export function plannedShutter(p: Project): number {
  const ev = sceneEv(sunAtStart(p).elevation, p.sunny ? 'clear' : 'overcast');
  const t = 16 / (2 ** ev * 4);
  return Math.max(1 / 4000, Math.min(1 / 250, t));
}
/** Suggested start for this project's job. */
export function suggestStart(p: Project, minutes = 40) {
  const at = p.origin ?? { lat: 39.5, lon: -8 };
  const cam = MAVIC4PRO.cameras.wide;
  return bestStart(new Date(`${p.date}T12:00:00`), at.lat, at.lon, lightJob(p), p.sunny, minutes, hotspotLimit(cam.hfov, cam.vfov));
}
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** After planning: chained flights, exposure notes per flight, sun and wind checks for the day. */
function finishPlan(p: Project, plan: Plan, obstacles: Obstacle[]): Plan {
  const opt = plan.options;
  const tp = { takeoff: plan.takeoff.pos, rthHeight: opt.rthHeight };
  if (opt.packFlights) {
    const r = packMissions(plan.missions, opt.maxWaypoints, opt.batteryMinutes, tp);
    if (r.merged.length) {
      plan.missions = r.missions;
      plan.warnings.push(...clearanceWarnings(plan.missions.filter((m) => r.merged.includes(m.id)), obstacles, plan.takeoff, opt));
      plan.warnings.unshift({ level: 'info', message: `Chained flights: ${r.merged.join(', ')} now fly as one battery each.` });
    }
  }
  const sun = sunAtStart(p);
  const sky = p.sunny ? 'clear' : 'overcast';
  for (const m of plan.missions) {
    if (m.id === 'T0') continue;
    const mode = m.cameraMode ?? (m.camera === 'medium' ? 'medium48' : m.camera === 'tele' ? 'tele50' : opt.cameraMode);
    const kind: ShotKind = m.kind === 'video' ? 'video' : m.id.startsWith('P') ? 'pano' : /^(A|K)/.test(m.id) ? (m.capture === 'flythrough' ? 'map-fly' : 'map-stop') : 'splat';
    const slant = m.wps.length ? Math.max(20, m.wps[0].h) : 60;
    const gsd = camFor(mode) && ((2 * slant * Math.tan(((camFor(mode).hfov / 2) * Math.PI) / 180)) / CAMERA_MODES[mode].widthPx) * 1000;
    const e = advise({ sunElevation: sun.elevation, sky, kind, mode, speed: m.speed, gsdMm: gsd, fps: settings.fps, nds: settings.nds, cpl: settings.cpl });
    m.cameraNote = exposureLine(e) + (e.notes.length ? ` ${e.notes[0]}` : '');
  }
  // Sun.
  const job = lightJob(p);
  const cam = MAVIC4PRO.cameras.wide;
  const hot = hotspotLimit(cam.hfov, cam.vfov);
  const nadir = (p.kind === 'area' && ['grid', 'oblique5', 'spiral', 'spiral3d'].includes(p.area?.pattern ?? 'crosshatch')) || (p.kind === 'corridor' && p.corridor?.oblique === false);
  const total = plan.missions.reduce((a, m) => a + missionTiming(m, tp).duration, 0) / 60 + 4 * Math.max(0, plan.missions.length - 1);
  const end = new Date(startDate(p).getTime() + total * 60_000);
  const endSun = sunAt(end, p.origin!.lat, p.origin!.lon);
  const best = suggestStart(p, total);
  if (sun.elevation <= 0) plan.warnings.unshift({ level: 'caution', message: `The sun is down at ${p.startTime ?? '11:00'}. Suggested start: ${hhmm(best.time)} — ${best.reason}.` });
  else if (nadir && p.sunny && Math.max(sun.elevation, endSun.elevation) > hot) {
    plan.warnings.unshift({ level: 'caution', message: `Hot spot: the sun reaches ${Math.max(sun.elevation, endSun.elevation).toFixed(0)}° during the flights; straight-down photos will show a washed-out spot (above ${hot.toFixed(0)}°). Suggested start: ${hhmm(best.time)} — ${best.reason}.` });
  }
  if (plan.subject.topHeight && sun.elevation > 0 && p.sunny && job !== 'map') {
    const L = shadowLength(plan.subject.topHeight, sun.elevation);
    const dir = Math.round((sun.azimuth + 180) % 360);
    plan.warnings.push({ level: 'info', message: `At ${p.startTime ?? '11:00'} the sun is ${sun.elevation.toFixed(0)}° high: the top casts a ${Number.isFinite(L) ? Math.round(L) : '—'} m shadow towards ${dir}°. ${job === 'splat' ? `Shortest shadows around ${hhmm(best.time)}.` : ''}` });
  }
  // Wind and rain for the flight window.
  if (session.hours?.length) {
    const rows = rowsBetween(session.hours, p.date, p.startTime ?? '11:00', hhmm(end));
    const v = flightVerdict(rows);
    if (v) plan.warnings.unshift({ level: v.verdict === 'good' ? 'info' : v.verdict === 'marginal' ? 'caution' : 'danger', message: `Weather ${p.startTime ?? '11:00'}–${hhmm(end)}: ${v.label} — ${v.reasons.join('; ')}.` });
  }
  return plan;
}

export async function makePlan(p: Project): Promise<{ plan: Plan; obstacles: Obstacle[] }> {
  const kind = p.kind ?? 'subject';
  if (!p.origin || !p.takeoff) throw new Error('Choose the place and the take-off point first.');
  const fr = frameOf(p);
  if (kind !== 'subject') {
    const shape = (p.shapeLL ?? []).map((q) => fr.toXY(q));
    if (kind === 'area' && shape.length < 3) throw new Error('Draw the area first (at least three corners).');
    if (kind === 'corridor' && shape.length < 2) throw new Error('Draw the corridor line first (at least two points).');
    if (kind === 'pano' && shape.length < 1) throw new Error('Click the panorama point, or draw its line (two points).');
    if (p.takeoff.ground == null) await refreshGrounds(p);
    const { feats, error: osmErr } = await loadAreaSafe(p);
    const c = centroid(shape);
    const reach = Math.max(...shape.map((q) => Math.hypot(q.x - c.x, q.y - c.y)), Math.hypot(fr.toXY(p.takeoff.pos).x - c.x, fr.toXY(p.takeoff.pos).y - c.y)) + 120;
    const lid = settings.lidarAuto ? await lidarFor(p, fr.toLL(c), Math.min(reach, 900)) : { model: null, note: '' };
    let ground = (await elevations([fr.toLL(c)])).values[0];
    let obstacles = toObstacles(feats, ground);
    let terrain: TerrainGrid | null = null;
    const notes: Warning[] = [];
    if (lid.model) {
      const g = lid.model.ground(c); if (Number.isFinite(g)) ground = g;
      const tg = lid.model.ground(fr.toXY(p.takeoff.pos)); if (Number.isFinite(tg)) p.takeoff.ground = Math.round(tg * 10) / 10;
      const r = lidarObstacles(p, lid.model, obstacles, c, Math.min(reach, 900), []);
      obstacles = r.obstacles;
      terrain = lidarTerrain(lid.model, [...shape, fr.toXY(p.takeoff.pos)], 150);
      notes.push({ level: 'info', message: `LiDAR (DGT): ${r.measured} mapped buildings measured, ${r.added} trees or unmapped structures added; ground from the 2024 survey.` });
    } else if (lid.note) notes.push({ level: 'caution', message: lid.note });
    { const n = osmNote(osmErr, !!lid.model); if (n) notes.unshift(n); }
    terrain ??= await terrainAround(p, [...shape, fr.toXY(p.takeoff.pos)], 150);
    const inp = {
      origin: p.origin, name: p.title, shape, ground, takeoff: { pos: fr.toXY(p.takeoff.pos), ground: p.takeoff.ground!, name: p.takeoff.name },
      obstacles, terrain, sunny: p.sunny, options: { ...settings.defaults, ...p.options, ...conditions(p), cinematic: undefined } as never,
    };
    const wind = { windFrom: p.windDir ?? null };
    const plan = kind === 'area' ? planArea(inp, { ...(p.area ?? {}), ...wind }) : kind === 'corridor' ? planCorridor(inp, { ...(p.corridor ?? {}), ...wind }) : planPano(inp, p.pano ?? {});
    plan.warnings.unshift(...notes);
    return { plan: finishPlan(p, plan, obstacles), obstacles };
  }
  if (!p.subject) throw new Error('Choose the subject first.');
  if (p.subject.ground == null || p.takeoff.ground == null) await refreshGrounds(p);
  const { feats, error: osmErr } = await loadAreaSafe(p);
  let obstacles = await buildObstacles(p, feats);
  const notes: Warning[] = [];
  const spoly = p.subject.polyLL.map((q) => fr.toXY(q));
  const sc = centroid(spoly);
  const reach = Math.max(260, Math.hypot(fr.toXY(p.takeoff.pos).x - sc.x, fr.toXY(p.takeoff.pos).y - sc.y) + 80, radiusFrom(sc, spoly) * 3 + 120);
  const lid = settings.lidarAuto ? await lidarFor(p, fr.toLL(sc), Math.min(reach, 700)) : { model: null, note: '' };
  let lidTerrain: TerrainGrid | null = null;
  if (lid.model) {
    const first = !p.subject.lidar ? applySubjectLidar(p, lid.model) : null;
    const tg = lid.model.ground(fr.toXY(p.takeoff.pos)); if (Number.isFinite(tg)) p.takeoff.ground = Math.round(tg * 10) / 10;
    const r = lidarObstacles(p, lid.model, obstacles.map((o) => (o.kind === 'user' ? { ...o, ground: p.subject!.ground ?? o.ground } : o)), sc, Math.min(reach, 700), [spoly]);
    obstacles = r.obstacles;
    lidTerrain = lidarTerrain(lid.model, [...spoly, fr.toXY(p.takeoff.pos)], 200);
    notes.push({ level: 'info', message: `LiDAR (DGT): ${r.measured} mapped buildings measured, ${r.added} trees or unmapped structures added${first ? `; subject measured — ${first}` : ''}.` });
  } else if (lid.note) notes.push({ level: 'caution', message: lid.note });
  { const n = osmNote(osmErr, !!lid.model); if (n) notes.unshift(n); }
  const sg = p.subject.ground!;
  const subject: Subject = {
    name: p.subject.name, poly: p.subject.polyLL.map((q) => fr.toXY(q)), ground: sg, wallHeight: p.subject.wallHeight, topHeight: p.subject.topHeight,
    courtyard: p.subject.courtyard ? { centre: fr.toXY(p.subject.courtyard.centre), radius: p.subject.courtyard.radius } : null,
    tallParts: p.subject.tallParts.map((t, i) => ({ id: `tp${i}`, name: t.name, kind: 'tower', poly: t.polyLL.map((q) => fr.toXY(q)), ground: sg, height: t.height, estimated: false })),
  };
  const day = lightDay(new Date(`${p.date}T12:00:00`), p.origin.lat, p.origin.lon);
  const terrain = lidTerrain ?? (await terrainAround(p, [...subject.poly, fr.toXY(p.takeoff.pos)], 200));
  const plan = autoPlan({
    origin: p.origin, subject, obstacles, terrain,
    takeoff: { pos: fr.toXY(p.takeoff.pos), ground: p.takeoff.ground!, name: p.takeoff.name },
    options: { ...settings.defaults, ...p.options, ...conditions(p), cinematic: { orbit: true, reveal: true, topDown: true, revealBearing: null, ...(p.options.cinematic ?? {}) } },
    sunBehindBearing: sunBehindCameraBearing(day), sunny: p.sunny,
  });
  plan.warnings.unshift(...notes);
  return { plan: finishPlan(p, plan, obstacles), obstacles };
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

// ---------------------------------------------------------------- splat coverage

export interface CoverageState { result: CoverageResult; tally: CoverageTally; scene: Scene; planCreated: string; fromPhotos: boolean }

/** Height model for the coverage check: LiDAR surface when available, else outline + heights + obstacles. */
export async function coverageScene(p: Project, plan: Plan, obstacles: Obstacle[]): Promise<Scene> {
  const fr = frameOf(p);
  const sc = centroid(plan.subject.poly);
  if (settings.lidarAuto) {
    const { model } = await lidarFor(p, fr.toLL(sc), 300);
    if (model) {
      const s = sceneFromLidar(model, plan.subject.poly, 60);
      if (s) return s;
    }
  }
  return sceneFromBlocks(plan.subject, obstacles, 60, 1);
}

const tick = () => new Promise((r) => setTimeout(r, 0));

/** Run the check on the planned photos (or on given views, e.g. the photos actually taken). */
export async function runCoverage(p: Project, plan: Plan, obstacles: Obstacle[], extra: Mission[] = [], views?: View[], onProgress?: (msg: string) => void): Promise<CoverageState> {
  const scene = await coverageScene(p, plan, obstacles);
  const samples = surfaceSamples(scene, { maxSamples: 7000 });
  const vs = views ?? viewsFromMissions([...plan.missions, ...extra], plan.takeoff.ground);
  if (!vs.length) throw new Error('No photo points to check.');
  const tally = new CoverageTally(scene, samples, { maxGsdMm: 40 });
  for (let k = 0; k < vs.length; k++) {
    tally.add(vs[k]);
    if (k % 6 === 5) { onProgress?.(`Checking coverage: photo ${k + 1} of ${vs.length}…`); await tick(); }
  }
  return { result: summariseCoverage(tally, vs.length), tally, scene, planCreated: plan.createdAt, fromPhotos: !!views };
}

/** Views from the photos actually taken (position, height above take-off, gimbal, lens). */
export function viewsFromPhotos(plan: Plan, photos: PhotoInfo[]): View[] {
  const fr = new LocalFrame(plan.origin);
  return photos.filter((ph) => ph.relAlt != null && ph.pitch != null && ph.yaw != null).map((ph) => {
    const xy = fr.toXY(ph);
    const mode = modeFromFocal(ph.focal35);
    const c = camFor(mode);
    return { x: xy.x, y: xy.y, z: plan.takeoff.ground + ph.relAlt!, head: ph.yaw!, pitch: ph.pitch!, hfov: c.hfov, vfov: c.vfov, widthPx: CAMERA_MODES[mode].widthPx };
  });
}

/** Extra flight with the fewest viewpoints that fix the weak zones. */
export function fillGaps(plan: Plan, obstacles: Obstacle[], st: CoverageState): { missions: Mission[]; warnings: Warning[] } | null {
  const opt = plan.options;
  const mode = CAMERA_MODES[opt.cameraMode]?.camera === 'wide' ? opt.cameraMode : 'wide25';
  const distance = Math.max(15, Math.min(40, distanceForGsd(mode, opt.targetGsdMm ?? 12)));
  let wps = gapFill(st.tally, st.result.zones, {
    takeoff: plan.takeoff.pos, takeoffGround: plan.takeoff.ground, minClearance: opt.minClearance, minLateral: opt.minLateral,
    maxHeight: opt.maxHeight, minAgl: opt.minAgl, mode, distance, maxPoints: Math.min(opt.maxWaypoints, 90),
  });
  if (!wps.length) return null;
  if (wps.length === 1) wps = [wps[0], { ...wps[0], x: wps[0].x + 2, act: 'none' }];
  const note = plan.missions.find((m) => m.kind === 'photo' && m.id !== 'T0')?.cameraNote ?? '';
  const g: Mission = { id: 'G', name: `Gap fill — ${wps.length} extra viewpoints for weak spots`, kind: 'photo', speed: 3, finish: 'goHome', camera: CAMERA_MODES[mode].camera, cameraMode: mode, wps, cameraNote: note, fileName: `G_Gap-fill_${wps.length}wp.kmz` };
  const missions = splitMission(g, opt.maxWaypoints, opt.batteryMinutes, { takeoff: plan.takeoff.pos, rthHeight: opt.rthHeight });
  const warnings = clearanceWarnings(missions, obstacles, plan.takeoff, opt);
  return { missions, warnings };
}
