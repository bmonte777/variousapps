// Flight generation: aircraft range and runway limits, continents (or Any = worldwide),
// countries, cargo hubs, locked departure, fixed airports, major-airports-only,
// and the flight length (Short / Medium / Long by time at cruise, or Mix).

import { ANY, CARGO_HUBS, continentName, enduranceH, type Aircraft } from './aircraft.ts';
import type { Airport, AirportIndex } from './airports.ts';
import { crc32, haversineNm } from './geo.ts';
import * as U from './units.ts';

// ------------------------------------------------------------------ flight length
export type HaulId = 'short' | 'medium' | 'long';
export type HaulChoice = HaulId | 'mix';

export const HAULS: Record<HaulId, { label: string; short: string; minH: number; maxH: number; range: string }> = {
  short: { label: 'Short haul', short: 'Short', minH: 0, maxH: 3, range: 'under 3 h' },
  medium: { label: 'Medium haul', short: 'Medium', minH: 3, maxH: 6, range: '3 – 6 h' },
  long: { label: 'Long haul', short: 'Long', minH: 6, maxH: Infinity, range: 'over 6 h' },
};
export const HAUL_IDS: HaulId[] = ['short', 'medium', 'long'];

export interface HaulWindow {
  id: HaulId;
  ok: boolean;
  minNm: number;
  maxNm: number;
  /** Why the aircraft can't fly this length (only when !ok). */
  reason?: string;
}

/** Distance window (nm) each flight length gives this aircraft, and whether it can fly it at all. */
export function haulWindows(ac: Aircraft): Record<HaulId, HaulWindow> {
  const end = enduranceH(ac);
  const out = {} as Record<HaulId, HaulWindow>;
  for (const id of HAUL_IDS) {
    const h = HAULS[id];
    const minNm = h.minH * ac.cruiseKt;
    const maxNm = Math.min(h.maxH * ac.cruiseKt, ac.rangeNm);
    const ok = maxNm > minNm + 1;
    out[id] = {
      id,
      ok,
      minNm,
      maxNm,
      reason: ok ? undefined : `${h.label} needs ${h.range} at cruise — the ${ac.name} can fly ${U.hm(end)} at most (${U.nm(ac.rangeNm)} at ${U.kt(ac.cruiseKt)}).`,
    };
  }
  return out;
}

export function haulOf(ac: Aircraft, distNm: number): HaulId {
  const h = distNm / ac.cruiseKt;
  return h < 3 ? 'short' : h < 6 ? 'medium' : 'long';
}

// ------------------------------------------------------------------ helpers
const SPREAD_WEIGHT: Record<string, number> = { AN: 0.1 }; // Antarctica: allowed, rarely

function pick<T>(list: T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

/** Random pick that chooses a continent first, so busy regions don't dominate "Any". */
function spreadPick<T>(items: T[], airportOf: (x: T) => Airport): T {
  const groups = new Map<string, T[]>();
  for (const it of items) {
    const c = airportOf(it).continent;
    let g = groups.get(c);
    if (!g) groups.set(c, (g = []));
    g.push(it);
  }
  const conts = [...groups.keys()];
  const w = conts.map((c) => SPREAD_WEIGHT[c] ?? 1);
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < conts.length; i++) {
    r -= w[i];
    if (r <= 0) return pick(groups.get(conts[i])!);
  }
  return pick(groups.get(conts[conts.length - 1])!);
}

function sample<T>(list: T[], n: number): T[] {
  const a = list.slice();
  const out: T[] = [];
  for (let i = 0; i < Math.min(n, a.length); i++) {
    const j = i + Math.floor(Math.random() * (a.length - i));
    [a[i], a[j]] = [a[j], a[i]];
    out.push(a[i]);
  }
  return out;
}

export const runwayFor = (a: Airport, ac: Aircraft) => (ac.paved ? a.pavedFt : a.runwayFt);

// ------------------------------------------------------------------ one route
export interface RouteQuery {
  aircraft: Aircraft;
  depCode: string; // continent code or ANY
  arrCode: string;
  minNm: number;
  maxNm: number;
  depCountry: string; // '' = any
  arrCountry: string;
  cargo: boolean;
  majorOnly: boolean;
  lockedDep: Airport | null;
  depFixed: Airport | null;
  arrFixed: Airport | null;
}

type RouteResult = { ok: true; dep: Airport; arr: Airport; dist: number } | { ok: false; error: string };

const MAX_DEP_ATTEMPTS = 30;

export function findRoute(idx: AirportIndex, q: RouteQuery): RouteResult {
  const ac = q.aircraft;
  const minRw = ac.minRunwayFt;
  const rwText = `${U.m(minRw)}${ac.paved ? ' paved' : ''}`;
  const win = `${U.int(q.minNm)}–${U.nm(q.maxNm)}`;

  if (q.depFixed && q.arrFixed) {
    if (q.depFixed.icao === q.arrFixed.icao) return { ok: false, error: 'Departure and arrival airports must be different.' };
    return { ok: true, dep: q.depFixed, arr: q.arrFixed, dist: haversineNm(q.depFixed.lat, q.depFixed.lon, q.arrFixed.lat, q.arrFixed.lon) };
  }

  let depPool = (idx.byContinent.get(q.depCode) || []).filter((a) => runwayFor(a, ac) >= minRw);
  let arrPool = (idx.byContinent.get(q.arrCode) || []).filter((a) => runwayFor(a, ac) >= minRw);
  if (q.majorOnly) {
    depPool = depPool.filter((a) => a.iata);
    arrPool = arrPool.filter((a) => a.iata);
  }
  if (q.depCountry) depPool = depPool.filter((a) => a.country === q.depCountry);
  if (q.arrCountry) arrPool = arrPool.filter((a) => a.country === q.arrCountry);
  if (q.cargo) {
    const d = depPool.filter((a) => CARGO_HUBS.has(a.icao));
    const r = arrPool.filter((a) => CARGO_HUBS.has(a.icao));
    if (d.length) depPool = d;
    if (r.length) arrPool = r;
  }

  const inWindow = (d: number) => d >= q.minNm && d <= q.maxNm;
  const pickArr = (list: [Airport, number][]) => (q.arrCode === ANY ? spreadPick(list, (t) => t[0]) : pick(list));

  // Only arrival fixed → a departure in range of it
  if (q.arrFixed) {
    const fx = q.arrFixed;
    if (!depPool.length) return { ok: false, error: `No departure airports in that region have a runway of ${rwText} for the ${ac.name}.` };
    const cands: [Airport, number][] = [];
    for (const a of depPool) {
      if (a.icao === fx.icao) continue;
      const d = haversineNm(a.lat, a.lon, fx.lat, fx.lon);
      if (inWindow(d)) cands.push([a, d]);
    }
    if (!cands.length) return { ok: false, error: `No departure airports between ${win} from ${fx.icao} match these settings.` };
    const [dep, dist] = q.depCode === ANY ? spreadPick(cands, (t) => t[0]) : pick(cands);
    return { ok: true, dep, arr: fx, dist };
  }

  if (!depPool.length) return { ok: false, error: `No departure airports in that region have a runway of ${rwText} for the ${ac.name}.` };
  if (!arrPool.length) return { ok: false, error: `No arrival airports in that region have a runway of ${rwText} for the ${ac.name}.` };

  // Only departure fixed (or locked) → an arrival in range of it
  const fixedDep = q.depFixed || q.lockedDep;
  const deps: Airport[] = fixedDep
    ? [fixedDep]
    : q.depCode === ANY
      ? (() => {
          const seen = new Set<string>();
          const out: Airport[] = [];
          for (let i = 0; i < MAX_DEP_ATTEMPTS * 3 && out.length < MAX_DEP_ATTEMPTS; i++) {
            const a = spreadPick(depPool, (x) => x);
            if (!seen.has(a.icao)) {
              seen.add(a.icao);
              out.push(a);
            }
          }
          return out;
        })()
      : sample(depPool, MAX_DEP_ATTEMPTS);

  for (const dep of deps) {
    const inRange: [Airport, number][] = [];
    for (const a of arrPool) {
      if (a.icao === dep.icao) continue;
      const d = haversineNm(dep.lat, dep.lon, a.lat, a.lon);
      if (inWindow(d)) inRange.push([a, d]);
    }
    if (inRange.length) {
      const [arr, dist] = pickArr(inRange);
      return { ok: true, dep, arr, dist };
    }
  }
  if (fixedDep) return { ok: false, error: `No arrival airports between ${win} from ${fixedDep.icao} match these settings.` };
  return { ok: false, error: `Couldn't find a route between ${win} for the ${ac.name} with these settings. Try another region, flight length or distance limit.` };
}

// ------------------------------------------------------------------ a whole flight
export interface Flight {
  id: string;
  aircraft: string;
  dep: Airport;
  arr: Airport;
  distanceNm: number;
  eteH: number;
  eteMin: number; // total minutes, rounded
  haul: HaulId;
  cruiseAltFt: number;
  cruiseKt: number;
  fuelLb: number;
  fuelCapLb: number;
  fuelPct: number;
  rangePct: number;
  flightNo: string;
  warnings: string[];
}

export function flightNumber(dep: Airport, arr: Airport): string {
  const n = (crc32(dep.icao + arr.icao) % 9000) + 1000;
  return `FG-${dep.icao.slice(0, 2)}${arr.icao.slice(0, 2)}-${n}`;
}

/** Typical cruise altitude for this leg: the aircraft's usual level, lower on short legs. */
export function cruiseAltitude(ac: Aircraft, distNm: number): number {
  const cap = ac.cruiseKt > 300
    ? distNm < 200 ? 24000 : distNm < 500 ? 30000 : distNm < 1000 ? 34000 : Infinity
    : distNm < 60 ? 4500 : distNm < 150 ? 6500 : distNm < 300 ? 8500 : Infinity;
  return Math.min(ac.cruiseAltFt, cap);
}

export function makeFlight(dep: Airport, arr: Airport, distNm: number, ac: Aircraft): Flight {
  const eteH = distNm / ac.cruiseKt;
  const fuelLb = eteH * ac.fuelPph;
  const rangePct = (distNm / ac.rangeNm) * 100;
  const warnings: string[] = [];
  if (rangePct > 100) warnings.push(`Route is ${U.nm(distNm - ac.rangeNm)} beyond the aircraft's range.`);
  for (const a of [dep, arr]) {
    if (runwayFor(a, ac) < ac.minRunwayFt) warnings.push(`${a.icao} has no ${ac.paved ? 'paved ' : ''}runway of ${U.m(ac.minRunwayFt)} or more.`);
  }
  return {
    id: `${dep.icao}-${arr.icao}-${Math.random().toString(36).slice(2, 8)}`,
    aircraft: ac.name,
    dep,
    arr,
    distanceNm: distNm,
    eteH,
    eteMin: Math.round(eteH * 60),
    haul: haulOf(ac, distNm),
    cruiseAltFt: cruiseAltitude(ac, distNm),
    cruiseKt: ac.cruiseKt,
    fuelLb,
    fuelCapLb: ac.fuelCapLb,
    fuelPct: (fuelLb / ac.fuelCapLb) * 100,
    rangePct,
    flightNo: flightNumber(dep, arr),
    warnings,
  };
}

// ------------------------------------------------------------------ a set of 1–10 flights
export const MAX_FLIGHTS = 10;

export interface SetRequest {
  aircraft: Aircraft;
  haul: HaulChoice;
  count: number;
  from: string; // continent code or ANY
  to: string;
  depCountry: string;
  arrCountry: string;
  minNm: number; // 0 = no limit
  maxNm: number; // 0 = aircraft max
  cargo: boolean;
  majorOnly: boolean;
  lock: boolean;
  lockedDep: Airport | null;
  depCode: string; // fixed airport (ICAO or IATA), '' = none
  arrCode: string;
}

export interface SetResult {
  flights: Flight[];
  requested: number;
  /** Set when nothing could be generated. */
  error?: string;
  /** Short explanation when fewer flights than requested came back, or a notice. */
  note?: string;
  lockedDep: Airport | null;
}

export function generateSet(idx: AirportIndex, req: SetRequest): SetResult {
  const ac = req.aircraft;
  const count = Math.min(Math.max(Math.round(req.count) || 1, 1), MAX_FLIGHTS);
  const fail = (error: string): SetResult => ({ flights: [], requested: count, error, lockedDep: req.lockedDep });

  const lookup = (code: string, label: string): Airport | null | string => {
    const c = code.trim().toUpperCase();
    if (!c) return null;
    return idx.byCode.get(c) || `${label} airport “${c}” isn't in the airport list. Use a 4-letter ICAO code (LPPT) or a 3-letter IATA code (LIS).`;
  };
  const depFixed = lookup(req.depCode, 'Departure');
  if (typeof depFixed === 'string') return fail(depFixed);
  const arrFixed = lookup(req.arrCode, 'Arrival');
  if (typeof arrFixed === 'string') return fail(arrFixed);

  // Both ends fixed: one possible route, flight length doesn't apply
  if (depFixed && arrFixed) {
    const r = findRoute(idx, { aircraft: ac, depCode: ANY, arrCode: ANY, minNm: 0, maxNm: Infinity, depCountry: '', arrCountry: '', cargo: false, majorOnly: false, lockedDep: null, depFixed, arrFixed });
    if (!r.ok) return fail(r.error);
    const f = makeFlight(r.dep, r.arr, r.dist, ac);
    return {
      flights: [f],
      requested: count,
      lockedDep: req.lock ? r.dep : null,
      note: count > 1 ? `Both airports are fixed, so there is only one route (a ${HAULS[f.haul].label.toLowerCase()} flight).` : undefined,
    };
  }

  // Flight-length windows, intersected with the user's own distance limits
  const windows = haulWindows(ac);
  const userMin = Math.max(0, req.minNm || 0);
  const userMax = req.maxNm > 0 ? Math.min(req.maxNm, ac.rangeNm) : ac.rangeNm;
  if (userMin >= userMax) return fail(`The distance limits (${U.int(userMin)}–${U.nm(userMax)}) leave no room for a flight with the ${ac.name} (range ${U.nm(ac.rangeNm)}).`);

  const usable = (id: HaulId) => {
    const w = windows[id];
    return w.ok && Math.max(w.minNm, userMin) < Math.min(w.maxNm, userMax);
  };
  let hauls: HaulId[];
  if (req.haul === 'mix') {
    hauls = HAUL_IDS.filter(usable);
    if (!hauls.length) return fail(`No flight length fits the distance limits ${U.int(userMin)}–${U.nm(userMax)} for the ${ac.name}.`);
  } else {
    const w = windows[req.haul];
    if (!w.ok) return fail(w.reason!);
    if (!usable(req.haul)) {
      return fail(`${HAULS[req.haul].label} for the ${ac.name} is ${U.int(w.minNm)}–${U.nm(w.maxNm)}, which doesn't overlap your distance limits ${U.int(userMin)}–${U.nm(userMax)}.`);
    }
    hauls = [req.haul];
  }

  // Mix: deal the available lengths out evenly (shuffled), so a set really is mixed
  const plan: HaulId[] = [];
  while (plan.length < count) plan.push(...sample(hauls, hauls.length));
  plan.length = count;

  const worldwide = req.from === ANY || req.to === ANY;
  const flights: Flight[] = [];
  const seen = new Set<string>();
  let locked = req.lock ? req.lockedDep : null;
  let lastErr = '';
  const failedHauls = new Set<HaulId>();

  for (let slot = 0; slot < count; slot++) {
    let haul = plan[slot];
    let done = false;
    for (let attempt = 0; attempt < 8 && !done; attempt++) {
      // A Mix slot whose length keeps failing borrows another available length
      if (failedHauls.has(haul) && req.haul === 'mix') {
        const alt = hauls.filter((h) => !failedHauls.has(h));
        if (!alt.length) break;
        haul = pick(alt);
      }
      const w = windows[haul];
      const r = findRoute(idx, {
        aircraft: ac,
        depCode: req.from,
        arrCode: req.to,
        minNm: Math.max(w.minNm, userMin),
        maxNm: Math.min(w.maxNm, userMax),
        depCountry: req.depCountry,
        arrCountry: req.arrCountry,
        cargo: req.cargo && ac.cargo,
        majorOnly: req.majorOnly,
        lockedDep: locked,
        depFixed,
        arrFixed,
      });
      if (!r.ok) {
        lastErr = r.error;
        // A region-specific miss with "Any" is worth retrying; a hard "nothing fits" isn't
        if (!worldwide && attempt >= 1) failedHauls.add(haul);
        if (worldwide && attempt >= 5) failedHauls.add(haul);
        continue;
      }
      const key = `${r.dep.icao}>${r.arr.icao}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (req.lock && !locked) locked = r.dep;
      flights.push(makeFlight(r.dep, r.arr, r.dist, ac));
      done = true;
    }
  }

  if (!flights.length) return fail(lastErr || 'No flight matches these settings.');
  let note: string | undefined;
  if (flights.length < count) {
    note = `${flights.length} of ${count} flights — no more different routes match these settings.`;
  }
  return { flights, requested: count, note, lockedDep: req.lock ? locked : null };
}

export const regionLabel = (code: string, country: string, countryName: (c: string) => string) =>
  country ? (code === ANY ? countryName(country) : `${continentName(code)} · ${countryName(country)}`) : code === ANY ? 'Anywhere' : continentName(code);
