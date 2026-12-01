/**
 * Terrain under the flight paths. The app samples ground heights on a regular grid around the
 * site (MapTiler terrain) and passes a TerrainGrid; the engine uses it for terrain-following
 * heights on grids/corridors and for the "height above the ground below" check on every mission.
 */
import type { Mission, TakeOff, Warning, XY } from './types';

export class TerrainGrid {
  constructor(readonly x0: number, readonly y0: number, readonly step: number, readonly nx: number, readonly ny: number, readonly values: number[]) {}

  /** Grid covering a box with a margin; call `pointsLL`/`fill` from the app to populate it. */
  static around(points: XY[], margin = 60, step = 15): TerrainGrid {
    const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
    const x0 = Math.floor((Math.min(...xs) - margin) / step) * step, y0 = Math.floor((Math.min(...ys) - margin) / step) * step;
    const nx = Math.ceil((Math.max(...xs) + margin - x0) / step) + 1, ny = Math.ceil((Math.max(...ys) + margin - y0) / step) + 1;
    return new TerrainGrid(x0, y0, step, nx, ny, new Array(nx * ny).fill(NaN));
  }
  nodes(): XY[] {
    const out: XY[] = [];
    for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nx; i++) out.push({ x: this.x0 + i * this.step, y: this.y0 + j * this.step });
    return out;
  }
  fill(values: number[]): this { values.forEach((v, i) => (this.values[i] = v)); return this; }

  /** Bilinear ground height (m ASL) at a local point; edges clamp. */
  at(p: XY): number {
    const fx = Math.max(0, Math.min(this.nx - 1.0001, (p.x - this.x0) / this.step));
    const fy = Math.max(0, Math.min(this.ny - 1.0001, (p.y - this.y0) / this.step));
    const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j;
    const v = (a: number, b: number) => this.values[b * this.nx + a];
    return (v(i, j) * (1 - tx) + v(i + 1, j) * tx) * (1 - ty) + (v(i, j + 1) * (1 - tx) + v(i + 1, j + 1) * tx) * ty;
  }
  /** Highest ground along a segment (sampled every half step). */
  maxAlong(a: XY, b: XY): number {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (this.step / 2)));
    let m = -Infinity;
    for (let k = 0; k <= n; k++) m = Math.max(m, this.at({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n }));
    return m;
  }
}

/** Height above the ground directly below, for every waypoint and leg; warns with a one-click raise. */
export function aglWarnings(missions: Mission[], terrain: TerrainGrid, takeoff: TakeOff, minAgl: number): Warning[] {
  const out: Warning[] = [];
  for (const m of missions) {
    let worst = Infinity, at = 0;
    m.wps.forEach((w, i) => {
      const prev = m.wps[i - 1];
      const ground = prev ? terrain.maxAlong(prev, w) : terrain.at(w);
      const agl = Math.min(w.h, prev ? prev.h : w.h) + takeoff.ground - ground;
      if (agl < worst) { worst = agl; at = i; }
    });
    if (worst < minAgl) {
      const by = Math.ceil(minAgl - worst);
      out.push({
        level: worst < minAgl / 2 ? 'danger' : 'caution', mission: m.id, wp: at,
        message: `${m.id}: only ${Math.max(0, worst).toFixed(0)} m above the ground near waypoint ${at + 1} (rising terrain).`,
        fix: `Raise ${m.id} by ${by} m.`, action: { kind: 'raise', mission: m.id, by },
      });
    }
  }
  return out;
}
