import { describe, expect, it } from 'vitest';
import {
  LocalFrame, autoPlan, batteryBudget, splitMission, resumeMission, facadeScan, areaGrid, areaPattern, corridor, TerrainGrid, aglWarnings,
  planArea, planCorridor, matchPhotos, reflyMission, photoFromExif, summaryText, buildPack, validateKmz, missionKmz, bearing, dist, segDist,
  type Obstacle, type Subject, type XY,
} from '../src/lib/engine';
import { ALTER, alterFeatures, alterObstacles } from './helpers';

function alterInput(options: Record<string, unknown> = {}) {
  const frame = new LocalFrame(ALTER.origin);
  const feats = alterFeatures();
  const castle = feats.find((f) => f.cls === 'castle')!;
  const keep = feats.find((f) => f.name.startsWith('Torre de Menagem'))!;
  const keepObs: Obstacle = { id: 'keep', name: 'Torre de Menagem', kind: 'tower', poly: keep.poly, ground: 272, height: 44, estimated: false };
  const subject: Subject = { name: 'Castle', poly: castle.poly, ground: 272, wallHeight: 12, topHeight: 44, courtyard: { centre: { x: 6, y: 1 }, radius: 14 }, tallParts: [keepObs] };
  return { origin: ALTER.origin, subject, takeoff: { pos: frame.toXY(ALTER.takeoffLL), ground: 266 }, obstacles: alterObstacles(272), options: { rthHeight: 67, ...options }, sunBehindBearing: 232 };
}
const valid = (plan: ReturnType<typeof autoPlan>) => plan.missions.every((m) => validateKmz(missionKmz(plan, m)).length === 0);

describe('battery budget', () => {
  it('shrinks with cold and wind', () => {
    expect(batteryBudget(26, null, null).minutes).toBe(26);
    const b = batteryBudget(26, 5, 25);
    expect(b.minutes).toBeCloseTo(26 * 0.85 * 0.85, 1);
    expect(b.reason).toContain('5 °C');
  });
  it('a cold windy day splits the splat flight', () => {
    const calm = autoPlan(alterInput());
    const cold = autoPlan(alterInput({ tempC: -2, windKmh: 35 }));
    expect(calm.missions.filter((m) => m.id.startsWith('S'))).toHaveLength(1);
    expect(cold.missions.filter((m) => m.id.startsWith('S')).length).toBeGreaterThan(1);
    expect(valid(cold)).toBe(true);
  });
});

describe('splitting and resume', () => {
  const plan = autoPlan(alterInput());
  const S = plan.missions.find((m) => m.id === 'S')!;
  it('splits any mission by battery without losing points', () => {
    const parts = splitMission(S, 200, 8, { takeoff: plan.takeoff.pos, rthHeight: 67 });
    expect(parts.length).toBeGreaterThan(2);
    expect(parts.reduce((s, m) => s + m.wps.length, 0)).toBe(S.wps.length);
    expect(parts.every((m) => m.wps.length >= 2)).toBe(true);
    expect(parts[1].fileName).toMatch(/^S2_/);
  });
  it('makes a resume file from any point', () => {
    const r = resumeMission(S, 100);
    expect(r.wps).toHaveLength(S.wps.length - 100);
    expect(r.wps[0]).toEqual(S.wps[100]);
    expect(r.id).toBe('Sr101');
    expect(validateKmz(missionKmz(plan, r))).toEqual([]);
    expect(() => resumeMission(S, 0)).toThrow();
  });
});

describe('façade scan', () => {
  const a = { x: 0, y: 0 }, b = { x: 35, y: 0 };
  const wps = facadeScan({ a, b, inside: { x: 17, y: -20 }, standoff: 15, hLow: 6, hHigh: 20 });
  it('rows parallel to the wall, square on to it, at the stand-off distance', () => {
    for (const w of wps) {
      expect(segDist(w, { x: -100, y: 0 }, { x: 100, y: 0 })).toBeCloseTo(15, 5);
      expect(w.y).toBeGreaterThan(0); // outside the building
      expect(Math.abs(((w.head - 180 + 540) % 360) - 180)).toBeLessThan(0.01); // facing south, at the wall
    }
    expect(new Set(wps.map((w) => w.h)).size).toBeGreaterThan(1);
  });
  it('adds a façade mission to the castle plan', () => {
    const poly = alterInput().subject.poly;
    const longest = poly.map((p, i) => ({ i, d: dist(p, poly[(i + 1) % poly.length]) })).sort((x, y) => y.d - x.d).slice(0, 2).map((e) => e.i);
    const plan = autoPlan(alterInput({ facadeEdges: longest }));
    const F = plan.missions.filter((m) => m.id.startsWith('F'));
    expect(F.length).toBeGreaterThan(0);
    expect(new Set(F.flatMap((m) => m.wps.map((w) => w.tag))).size).toBe(2);
    expect(valid(plan)).toBe(true);
  });
});

describe('area and corridor patterns', () => {
  const rect: XY[] = [{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 100 }, { x: 0, y: 100 }];
  it('grid covers the rectangle with serpentine lines', () => {
    const g = areaGrid({ poly: rect, h: 60 });
    const lines = new Set(g.map((w) => w.tag));
    expect(lines.size).toBeGreaterThan(2);
    for (const w of g) { expect(w.x).toBeGreaterThan(-20); expect(w.x).toBeLessThan(220); expect(w.pitch).toBe(-90); }
  });
  it('crosshatch flies two perpendicular passes; oblique flies four looking directions', () => {
    const x = areaPattern('crosshatch', { poly: rect, h: 60 });
    expect(x).toHaveLength(2);
    const o = areaPattern('oblique4', { poly: rect, h: 60 });
    expect(o).toHaveLength(4);
    const heads = o.map((p) => Math.round(p[0].head));
    const diffs = heads.slice(1).map((h, i) => Math.abs(((h - heads[i] + 540) % 360) - 180));
    expect(diffs.every((d) => d === 90)).toBe(true);
    expect(areaPattern('oblique5', { poly: rect, h: 60 })).toHaveLength(5);
  });
  it('oblique corridor passes look at the centre line', () => {
    const line = [{ x: 0, y: 0 }, { x: 400, y: 50 }];
    const passes = corridor({ line, width: 30, h: 50, pitch: -45 });
    expect(passes).toHaveLength(2);
    for (const p of passes) for (const w of p.slice(1, -1)) {
      const lineB = bearing(line[0], line[1]);
      const perp = Math.abs(((w.head - lineB + 540) % 360) - 180);
      expect(Math.abs(perp - 90)).toBeLessThan(1);
    }
  });
  it('plans an area with terrain following and splits it by battery', () => {
    const frame = new LocalFrame(ALTER.origin);
    const grid = TerrainGrid.around(rect, 80, 20);
    grid.fill(grid.nodes().map((n) => 270 + n.x * 0.1)); // ground rises 10 m per 100 m eastwards
    const plan = planArea({ origin: ALTER.origin, name: 'Field', shape: rect, ground: 270, takeoff: { pos: { x: -30, y: 50 }, ground: 267 }, obstacles: [], terrain: grid }, { pattern: 'crosshatch', agl: 50 });
    const A = plan.missions.filter((m) => m.id.startsWith('A'));
    expect(A.length).toBeGreaterThanOrEqual(1);
    const pts = A.flatMap((m) => m.wps);
    const east = pts.filter((w) => w.x > 180), west = pts.filter((w) => w.x < 20);
    expect(Math.min(...east.map((w) => w.h))).toBeGreaterThan(Math.max(...west.map((w) => w.h)) + 10);
    expect(buildPack(plan, 'Field').reports.every((r) => r.problems.length === 0 && r.waypoints <= 200)).toBe(true);
    void frame;
  });
  it('plans a bridge corridor', () => {
    const plan = planCorridor({ origin: ALTER.origin, name: 'Bridge', shape: [{ x: 0, y: 0 }, { x: 600, y: 0 }], ground: 0, takeoff: { pos: { x: -40, y: -30 }, ground: 2 }, obstacles: [] }, { width: 30, agl: 70 });
    expect(plan.missions.some((m) => m.id.startsWith('K'))).toBe(true);
    expect(buildPack(plan, 'Bridge').reports.every((r) => r.problems.length === 0)).toBe(true);
  });
});

describe('terrain check', () => {
  it('warns with a one-click raise when the ground rises under a flight', () => {
    const plan = autoPlan(alterInput());
    const grid = TerrainGrid.around(plan.missions.flatMap((m) => m.wps), 40, 15);
    grid.fill(grid.nodes().map((n) => (n.y > 30 ? 300 : 270))); // a 30 m rise just north of the castle
    const w = aglWarnings(plan.missions, grid, plan.takeoff, 10);
    const s = w.find((x) => x.mission === 'S');
    expect(s?.action?.kind).toBe('raise');
  });
});

describe('cinematic recipes and one-click raise', () => {
  it('builds push-in, pull-out, truck, crane and arc', () => {
    const plan = autoPlan(alterInput({ cinematic: { pushIn: true, pullOut: true, truck: true, crane: true, arc: true } }));
    for (const id of ['C4', 'C5', 'C6', 'C7', 'C8']) expect(plan.missions.some((m) => m.id === id)).toBe(true);
    expect(valid(plan)).toBe(true);
    expect(plan.warnings.filter((w) => w.level === 'danger')).toEqual([]);
    const c7 = plan.missions.find((m) => m.id === 'C7')!;
    expect(c7.wps[1].h).toBeGreaterThan(c7.wps[0].h + 30);
  });
  it('extra height lifts the whole mission', () => {
    const base = autoPlan(alterInput()).missions.find((m) => m.id === 'S')!;
    const up = autoPlan(alterInput({ extraHeight: { S: 5 } })).missions.find((m) => m.id === 'S')!;
    expect(up.wps[0].h).toBe(base.wps[0].h + 5);
  });
  it('clearance warnings carry a raise action', () => {
    const inp = alterInput({ minClearance: 40 });
    const plan = autoPlan(inp);
    expect(plan.warnings.some((w) => w.action?.kind === 'raise')).toBe(true);
  });
});

describe('photo gap check', () => {
  const plan = autoPlan(alterInput());
  const S = plan.missions.find((m) => m.id === 'S')!;
  const frame = new LocalFrame(plan.origin);
  it('finds the missed points and builds a re-fly mission', () => {
    const skip = new Set([10, 11, 12, 80, 140]);
    const photos = S.wps.map((w, i) => ({ w, i })).filter(({ i }) => !skip.has(i)).map(({ w, i }) => {
      const ll = frame.toLL({ x: w.x + 1.2, y: w.y - 0.8 });
      return { name: `DJI_${String(i).padStart(4, '0')}.JPG`, lat: ll.lat, lon: ll.lon, relAlt: w.h + 0.6, pitch: w.pitch, yaw: w.head + 3 };
    });
    const r = matchPhotos(S, photos, frame);
    expect(r.matched).toBe(S.wps.length - 5);
    expect(r.missing.map((m) => m.index)).toEqual([10, 11, 12, 80, 140]);
    const fix = reflyMission(S, r)!;
    expect(fix.wps).toHaveLength(5);
    expect(validateKmz(missionKmz(plan, fix))).toEqual([]);
  });
  it('reads DJI photo metadata', () => {
    const p = photoFromExif('a.jpg', { latitude: 39.1, longitude: -7.6, RelativeAltitude: '+34.20', GimbalPitchDegree: '-32.0', GimbalYawDegree: '12.3' });
    expect(p).toEqual({ name: 'a.jpg', lat: 39.1, lon: -7.6, relAlt: 34.2, pitch: -32, yaw: 12.3, time: undefined });
  });
});

describe('summary', () => {
  it('lists take-off, missions and camera settings', () => {
    const plan = autoPlan(alterInput());
    const { reports } = buildPack(plan, 'Castle');
    const txt = summaryText(plan, reports, 'Castle', new LocalFrame(plan.origin));
    expect(txt).toContain('TAKE-OFF');
    expect(txt).toContain('CAMERA SETTINGS');
    expect(txt).toContain('S_Splat');
    void dist;
  });
});

describe('Overpass query and answers', () => {
  it('clips geometry to a box and survives clipped (null) points and time-out remarks', async () => {
    const { overpassQuery, parseOverpass, overpassProblem, LocalFrame } = await import('../src/lib/engine');
    const q = overpassQuery({ lat: 38.69, lon: -9.177 }, 280);
    expect(q).toMatch(/out tags geom\(38\.68\d+,-9\.18\d+,38\.69\d+,-9\.17\d+\);$/);
    const fr = new LocalFrame({ lat: 38.69, lon: -9.177 });
    const feats = parseOverpass({ elements: [{ type: 'way', id: 1, tags: { building: 'yes' }, geometry: [{ lat: 38.69, lon: -9.177 }, null as never, { lat: 38.6901, lon: -9.1769 }, { lat: 38.6902, lon: -9.177 }] }] }, fr);
    expect(feats[0].poly.length).toBe(3);
    expect(overpassProblem({ remark: 'runtime error: Query timed out in "query" at line 1 after 51 seconds.', elements: [] })).toMatch(/timed out/);
    expect(overpassProblem({ elements: [{}] })).toBeNull();
  });
});
