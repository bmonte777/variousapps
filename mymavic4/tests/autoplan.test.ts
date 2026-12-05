import { describe, expect, it } from 'vitest';
import { LocalFrame, autoPlan, buildPack, centroid, dist, validateKmz, type Subject, type Obstacle } from '../src/lib/engine';
import { ALTER, alterFeatures, alterObstacles } from './helpers';

function alterInput(extra: Partial<Parameters<typeof autoPlan>[0]['options']> = {}) {
  const frame = new LocalFrame(ALTER.origin);
  const feats = alterFeatures();
  const castle = feats.find((f) => f.cls === 'castle')!;
  const keep = feats.find((f) => f.name.startsWith('Torre de Menagem'))!;
  const keepObs: Obstacle = { id: 'keep', name: 'Torre de Menagem', kind: 'tower', poly: keep.poly, ground: ALTER.subjectGround, height: 44, estimated: false };
  const subject: Subject = {
    name: 'Castelo de Alter do Chão', poly: castle.poly, ground: ALTER.subjectGround, wallHeight: 12, topHeight: 44,
    courtyard: { centre: { x: 6, y: 1 }, radius: 14 }, tallParts: [keepObs],
  };
  return {
    origin: ALTER.origin, subject,
    takeoff: { pos: frame.toXY(ALTER.takeoffLL), ground: ALTER.takeoffGround, name: 'garden south of the castle' },
    obstacles: alterObstacles(ALTER.subjectGround),
    options: { rthHeight: 67, ...extra },
    sunBehindBearing: 232,
  };
}

describe('auto-planner on the Alter do Chão castle', () => {
  const plan = autoPlan(alterInput());
  const S = plan.missions.find((m) => m.id === 'S')!;

  it('makes the expected missions', () => {
    expect(plan.missions.map((m) => m.id)).toEqual(['T0', 'S', 'D', 'C2', 'C1', 'C3']);
  });

  it('sizes the rings like the hand-made plan', () => {
    const c = plan.centre;
    const r1 = S.wps.filter((w) => w.tag === 'R1');
    const radius = dist(c, r1[0]);
    expect(radius).toBeGreaterThan(40);
    expect(radius).toBeLessThan(52);
    // Hand-made plan: R1 at 34 m above this take-off point (27 m above the castle base + 7 m).
    expect(r1[0].h).toBeGreaterThanOrEqual(30);
    expect(r1[0].h).toBeLessThanOrEqual(42);
    expect(r1[0].pitch).toBeLessThanOrEqual(-25);
    expect(r1[0].pitch).toBeGreaterThanOrEqual(-40);
    expect(new Set(S.wps.map((w) => w.tag))).toEqual(new Set(['R1', 'R2', 'R3', 'R4', 'Cap', 'In']));
    expect(S.wps.length).toBeLessThanOrEqual(200);
  });

  it('points every splat photo at the castle', () => {
    for (const w of S.wps.filter((w) => w.tag.startsWith('R'))) {
      const toC = (Math.atan2(plan.centre.x - w.x, plan.centre.y - w.y) * 180) / Math.PI;
      const diff = Math.abs(((toC - w.head + 540) % 360) - 180);
      expect(diff).toBeLessThan(0.11);
    }
  });

  it('rings get higher as they go in, ending with the cap', () => {
    const hs = ['R1', 'R2', 'R3', 'R4', 'Cap'].map((t) => S.wps.find((w) => w.tag === t)!.h);
    for (let i = 1; i < hs.length; i++) expect(hs[i]).toBeGreaterThan(hs[i - 1]);
  });

  it('corrects heights for the take-off ground (6 m lower than the castle)', () => {
    expect(plan.heightOffset).toBe(6);
    expect(plan.warnings.some((w) => w.message.includes('shifted by +6 m'))).toBe(true);
  });

  it('stays under the 120 m ceiling and keeps clear of mapped obstacles', () => {
    for (const m of plan.missions) for (const w of m.wps) expect(w.h).toBeLessThanOrEqual(120);
    const dangers = plan.warnings.filter((w) => w.level === 'danger');
    expect(dangers).toEqual([]);
  });

  it('puts the reveal on the sunlit side', () => {
    const c2 = plan.missions.find((m) => m.id === 'C2')!;
    const b = (Math.atan2(c2.wps[0].x - plan.centre.x, c2.wps[0].y - plan.centre.y) * 180) / Math.PI;
    expect(Math.abs(((b + 360) % 360) - 232)).toBeLessThan(1);
    expect(c2.wps[2].h).toBeGreaterThan(c2.wps[0].h);
  });

  it('exports a valid pack', () => {
    const { files, reports } = buildPack(plan, 'Castelo de Alter do Chão');
    expect(reports.every((r) => r.problems.length === 0)).toBe(true);
    expect(files.map((f) => f.name)).toContain('S_Splat-all-rings_' + S.wps.length + 'wp.kmz');
    expect(files.some((f) => f.name.endsWith('_GoogleEarth.kml'))).toBe(true);
    expect(files.some((f) => f.name.endsWith('_ground-loop.gpx'))).toBe(true);
    const kml = files.find((f) => f.name.endsWith('.kml'))!.data as string;
    expect(kml).toContain('Set in DJI Fly before starting');
    const s = reports.find((r) => r.id === 'S')!;
    expect(s.timing.duration).toBeLessThan(26 * 60);
  });

  it('splits the splat capture when merging is off or it would not fit one battery', () => {
    const p = autoPlan(alterInput({ batteryMinutes: 12 }));
    const parts = p.missions.filter((m) => m.id.startsWith('S'));
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.reduce((s, m) => s + m.wps.length, 0)).toBe(S.wps.length);
    for (const m of parts) expect(validateKmz(buildPack(p, 'x').files.find((f) => f.name === m.fileName)!.data as Uint8Array)).toEqual([]);
  });

  it('raises a ring when a tall obstacle sits on it', () => {
    const inp = alterInput();
    const c = centroid(inp.subject.poly);
    const tower: Obstacle = { id: 'mast', name: 'test mast', kind: 'tower', poly: [{ x: c.x + 45, y: c.y }], ground: ALTER.subjectGround, height: 40, estimated: false, radius: 2 };
    const p = autoPlan({ ...inp, obstacles: [...inp.obstacles, tower] });
    const r1 = p.missions.find((m) => m.id === 'S')!.wps.find((w) => w.tag === 'R1')!;
    expect(r1.h).toBeGreaterThanOrEqual(40 + 10 + p.heightOffset - 1);
  });

  it('every quick/standard/maximum preset produces loadable files', () => {
    for (const detail of ['quick', 'standard', 'maximum'] as const) {
      const p = autoPlan(alterInput({ detail }));
      const { reports } = buildPack(p, detail);
      expect(reports.every((r) => r.problems.length === 0 && r.waypoints <= 200)).toBe(true);
    }
  });
});
