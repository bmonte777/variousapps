import assert from 'node:assert/strict';
import { test } from 'node:test';
import { darknessFactor, moonFactor, moonPosition, sunPosition } from '../src/lib/astro.ts';
import { buildGrid, nearestCell, pointIndex } from '../src/lib/forecast.ts';
import { bearingDeg, destination, distanceKm, elevationDeg } from '../src/lib/geo.ts';
import { analyzeHour, cellActive, distanceFactor, findWindows } from '../src/lib/model.ts';
import type { CellSeries, Forecast } from '../src/lib/types.ts';

const LISBON = { lat: 38.7223, lon: -9.1393 };

test('sun altitude at Lisbon solar noon, June solstice, is about 74.7°', () => {
  // solar noon in Lisbon is around 13:15 UTC at the solstice
  const alt = Math.max(
    ...Array.from({ length: 60 }, (_, m) =>
      sunPosition(Date.UTC(2026, 5, 21, 12, 45 + m), LISBON.lat, LISBON.lon).altDeg,
    ),
  );
  assert.ok(Math.abs(alt - 74.7) < 1, `got ${alt}`);
});

test('sun is well below the horizon at 02:00 UTC in Lisbon in November', () => {
  const p = sunPosition(Date.UTC(2026, 10, 5, 2, 0), LISBON.lat, LISBON.lon);
  assert.ok(p.altDeg < -40);
});

test('moon phase matches known new and full moons', () => {
  const newMoon = moonPosition(Date.UTC(2026, 7, 12, 17, 37), LISBON.lat, LISBON.lon);
  const fullMoon = moonPosition(Date.UTC(2026, 7, 28, 4, 13), LISBON.lat, LISBON.lon);
  assert.ok(newMoon.illumination < 0.02, `new ${newMoon.illumination}`);
  assert.ok(fullMoon.illumination > 0.98, `full ${fullMoon.illumination}`);
});

test('darkness and moon factors behave', () => {
  assert.equal(darknessFactor(10), 0);
  assert.equal(darknessFactor(-20), 1);
  assert.ok(darknessFactor(-10) > 0 && darknessFactor(-10) < 1);
  assert.equal(moonFactor({ altDeg: -10, azDeg: 0, illumination: 1 }), 1);
  assert.ok(moonFactor({ altDeg: 50, azDeg: 0, illumination: 1 }) < 0.5);
  assert.ok(moonFactor({ altDeg: 50, azDeg: 0, illumination: 0.02 }) > 0.98);
});

test('distance, bearing and destination agree', () => {
  const madrid = { lat: 40.4168, lon: -3.7038 };
  const d = distanceKm(LISBON, madrid);
  assert.ok(Math.abs(d - 502) < 5, `got ${d}`);
  const b = bearingDeg(LISBON, madrid);
  const back = destination(LISBON, b, d);
  assert.ok(distanceKm(back, madrid) < 0.5);
  assert.ok(Math.abs(bearingDeg(LISBON, { lat: 48, lon: LISBON.lon }) - 0) < 0.01);
});

test('sprite elevation shrinks with distance and accounts for curvature', () => {
  const near = elevationDeg(150, 70);
  const mid = elevationDeg(300, 70);
  const far = elevationDeg(500, 70);
  assert.ok(near > mid && mid > far && far > 0);
  assert.ok(mid > 11 && mid < 12.5, `got ${mid}`);
  // 12 km storm tops are visible out to about 390 km, and drop below the horizon beyond that
  assert.ok(elevationDeg(300, 12) > 0);
  assert.ok(elevationDeg(450, 12) < 0);
});

test('grid starts on the observer and trims to a circle', () => {
  const g = buildGrid(LISBON, 450);
  const idx = pointIndex(g);
  assert.ok(idx.has('0,0'));
  assert.ok(g.points.length > 120 && g.points.length < 225);
  assert.ok(g.points.every((p) => p.distKm <= 450 * 1.02 + 1e-6));
  const k = nearestCell(g, idx, destination(LISBON, 90, 200));
  assert.ok(k >= 0 && Math.abs(g.points[k].distKm - 200) < g.stepKm);
});

function blankCell(n: number): CellSeries {
  const f = (v: number | null) => new Array<number | null>(n).fill(v);
  return { cape: f(0), li: f(2), precip: f(0), showers: f(0), total: f(10), low: f(0), mid: f(0), high: f(0) };
}

/** A synthetic forecast with a storm blob to the west and no storms elsewhere. */
function stormForecast(startUtc: number, hours: number, blobCells: number): Forecast {
  const grid = buildGrid(LISBON, 450);
  const times = Array.from({ length: hours }, (_, h) => startUtc / 1000 + h * 3600);
  const cells = grid.points.map(() => blankCell(hours));
  // pick cells around 250 km due west
  const idx = pointIndex(grid);
  const centre = nearestCell(grid, idx, destination(LISBON, 270, 250));
  const cp = grid.points[centre];
  let placed = 0;
  for (let di = -3; di <= 3 && placed < blobCells; di++) {
    for (let dj = -3; dj <= 3 && placed < blobCells; dj++) {
      const k = idx.get(`${cp.i + di},${cp.j + dj}`);
      if (k === undefined) continue;
      placed++;
      const c = cells[k];
      for (let h = 0; h < hours; h++) {
        c.cape[h] = 2200;
        c.li[h] = -6;
        c.precip[h] = 4;
        c.showers[h] = 3.5;
        c.total[h] = 100;
        c.high[h] = 100;
      }
    }
  }
  return { fetchedAt: 0, model: 'test', times, grid, cells };
}

test('quiet atmosphere gives no clusters and zero score', () => {
  const fc = stormForecast(Date.UTC(2026, 10, 5, 0), 3, 0);
  const r = analyzeHour(fc, 1);
  assert.equal(r.clusters.length, 0);
  assert.equal(r.best, null);
  assert.equal(r.overall, 0);
});

test('a big storm at night scores high; the same storm at noon scores zero overall', () => {
  const night = stormForecast(Date.UTC(2026, 10, 5, 0), 3, 25);
  const rn = analyzeHour(night, 1);
  assert.equal(rn.clusters.length, 1);
  assert.ok(rn.best);
  assert.ok(rn.best!.distKm > 150 && rn.best!.distKm < 350);
  assert.ok(Math.abs(rn.best!.bearingDeg - 270) < 25, `bearing ${rn.best!.bearingDeg}`);
  assert.ok(rn.best!.potential > 60, `potential ${rn.best!.potential}`);
  assert.ok(rn.overall > 55, `overall ${rn.overall}`);
  assert.ok(rn.overall <= rn.potential + 1e-9, 'the overall chance never exceeds the storm potential');
  assert.ok(rn.best!.elevHighDeg > rn.best!.elevLowDeg && rn.best!.elevLowDeg > 0);

  const day = stormForecast(Date.UTC(2026, 10, 5, 12), 3, 25);
  const rd = analyzeHour(day, 1);
  assert.ok(rd.best!.potential > 60);
  assert.equal(rd.overall, 0);
});

test('a tiny storm scores far lower than a large one', () => {
  const small = analyzeHour(stormForecast(Date.UTC(2026, 10, 5, 0), 3, 1), 1);
  const big = analyzeHour(stormForecast(Date.UTC(2026, 10, 5, 0), 3, 25), 1);
  assert.ok(small.potential < big.potential * 0.5, `${small.potential} vs ${big.potential}`);
});

test('cloud between you and the storm lowers the viewing score', () => {
  const clear = stormForecast(Date.UTC(2026, 10, 5, 0), 3, 25);
  const cloudy = stormForecast(Date.UTC(2026, 10, 5, 0), 3, 25);
  for (const c of cloudy.cells) {
    for (let h = 0; h < 3; h++) {
      if (!cellActive(c, h)) c.low[h] = 100;
    }
  }
  const a = analyzeHour(clear, 1).best!;
  const b = analyzeHour(cloudy, 1).best!;
  assert.ok(b.clarity < 0.4 && a.clarity > 0.8);
  assert.ok(b.viewing < a.viewing * 0.3);
});

test('distance factor peaks mid-range and vanishes overhead', () => {
  assert.equal(distanceFactor(20), 0);
  assert.equal(distanceFactor(250), 1);
  assert.ok(distanceFactor(550) < 0.6);
  assert.ok(distanceFactor(900) === 0);
});

test('windows group consecutive good hours', () => {
  const fc = stormForecast(Date.UTC(2026, 10, 5, 0), 5, 25);
  const hours = fc.times.map((_, h) => analyzeHour(fc, h));
  const w = findWindows({ hours }, 35);
  assert.equal(w.length, 1);
  assert.ok(w[0].end > w[0].start);
});
