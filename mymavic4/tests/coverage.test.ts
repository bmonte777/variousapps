import { describe, it, expect } from 'vitest';
import {
  sceneFromBlocks, sceneFromLidar, surfaceSamples, coverage, CoverageTally, summariseCoverage, gapFill, lineClear, viewsFromMissions, camFor, CAMERA_MODES,
  LidarModel, Mosaic, LocalFrame, toPTTM06, fromPTTM06, ring, type Subject, type View, type XY, type Mission, type Raster,
} from '../src/lib/engine';

const rect = (x: number, y: number, w: number, h: number): XY[] => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
// 40 × 40 m castle, 10 m walls, open courtyard (radius 14 m), 20 m tower in the NE corner.
const castle: Subject = {
  name: 'Castle', poly: rect(-20, -20, 40, 40), ground: 300, wallHeight: 10, topHeight: 20,
  courtyard: { centre: { x: 0, y: 0 }, radius: 14 },
  tallParts: [{ id: 't', name: 'Tower', kind: 'tower', poly: rect(14, 14, 6, 6), ground: 300, height: 20, estimated: false }],
};
const cam = camFor('wide25');
const viewsFromRing = (r: number, z: number, n: number, aimZ = 305): View[] =>
  Array.from({ length: n }, (_, k) => {
    const a = (k / n) * 2 * Math.PI, x = r * Math.sin(a), y = r * Math.cos(a);
    const head = ((Math.atan2(-x, -y) * 180) / Math.PI + 360) % 360;
    const pitch = -(Math.atan2(z - aimZ, r) * 180) / Math.PI;
    return { x, y, z, head, pitch, hfov: cam.hfov, vfov: cam.vfov, widthPx: CAMERA_MODES.wide25.widthPx };
  });

describe('coverage height model and samples', () => {
  const scene = sceneFromBlocks(castle, []);
  it('models walls, the open courtyard and the tower', () => {
    expect(scene.at(-18, 0)).toBe(310);
    expect(scene.at(0, 0)).toBe(300);
    expect(scene.at(17, 17)).toBe(320);
    expect(scene.at(-60, 0)).toBe(300);
  });
  it('puts samples on outer walls, courtyard walls, tower sides and roofs', () => {
    const s = surfaceSamples(scene);
    expect(s.some((p) => p.kind === 'roof')).toBe(true);
    const walls = s.filter((p) => p.kind === 'wall');
    // an outer wall facing west at x = -20 and an inner (courtyard) wall facing east near x ≈ -14
    expect(walls.some((p) => Math.abs(p.x + 20) < 1 && p.nx === -1)).toBe(true);
    expect(walls.some((p) => p.x > -16 && p.x < -12 && p.nx === 1 && p.z < 310)).toBe(true);
    expect(walls.some((p) => p.z > 311)).toBe(true); // tower sides above the wall tops
  });
  it('a low line of sight from a courtyard wall is blocked by the far wall, a high one is clear', () => {
    const s = { x: -14, y: 0, z: 305, nx: 1, ny: 0, nz: 0, area: 1, kind: 'wall' as const };
    expect(lineClear(scene, s, { x: 60, y: 0, z: 306 })).toBe(false);
    expect(lineClear(scene, s, { x: 60, y: 0, z: 400 })).toBe(true);
    expect(lineClear(scene, s, { x: 0, y: 0, z: 330 })).toBe(true);
  });
});

describe('coverage check and gap fill', () => {
  const scene = sceneFromBlocks(castle, []);
  const samples = surfaceSamples(scene);
  it('a single low ring leaves the courtyard walls unseen; more rings and a cap do better', () => {
    const low = coverage(scene, samples, viewsFromRing(60, 308, 24));
    const rich = coverage(scene, samples, [...viewsFromRing(60, 308, 24), ...viewsFromRing(55, 330, 24), ...viewsFromRing(45, 350, 20), ...viewsFromRing(15, 370, 12, 300)]);
    expect(low.none + low.thin).toBeGreaterThan(rich.none + rich.thin);
    expect(rich.good).toBeGreaterThan(low.good);
    const courtyardZone = low.zones.find((z) => /Inner wall/.test(z.label));
    expect(courtyardZone).toBeTruthy();
    expect(Math.abs(low.good + low.thin + low.none - 1)).toBeLessThan(1e-6);
  });
  it('gap fill adds viewpoints with room to fly and lifts the weak zones', () => {
    const views = [...viewsFromRing(60, 308, 24), ...viewsFromRing(55, 330, 24)];
    const t = new CoverageTally(scene, samples);
    for (const v of views) t.add(v);
    const before = summariseCoverage(t, views.length);
    const wps = gapFill(t, before.zones, { takeoff: { x: -80, y: -80 }, takeoffGround: 300, minClearance: 8, minLateral: 6, maxHeight: 120, minAgl: 8, mode: 'wide25', distance: 25, maxPoints: 40 });
    expect(wps.length).toBeGreaterThan(0);
    expect(wps.length).toBeLessThanOrEqual(40);
    for (const w of wps) {
      const z = 300 + w.h;
      expect(z - scene.at(w.x, w.y)).toBeGreaterThanOrEqual(8 - 1e-6);
      expect(w.tag).toBe('G');
    }
    const m: Mission = { id: 'G', name: 'gap', kind: 'photo', speed: 3, finish: 'goHome', camera: 'wide', cameraMode: 'wide25', cameraNote: '', fileName: 'G.kmz', wps };
    const after = coverage(scene, samples, [...views, ...viewsFromMissions([m], 300)]);
    expect(after.good).toBeGreaterThan(before.good + 0.03);
    expect(after.none).toBeLessThanOrEqual(before.none);
  });
  it('turns planned missions into views (photo points only, panorama rows each)', () => {
    const wps = ring({ tag: 'R1', centre: { x: 0, y: 0 }, radius: 50, h: 30, pitch: -20, count: 12, start: { x: -100, y: 0 }, clockwise: true });
    const m: Mission = { id: 'S', name: 's', kind: 'photo', speed: 4, finish: 'goHome', camera: 'wide', cameraNote: '', fileName: 'S.kmz', wps: [...wps, { ...wps[0], shots: [-10, -30], act: 'photo' }] };
    const v = viewsFromMissions([m, { ...m, id: 'T0' }, { ...m, id: 'C1', kind: 'video' }], 300);
    expect(v.length).toBe(12 + 2);
    expect(v[0].z).toBe(330);
  });
});

describe('coverage from LiDAR', () => {
  it('builds the height model from the surface grid', () => {
    const origin = { lat: 39.199025, lon: -7.65836 };
    const frame = new LocalFrame(origin);
    const c = toPTTM06(origin), res = 1, half = 100;
    const x0 = Math.floor(c.x - half), y0 = Math.ceil(c.y + half), w = 2 * half;
    const dsm = new Float32Array(w * w), dtm = new Float32Array(w * w);
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
      const p = frame.toXY(fromPTTM06({ x: x0 + i + 0.5, y: y0 - j - 0.5 }));
      dtm[j * w + i] = 300;
      dsm[j * w + i] = 300 + (Math.abs(p.x) <= 10 && Math.abs(p.y) <= 10 ? 12 : 0);
    }
    const r = (d: Float32Array): Raster => ({ x0, y0, res, w, h: w, data: d });
    const model = new LidarModel(new Mosaic([r(dsm)]), new Mosaic([r(dtm)]), frame);
    const scene = sceneFromLidar(model, rect(-10, -10, 20, 20), 30)!;
    expect(scene.source).toBe('lidar');
    expect(scene.at(0, 0)).toBeCloseTo(312, 0);
    expect(scene.at(-25, 0)).toBeCloseTo(300, 0);
    expect(surfaceSamples(scene).filter((s) => s.kind === 'wall').length).toBeGreaterThan(40);
  });
});
