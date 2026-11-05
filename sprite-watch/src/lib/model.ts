import { darknessFactor, moonFactor, moonPosition, sunPosition } from './astro.ts';
import { nearestCell, pointIndex } from './forecast.ts';
import { bearingDeg, destination, distanceKm, elevationDeg } from './geo.ts';
import type { Analysis, CellSeries, Cluster, Forecast, HourResult, Window } from './types.ts';

/** Sprites form 50–90 km up; these are the heights used to work out where to aim the camera. */
const SPRITE_LOW_KM = 50;
const SPRITE_HIGH_KM = 85;
/** A storm closer than this is overhead rather than on the horizon. */
export const MIN_VIEW_KM = 60;
/** view score at which the sky no longer limits the overall chance */
const VIEW_GOOD = 65;

export function smoothstep(x: number, a: number, b: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/**
 * How strongly a forecast cell looks like deep convection, 0..1, from instability (CAPE, lifted index)
 * and convective rain. Components the model did not supply are left out and the rest re-weighted.
 */
export function cellIntensity(c: CellSeries, h: number): number {
  let wsum = 0;
  let acc = 0;
  const cape = c.cape[h];
  if (cape != null) {
    wsum += 0.5;
    acc += 0.5 * smoothstep(cape, 300, 2500);
  }
  const li = c.li[h];
  if (li != null) {
    wsum += 0.2;
    acc += 0.2 * smoothstep(-li, 0, 7);
  }
  const conv = c.showers[h] ?? c.precip[h];
  if (conv != null) {
    wsum += 0.3;
    acc += 0.3 * smoothstep(conv, 0.3, 5);
  }
  return wsum ? acc / wsum : 0;
}

export function cellRain(c: CellSeries, h: number): number {
  return Math.max(c.precip[h] ?? 0, c.showers[h] ?? 0);
}

/** A cell counts as a storm cell when it is unstable, raining and under thick cloud. */
export function cellActive(c: CellSeries, h: number): boolean {
  const total = c.total[h];
  return cellIntensity(c, h) >= 0.22 && cellRain(c, h) >= 0.2 && (total == null || total >= 50);
}

function obstruction(c: CellSeries, h: number): number {
  const low = (c.low[h] ?? 0) / 100;
  const mid = (c.mid[h] ?? 0) / 100;
  const high = (c.high[h] ?? 0) / 100;
  return 1 - (1 - 0.95 * low) * (1 - 0.75 * mid) * (1 - 0.3 * high);
}

/** 1 until 150 km, flat to 380 km, then fading: atmosphere and curvature hide far sprites, near storms are overhead. */
export function distanceFactor(km: number): number {
  if (km <= MIN_VIEW_KM) return 0;
  if (km < 150) return smoothstep(km, MIN_VIEW_KM, 150);
  if (km <= 380) return 1;
  if (km < 650) return 1 - 0.85 * smoothstep(km, 380, 650);
  return 0.15 * (1 - smoothstep(km, 650, 800));
}

export function potentialLabel(score: number): string {
  if (score < 15) return 'Very unlikely';
  if (score < 35) return 'Low';
  if (score < 55) return 'Moderate';
  if (score < 75) return 'High';
  return 'Very high';
}

function findClusters(fc: Forecast, h: number): number[][] {
  const { grid, cells } = fc;
  const idx = pointIndex(grid);
  const active = grid.points.map((_, k) => cellActive(cells[k], h));
  const seen = new Array<boolean>(grid.points.length).fill(false);
  const out: number[][] = [];
  for (let k = 0; k < grid.points.length; k++) {
    if (!active[k] || seen[k]) continue;
    const members: number[] = [];
    const stack = [k];
    seen[k] = true;
    while (stack.length) {
      const cur = stack.pop()!;
      members.push(cur);
      const p = grid.points[cur];
      for (let di = -1; di <= 1; di++) {
        for (let dj = -1; dj <= 1; dj++) {
          if (!di && !dj) continue;
          const nk = idx.get(`${p.i + di},${p.j + dj}`);
          if (nk !== undefined && active[nk] && !seen[nk]) {
            seen[nk] = true;
            stack.push(nk);
          }
        }
      }
    }
    out.push(members);
  }
  return out;
}

export function analyzeHour(fc: Forecast, h: number): HourResult {
  const { grid, cells } = fc;
  const idx = pointIndex(grid);
  const obs = grid.center;
  const tMs = fc.times[h] * 1000;

  const sun = sunPosition(tMs, obs.lat, obs.lon);
  const moon = moonPosition(tMs, obs.lat, obs.lon);
  const dark = darknessFactor(sun.altDeg);
  const moonF = moonFactor(moon);

  const obsCell = idx.get('0,0') ?? 0;
  const clarityHere = 1 - obstruction(cells[obsCell], h);

  const clusters: Cluster[] = findClusters(fc, h).map((members, id) => {
    let latSum = 0;
    let dLonSum = 0;
    let capeMax = 0;
    let iSum = 0;
    let iMax = 0;
    let highSum = 0;
    for (const k of members) {
      const p = grid.points[k];
      latSum += p.lat;
      let dl = p.lon - obs.lon;
      if (dl > 180) dl -= 360;
      if (dl < -180) dl += 360;
      dLonSum += dl;
      const c = cells[k];
      capeMax = Math.max(capeMax, c.cape[h] ?? 0);
      const inten = cellIntensity(c, h);
      iSum += inten;
      iMax = Math.max(iMax, inten);
      highSum += (c.high[h] ?? 50) / 100;
    }
    const centroid = { lat: latSum / members.length, lon: obs.lon + dLonSum / members.length };
    const distKm = distanceKm(obs, centroid);
    const bearing = bearingDeg(obs, centroid);
    const areaKm2 = members.length * grid.stepKm * grid.stepKm;

    // the rain shield: cells touching the cluster that rain without being convective
    const set = new Set(members);
    const ring = new Set<number>();
    for (const k of members) {
      const p = grid.points[k];
      for (let di = -1; di <= 1; di++) {
        for (let dj = -1; dj <= 1; dj++) {
          const nk = idx.get(`${p.i + di},${p.j + dj}`);
          if (nk !== undefined && !set.has(nk)) ring.add(nk);
        }
      }
    }
    let steady = 0;
    ring.forEach((k) => {
      if (cellRain(cells[k], h) >= 0.3 && cellIntensity(cells[k], h) < 0.2) steady++;
    });
    const stratiform = ring.size ? steady / ring.size : 0;

    const size = smoothstep(areaKm2, 5000, 45000);
    const intensity = 0.6 * (iSum / members.length) + 0.4 * iMax;
    const coldTop = highSum / members.length;
    const raw = 0.35 * size + 0.4 * intensity + 0.15 * stratiform + 0.1 * coldTop;
    const potential = 100 * clamp01(raw * 1.15) * (0.35 + 0.65 * size);

    // sky between you and the storm: sample the first 60 % of the path (the rest is the storm's own cloud)
    let obsSum = 0;
    let wSum = 0;
    for (const [frac, w] of [
      [0, 2],
      [0.2, 1],
      [0.4, 1],
      [0.6, 1],
    ] as const) {
      const at = frac === 0 ? obs : destination(obs, bearing, distKm * frac);
      const k = frac === 0 ? obsCell : nearestCell(grid, idx, at);
      if (k < 0) continue;
      obsSum += w * obstruction(cells[k], h);
      wSum += w;
    }
    const clarity = wSum ? 1 - obsSum / wSum : clarityHere;
    const viewing = 100 * dark * moonF * Math.pow(clarity, 1.3) * distanceFactor(distKm);
    // the storm sets the ceiling; a view score of about 65 or more is good enough not to hold it back
    const overall = potential * Math.min(1, viewing / VIEW_GOOD);

    return {
      id,
      cells: members,
      areaKm2,
      centroid,
      distKm,
      bearingDeg: bearing,
      maxCape: capeMax,
      meanIntensity: iSum / members.length,
      maxIntensity: iMax,
      stratiform,
      coldTop,
      potential,
      elevLowDeg: elevationDeg(distKm, SPRITE_LOW_KM),
      elevHighDeg: elevationDeg(distKm, SPRITE_HIGH_KM),
      clarity,
      viewing,
      overall,
      inRange: distKm >= MIN_VIEW_KM && distKm <= grid.radiusKm * 1.02,
    };
  });

  const candidates = clusters.filter((c) => c.inRange);
  const best =
    candidates.sort((a, b) => b.overall - a.overall || b.potential - a.potential)[0] ?? null;

  return {
    t: fc.times[h],
    sunAltDeg: sun.altDeg,
    moonAltDeg: moon.altDeg,
    moonIllum: moon.illumination,
    dark,
    moonFactor: moonF,
    clarity: best ? best.clarity : clarityHere,
    clusters,
    best,
    potential: best ? best.potential : 0,
    viewing: best ? best.viewing : 100 * dark * moonF * Math.pow(clarityHere, 1.3),
    overall: best ? best.overall : 0,
  };
}

export function analyze(fc: Forecast): Analysis {
  return { hours: fc.times.map((_, h) => analyzeHour(fc, h)) };
}

/** Runs of consecutive hours whose combined score stays at or above the threshold. */
export function findWindows(a: Analysis, threshold = 35): Window[] {
  const out: Window[] = [];
  let cur: Window | null = null;
  for (const h of a.hours) {
    if (h.overall >= threshold && h.best) {
      if (!cur) {
        cur = { start: h.t, end: h.t + 3600, peak: h.overall, peakAt: h.t, bearingDeg: h.best.bearingDeg, distKm: h.best.distKm };
      } else {
        cur.end = h.t + 3600;
        if (h.overall > cur.peak) {
          cur.peak = h.overall;
          cur.peakAt = h.t;
          cur.bearingDeg = h.best.bearingDeg;
          cur.distKm = h.best.distKm;
        }
      }
    } else if (cur) {
      out.push(cur);
      cur = null;
    }
  }
  if (cur) out.push(cur);
  return out;
}

/** Why the score is what it is, in plain words, for the dashboard. */
export function explain(h: HourResult): string[] {
  const lines: string[] = [];
  if (h.dark < 0.15) lines.push('It is still light — sprites can only be photographed after dark.');
  else if (h.dark < 0.8) lines.push('Twilight: wait until the sky is fully dark.');
  if (h.moonFactor < 0.75) lines.push(`The moon (${Math.round(h.moonIllum * 100)} % lit) is up and will brighten the sky.`);
  if (!h.best) {
    lines.push(
      h.clusters.length
        ? 'Storms are forecast, but none is 60 km or more away inside your range.'
        : 'No organised thunderstorm is forecast inside your range.',
    );
    return lines;
  }
  const b = h.best;
  if (b.areaKm2 < 12000) lines.push('The nearest storm is small — big organised systems make most sprites.');
  else if (b.areaKm2 > 30000) lines.push('A large storm system is forecast — the kind that tends to produce sprites.');
  if (b.stratiform > 0.4) lines.push('It has a wide steady-rain shield, where strong positive lightning is more common.');
  if (b.clarity < 0.5) lines.push('Cloud between you and the storm may block the view.');
  else if (b.clarity > 0.8) lines.push('The sky between you and the storm looks clear.');
  if (b.distKm > 450) lines.push('The storm is far away; sprites will sit very low over the horizon.');
  return lines;
}
