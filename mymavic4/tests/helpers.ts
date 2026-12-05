import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import type { Obstacle, XY } from '../src/lib/engine';

export const FIX = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
export const fixture = (name: string) => new Uint8Array(readFileSync(join(FIX, name)));

/** Alter do Chão reference frame (same origin as the hand-made plan). */
export const ALTER = {
  origin: { lat: 39.19901, lon: -7.6587 },
  takeoffLL: { lat: 39.19829306898158, lon: -7.658732197689134 },
  takeoffGround: 266,
  subjectGround: 272,
};

export interface FixFeature { cls: string; name: string; poly: XY[] }
export function alterFeatures(): FixFeature[] {
  return readFileSync(join(FIX, 'alter-osm-local.txt'), 'utf8').trim().split('\n').map((line) => {
    const [cls, name, g] = line.split('|');
    return { cls, name, poly: g.split(' ').map((p) => { const [x, y] = p.split(',').map(Number); return { x, y }; }) };
  });
}

/** Same height assumptions as the hand-made plan: houses 8 m, churches 18 m, trees 10 m. */
export function alterObstacles(ground: number): Obstacle[] {
  return alterFeatures()
    .filter((f) => ['bld', 'church', 'tree'].includes(f.cls))
    .map((f, i) => ({
      id: `f${i}`, name: f.name || f.cls, kind: f.cls === 'tree' ? 'tree' : f.cls === 'church' ? 'church' : 'building',
      poly: f.poly, ground: f.cls === 'church' ? ground - 2 : ground, height: f.cls === 'church' ? 25 : f.cls === 'tree' ? 10 : 8,
      estimated: true, radius: f.cls === 'tree' ? 4 : undefined,
    }) as Obstacle);
}
