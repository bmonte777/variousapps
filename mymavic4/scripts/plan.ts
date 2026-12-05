/**
 * Plan from a project file, without the app: `npm run plan -- project.json out-folder`
 * (used to produce mission packs before the UI exists, and as an end-to-end check).
 *
 * project.json:
 * {
 *   "title": "Castelo de Alter do Chão",
 *   "subject": { "name": "...", "polygon": [[lat, lon], ...], "groundAsl": 272, "wallHeight": 12, "topHeight": 44,
 *                "courtyard": { "center": [lat, lon], "radius": 14 }, "tallParts": [{ "name": "Keep", "polygon": [[lat, lon]...], "height": 44 }] },
 *   "takeoff": { "lat": 39.19829, "lon": -7.65873, "groundAsl": 266, "name": "garden" },
 *   "overpassFile": "overpass.json",            // optional saved Overpass response → obstacles
 *   "obstacles": [{ "name": "mast", "kind": "tower", "polygon": [[lat, lon]], "height": 30, "groundAsl": 272 }],
 *   "options": { "detail": "high", "rthHeight": 60 },
 *   "sunBehindBearing": 232
 * }
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { LocalFrame, autoPlan, buildPack, centroid, fmtDuration, parseOverpass, toObstacles, inside, type Obstacle, type Subject } from '../src/lib/engine';

type LL = [number, number];
interface Project {
  title: string;
  subject: { name: string; polygon: LL[]; groundAsl: number; wallHeight: number; topHeight: number; courtyard?: { center: LL; radius: number }; tallParts?: { name: string; polygon: LL[]; height: number }[] };
  takeoff: { lat: number; lon: number; groundAsl: number; name?: string };
  overpassFile?: string;
  obstacles?: { name: string; kind?: Obstacle['kind']; polygon: LL[]; height: number; groundAsl?: number; estimated?: boolean }[];
  options?: Record<string, unknown>;
  sunBehindBearing?: number;
}

const [projPath, outDir = 'out'] = process.argv.slice(2);
if (!projPath) { console.error('Usage: npm run plan -- project.json [out-folder]'); process.exit(1); }
const proj: Project = JSON.parse(readFileSync(projPath, 'utf8'));
const lat0 = proj.subject.polygon.reduce((s, p) => s + p[0], 0) / proj.subject.polygon.length;
const lon0 = proj.subject.polygon.reduce((s, p) => s + p[1], 0) / proj.subject.polygon.length;
const frame = new LocalFrame({ lat: lat0, lon: lon0 });
const xy = (p: LL) => frame.toXY({ lat: p[0], lon: p[1] });
const poly = proj.subject.polygon.map(xy);
const g = proj.subject.groundAsl;

const subject: Subject = {
  name: proj.subject.name, poly, ground: g, wallHeight: proj.subject.wallHeight, topHeight: proj.subject.topHeight,
  courtyard: proj.subject.courtyard ? { centre: xy(proj.subject.courtyard.center), radius: proj.subject.courtyard.radius } : null,
  tallParts: (proj.subject.tallParts ?? []).map((t, i) => ({ id: `tp${i}`, name: t.name, kind: 'tower', poly: t.polygon.map(xy), ground: g, height: t.height, estimated: false })),
};
let obstacles: Obstacle[] = [];
if (proj.overpassFile) {
  const feats = parseOverpass(JSON.parse(readFileSync(resolve(dirname(projPath), proj.overpassFile), 'utf8')), frame);
  obstacles = toObstacles(feats, g).filter((o) => !inside(centroid(o.poly), poly));
}
obstacles.push(...(proj.obstacles ?? []).map((o, i) => ({ id: `u${i}`, name: o.name, kind: o.kind ?? 'user', poly: o.polygon.map(xy), ground: o.groundAsl ?? g, height: o.height, estimated: o.estimated ?? false, radius: o.polygon.length === 1 ? 3 : undefined })));

const plan = autoPlan({
  origin: frame.origin, subject, obstacles,
  takeoff: { pos: xy([proj.takeoff.lat, proj.takeoff.lon]), ground: proj.takeoff.groundAsl, name: proj.takeoff.name },
  options: proj.options, sunBehindBearing: proj.sunBehindBearing ?? null,
});
const { files, reports } = buildPack(plan, proj.title);
mkdirSync(outDir, { recursive: true });
for (const f of files) writeFileSync(join(outDir, f.name), f.data);
console.log(`\n${proj.title} — ${plan.missions.length} missions → ${resolve(outDir)}`);
for (const r of reports) console.log(`  ${r.id.padEnd(3)} ${r.name.padEnd(48)} ${String(r.waypoints).padStart(3)} wp  ${fmtDuration(r.timing.duration).padStart(5)}  ${r.hMin}–${r.hMax} m${r.problems.length ? '  ✗ ' + r.problems.join('; ') : ''}`);
for (const w of plan.warnings) console.log(`  [${w.level}] ${w.message}`);
