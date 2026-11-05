// The validated airport list: decoding the bundled snapshot, indexing it, searching it,
// and rebuilding it from the two source databases (Settings › Refresh database).

import { haversineNm } from './geo.ts';
import { ANY } from './aircraft.ts';

export type AirportType = 'large' | 'medium' | 'small';

export interface Airport {
  icao: string;
  iata: string;
  name: string;
  city: string;
  country: string;
  continent: string;
  type: AirportType;
  lat: number;
  lon: number;
  /** Longest open landplane runway, any surface (ft). */
  runwayFt: number;
  /** Longest open paved runway (ft). */
  pavedFt: number;
}

export interface BuildStats {
  candidates: number;
  no_icao: number;
  not_in_icao_db: number;
  position_mismatch: number;
  closed: number;
  no_runway: number;
  kept: number;
}

export interface AirportDoc {
  version: number;
  built: string;
  source: string;
  stats: BuildStats;
  fields: string[];
  airports: (string | number)[][];
}

const TYPES: AirportType[] = ['large', 'medium', 'small'];

export function decode(doc: AirportDoc): Airport[] {
  return doc.airports.map((r) => ({
    icao: r[0] as string,
    iata: r[1] as string,
    name: r[2] as string,
    city: r[3] as string,
    country: r[4] as string,
    continent: r[5] as string,
    type: TYPES[r[6] as number] ?? 'small',
    lat: r[7] as number,
    lon: r[8] as number,
    runwayFt: r[9] as number,
    pavedFt: r[10] as number,
  }));
}

export interface AirportIndex {
  all: Airport[];
  byContinent: Map<string, Airport[]>;
  /** ICAO codes, plus IATA codes that belong to exactly one airport. */
  byCode: Map<string, Airport>;
  countries: string[];
}

export function buildIndex(all: Airport[]): AirportIndex {
  const byContinent = new Map<string, Airport[]>([[ANY, all]]);
  for (const a of all) {
    let l = byContinent.get(a.continent);
    if (!l) byContinent.set(a.continent, (l = []));
    l.push(a);
  }
  const byCode = new Map<string, Airport>();
  for (const a of all) byCode.set(a.icao, a);
  const iataCount = new Map<string, number>();
  for (const a of all) if (a.iata) iataCount.set(a.iata, (iataCount.get(a.iata) || 0) + 1);
  for (const a of all) if (a.iata && iataCount.get(a.iata) === 1 && !byCode.has(a.iata)) byCode.set(a.iata, a);
  const countries = [...new Set(all.map((a) => a.country).filter(Boolean))].sort();
  return { all, byContinent, byCode, countries };
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Airport search for the departure / arrival boxes: code first, then name and city. */
export function searchAirports(idx: AirportIndex, query: string, limit = 8): Airport[] {
  const q = fold(query.trim());
  if (q.length < 2) return [];
  const Q = q.toUpperCase();
  const scored: [number, Airport][] = [];
  for (const a of idx.all) {
    let s = 0;
    if (a.icao === Q) s = 100;
    else if (a.iata === Q) s = 95;
    else if (a.icao.startsWith(Q)) s = 70;
    else {
      const name = fold(a.name);
      const city = fold(a.city);
      if (city.startsWith(q)) s = 60;
      else if (name.startsWith(q)) s = 55;
      else if (name.includes(q) || city.includes(q)) s = 40;
    }
    if (s) {
      if (a.type === 'large') s += 6;
      else if (a.type === 'medium') s += 3;
      scored.push([s, a]);
    }
  }
  scored.sort((x, y) => y[0] - x[0] || x[1].icao.localeCompare(y[1].icao));
  return scored.slice(0, limit).map((x) => x[1]);
}

// ------------------------------------------------------------------ rebuild from sources
export const SOURCE_URLS = {
  airports: 'https://raw.githubusercontent.com/davidmegginson/ourairports-data/main/airports.csv',
  runways: 'https://raw.githubusercontent.com/davidmegginson/ourairports-data/main/runways.csv',
  icao: 'https://raw.githubusercontent.com/mwgg/Airports/master/airports.json',
};

const VALID_TYPES: Record<string, number> = { large_airport: 0, medium_airport: 1, small_airport: 2 };
const PAVED = ['ASP', 'CON', 'BIT', 'PEM', 'PAV', 'MAC', 'TAR', 'SEAL', 'HARD', 'COP', 'TARMAC', 'CEMENT', 'BET'];
const EXCLUDED = ['WATER', 'ICE', 'SNOW'];
const COORD_MATCH_NM = 10;
const SMALL_FIELD_MAX_RW = 13000;

/** RFC-4180 CSV → array of objects keyed by the header row. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else q = false;
      } else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      rows.push(row);
      row = [];
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  const head = rows.shift() || [];
  return rows
    .filter((r) => r.length > 1)
    .map((r) => {
      const o: Record<string, string> = {};
      head.forEach((h, k) => (o[h] = r[k] ?? ''));
      return o;
    });
}

export function buildFromSources(airportsCsv: string, runwaysCsv: string, icaoJson: string, built = new Date().toISOString().slice(0, 10)): AirportDoc {
  const icaoDb = JSON.parse(icaoJson) as Record<string, { lat: number; lon: number }>;
  const anyRw = new Map<string, number>();
  const pavedRw = new Map<string, number>();
  for (const r of parseCsv(runwaysCsv)) {
    if ((r.closed || '0').trim() === '1') continue;
    const s = (r.surface || '').trim().toUpperCase();
    if (EXCLUDED.some((x) => s.includes(x))) continue;
    const L = Math.trunc(parseFloat(r.length_ft || '0')) || 0;
    const ref = (r.airport_ref || '').trim();
    if (!ref || L <= 0) continue;
    anyRw.set(ref, Math.max(anyRw.get(ref) || 0, L));
    if (PAVED.some((p) => s.startsWith(p))) pavedRw.set(ref, Math.max(pavedRw.get(ref) || 0, L));
  }
  const stats: BuildStats = { candidates: 0, no_icao: 0, not_in_icao_db: 0, position_mismatch: 0, closed: 0, no_runway: 0, kept: 0 };
  const out: (string | number)[][] = [];
  const seen = new Set<string>();
  for (const r of parseCsv(airportsCsv)) {
    if (!(r.type in VALID_TYPES)) continue;
    stats.candidates++;
    const icao = (r.icao_code || '').trim().toUpperCase();
    if (!/^[A-Z]{4}$/.test(icao) || seen.has(icao)) {
      stats.no_icao++;
      continue;
    }
    const ref = icaoDb[icao];
    if (!ref) {
      stats.not_in_icao_db++;
      continue;
    }
    const lat = parseFloat(r.latitude_deg);
    const lon = parseFloat(r.longitude_deg);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || haversineNm(lat, lon, +ref.lat, +ref.lon) > COORD_MATCH_NM) {
      stats.position_mismatch++;
      continue;
    }
    const name = (r.name || '').trim();
    if (/\bclosed\b|abandoned|\(duplicate\)/i.test(name)) {
      stats.closed++;
      continue;
    }
    const id = (r.id || '').trim();
    let rw = anyRw.get(id) || 0;
    let pv = pavedRw.get(id) || 0;
    if (r.type === 'small_airport' && rw > SMALL_FIELD_MAX_RW) rw = pv = 0;
    if (rw <= 0) {
      stats.no_runway++;
      continue;
    }
    let iata = (r.iata_code || '').trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(iata)) iata = '';
    seen.add(icao);
    out.push([icao, iata, name, (r.municipality || '').trim(), (r.iso_country || '').trim(), (r.continent || '').trim(), VALID_TYPES[r.type], +lat.toFixed(5), +lon.toFixed(5), rw, pv]);
  }
  stats.kept = out.length;
  out.sort((a, b) => (a[0] as string).localeCompare(b[0] as string));
  return {
    version: 2,
    built,
    source: 'OurAirports (CC0) cross-checked with mwgg/Airports (MIT)',
    stats,
    fields: ['icao', 'iata', 'name', 'city', 'country', 'continent', 'type', 'lat', 'lon', 'runwayFt', 'pavedFt'],
    airports: out,
  };
}
