import { AIRCRAFT_BY_NAME, continentName } from './engine/aircraft.ts';
import type { Airport } from './engine/airports.ts';
import { HAULS, runwayFor, type Flight } from './engine/generate.ts';
import * as U from './engine/units.ts';

export const codes = (a: Airport) => (a.iata ? `${a.icao} / ${a.iata}` : a.icao);
export const place = (a: Airport) => [a.city, a.country].filter(Boolean).join(', ') || '—';

export function runwayText(a: Airport): string {
  if (!a.runwayFt) return '—';
  if (a.pavedFt && a.pavedFt >= a.runwayFt) return `${U.m(a.pavedFt)} paved`;
  if (a.pavedFt) return `${U.m(a.pavedFt)} paved / ${U.m(a.runwayFt)} unpaved`;
  return `${U.m(a.runwayFt)} unpaved`;
}

export const typeText = (a: Airport) => ({ large: 'Large airport', medium: 'Medium airport', small: 'Small airfield' })[a.type];

export const cruiseText = (f: Flight) => `${U.int(f.cruiseAltFt)} ft · ${U.speed(f.cruiseKt)}`;

export function flightText(f: Flight, n?: number): string {
  const head = n ? `FLIGHT ${n} — ` : 'FLIGHT PLAN — ';
  const line = (tag: string, a: Airport) =>
    `${tag}  ${codes(a)}  ${a.name}\n     ${place(a)}\n     Runway ${runwayText(a)}  ·  ${a.lat.toFixed(4)}, ${a.lon.toFixed(4)}\n`;
  return (
    `${head}${f.aircraft}  (${f.flightNo})  ·  ${HAULS[f.haul].label}\n` +
    line('DEP', f.dep) +
    line('ARR', f.arr) +
    `DIST ${U.nm(f.distanceNm)}   ETE ${U.hmMin(f.eteMin)}   CRUISE ${cruiseText(f)}\n` +
    `FUEL ~${U.kg(f.fuelLb)}  (${Math.round(f.fuelPct)}% of ${U.kg(f.fuelCapLb)})\n`
  );
}

export function runwayOk(f: Flight, a: Airport) {
  const ac = AIRCRAFT_BY_NAME[f.aircraft];
  return !ac || runwayFor(a, ac) >= ac.minRunwayFt;
}

export const contName = (a: Airport) => continentName(a.continent);
