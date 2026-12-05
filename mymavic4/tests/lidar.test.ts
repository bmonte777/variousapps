import { describe, it, expect } from 'vitest';
import {
  LocalFrame, LidarModel, Mosaic, toPTTM06, fromPTTM06, inMainlandPortugal, measureObstacles, extraObstacles, measureSubject, lidarTerrain, inside,
  type Raster, type XY, type Obstacle,
} from '../src/lib/engine';

const origin = { lat: 39.199025, lon: -7.65836 };
const frame = new LocalFrame(origin);

/** Build DSM/DTM tiles (PT-TM06) from functions of local metres. */
function scene(res: number, half: number, ground: (p: XY) => number, objects: (p: XY) => number): { dsm: Raster; dtm: Raster } {
  const c = toPTTM06(origin);
  const x0 = Math.floor((c.x - half) / res) * res, y0 = Math.ceil((c.y + half) / res) * res;
  const w = Math.ceil((2 * half) / res), h = w;
  const dsm = new Float32Array(w * h), dtm = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const ll = fromPTTM06({ x: x0 + (i + 0.5) * res, y: y0 - (j + 0.5) * res });
    const p = frame.toXY(ll);
    const g = ground(p);
    dtm[j * w + i] = g;
    dsm[j * w + i] = g + objects(p);
  }
  return { dsm: { x0, y0, res, w, h, data: dsm, nodata: -9999 }, dtm: { x0, y0, res, w, h, data: dtm, nodata: -9999 } };
}

const rect = (x: number, y: number, w: number, h: number): XY[] => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
const inRect = (p: XY, x: number, y: number, w: number, h: number) => p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h;

// Gentle slope rising to the north-east, 300 m base.
const ground = (p: XY) => 300 + p.x * 0.02 + p.y * 0.05;
// Castle: 40×40 m, walls 3 m thick and 10 m tall, open courtyard, 20 m tower in the NE corner.
// A 12 m house to the east (mapped with a wrong height), a 9 m tree to the south (not mapped).
const objects = (p: XY) => {
  if (inRect(p, 14, 14, 6, 6)) return 20;
  if (inRect(p, -20, -20, 40, 40) && !inRect(p, -17, -17, 34, 34)) return 10;
  if (inRect(p, 40, -10, 15, 20)) return 12;
  if ((p.x - 0) ** 2 + (p.y + 50) ** 2 <= 9) return 9;
  return 0;
};

describe('PT-TM06', () => {
  it('has its origin at the projection centre and round-trips', () => {
    const o = toPTTM06({ lat: 39.66825833333333, lon: -8.133108333333334 });
    expect(Math.abs(o.x)).toBeLessThan(0.01);
    expect(Math.abs(o.y)).toBeLessThan(0.01);
    const p = toPTTM06(origin);
    const back = fromPTTM06(p);
    expect(Math.abs(back.lat - origin.lat)).toBeLessThan(1e-8);
    expect(Math.abs(back.lon - origin.lon)).toBeLessThan(1e-8);
    expect(p.x).toBeGreaterThan(30000); expect(p.x).toBeLessThan(50000); // Alter do Chão is ~41 km east of the centre
    expect(inMainlandPortugal(origin)).toBe(true);
    expect(inMainlandPortugal({ lat: 32.65, lon: -16.9 })).toBe(false); // Madeira
  });
});

describe('LiDAR model', () => {
  const { dsm, dtm } = scene(0.5, 90, ground, objects);
  const model = new LidarModel(new Mosaic([dsm]), new Mosaic([dtm]), frame);

  it('reads ground and object heights at local points', () => {
    expect(model.ground({ x: 0, y: 0 })).toBeCloseTo(300, 0);
    expect(model.above({ x: 0, y: 0 })).toBeCloseTo(0, 1);
    expect(model.above({ x: 17, y: 17 })).toBeCloseTo(20, 1);
    expect(model.above({ x: 47, y: 0 })).toBeCloseTo(12, 1);
    expect(model.covers({ x: 500, y: 0 })).toBe(false);
  });

  it('replaces a wrong map height with the measured one', () => {
    const house: Obstacle = { id: 'w1', name: 'House', kind: 'building', poly: rect(40, -10, 15, 20), ground: 0, height: 6, estimated: true };
    const far: Obstacle = { id: 'w2', name: 'Far', kind: 'building', poly: rect(400, 0, 10, 10), ground: 0, height: 6, estimated: true };
    const r = measureObstacles(model, [house, far]);
    expect(r.measured).toBe(1);
    expect(r.obstacles[0].height).toBeCloseTo(12, 0);
    expect(r.obstacles[0].estimated).toBe(false);
    expect(r.obstacles[0].ground).toBeGreaterThan(299);
    expect(r.obstacles[1].height).toBe(6); // outside the LiDAR tiles: untouched
  });

  it('finds the unmapped tree but not the mapped house or the subject', () => {
    const extra = extraObstacles(model, { x: 0, y: 0 }, 85, [rect(40, -10, 15, 20), rect(-20, -20, 40, 40)]);
    expect(extra.length).toBe(1);
    expect(extra[0].height).toBeCloseTo(9, 0);
    expect(extra[0].kind).toBe('tree');
    const c = extra[0].poly.length === 1 ? extra[0].poly[0] : extra[0].poly.reduce((a, p) => ({ x: a.x + p.x / extra[0].poly.length, y: a.y + p.y / extra[0].poly.length }), { x: 0, y: 0 });
    expect(Math.hypot(c.x, c.y + 50)).toBeLessThan(3);
  });

  it('measures the subject: walls, top, tower and ground', () => {
    const m = measureSubject(model, rect(-20, -20, 40, 40))!;
    expect(m.wallHeight).toBeGreaterThan(8.5);
    expect(m.wallHeight).toBeLessThan(11.5);
    expect(m.topHeight).toBeCloseTo(20, 0);
    expect(m.tallParts.length).toBe(1);
    expect(m.tallParts[0].height).toBeCloseTo(20, 0);
    const tp = m.tallParts[0].poly;
    expect(tp.some((q) => inside({ x: 17, y: 17 }, tp) || Math.hypot(q.x - 17, q.y - 17) < 5)).toBe(true);
    expect(m.ground).toBeGreaterThan(297);
    expect(m.ground).toBeLessThan(302);
  });

  it('builds a terrain grid from the bare ground', () => {
    const g = lidarTerrain(model, [{ x: -30, y: -30 }, { x: 30, y: 30 }], 20)!;
    expect(g).not.toBeNull();
    expect(g.at({ x: 40, y: 40 })).toBeCloseTo(ground({ x: 40, y: 40 }), 0);
    expect(g.at({ x: -40, y: -10 })).toBeCloseTo(ground({ x: -40, y: -10 }), 0);
  });
});
