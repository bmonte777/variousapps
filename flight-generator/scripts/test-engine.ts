// Engine tests: flight-length limits for every aircraft, filters, fixed airports and the
// airport builder. Run: node --experimental-strip-types scripts/test-engine.ts [sources folder]
import { readFileSync, existsSync } from 'node:fs';
import { AIRCRAFT, AIRCRAFT_BY_NAME, ANY, enduranceH } from '../src/lib/engine/aircraft.ts';
import { buildIndex, decode, buildFromSources, searchAirports, type AirportDoc } from '../src/lib/engine/airports.ts';
import { generateSet, haulWindows, HAULS, HAUL_IDS, runwayFor, type SetRequest } from '../src/lib/engine/generate.ts';

let fails = 0;
const ok = (cond: unknown, msg: string) => {
  if (!cond) {
    fails++;
    console.log('  ✗', msg);
  }
};

const doc = JSON.parse(readFileSync(new URL('../public/airports.json', import.meta.url), 'utf8')) as AirportDoc;
const idx = buildIndex(decode(doc));
console.log(`${idx.all.length} airports, ${idx.countries.length} countries`);

const base = (over: Partial<SetRequest>): SetRequest => ({
  aircraft: AIRCRAFT[0], haul: 'mix', count: 10, from: ANY, to: ANY, depCountry: '', arrCountry: '',
  minNm: 0, maxNm: 0, cargo: false, majorOnly: false, lock: false, lockedDep: null, depCode: '', arrCode: '', ...over,
});

// 1. every aircraft × every flight length
console.log('\nAircraft          endurance  short  medium  long');
for (const ac of AIRCRAFT) {
  const w = haulWindows(ac);
  const row: string[] = [];
  for (const h of HAUL_IDS) {
    const r = generateSet(idx, base({ aircraft: ac, haul: h }));
    if (!w[h].ok) {
      ok(r.error && r.flights.length === 0, `${ac.name} ${h} should be refused`);
      row.push('  —  ');
      continue;
    }
    ok(r.flights.length > 0, `${ac.name} ${h}: ${r.error}`);
    for (const f of r.flights) {
      const hrs = f.distanceNm / ac.cruiseKt;
      ok(hrs >= HAULS[h].minH - 1e-9 && hrs <= HAULS[h].maxH + 1e-9, `${ac.name} ${h}: ${hrs.toFixed(2)} h out of window`);
      ok(f.distanceNm <= ac.rangeNm + 1e-6, `${ac.name} beyond range`);
      ok(runwayFor(f.dep, ac) >= ac.minRunwayFt && runwayFor(f.arr, ac) >= ac.minRunwayFt, `${ac.name} runway too short`);
      ok(/^[A-Z]{4}$/.test(f.dep.icao) && /^[A-Z]{4}$/.test(f.arr.icao), 'bad code');
      ok(f.haul === h, `${ac.name} haul label ${f.haul} ≠ ${h}`);
      ok(f.warnings.length === 0, `${ac.name} unexpected warning ${f.warnings}`);
    }
    row.push(String(r.flights.length).padStart(4) + ' ');
  }
  console.log(`${ac.name.padEnd(28).slice(0, 28)} ${enduranceH(ac).toFixed(1).padStart(4)} h ${row.join('  ')}`);
}

// 2. Mix really mixes
const mix = generateSet(idx, base({ aircraft: AIRCRAFT_BY_NAME['Airbus A350-900'], haul: 'mix', count: 9 }));
const kinds = new Set(mix.flights.map((f) => f.haul));
ok(kinds.size === 3, `A350 mix should give all three lengths, got ${[...kinds]}`);
const mixDraco = generateSet(idx, base({ aircraft: AIRCRAFT_BY_NAME['Draco X'], haul: 'mix', count: 10 }));
ok(mixDraco.flights.every((f) => f.haul !== 'long'), 'Draco X mix must never be long');
console.log(`\nMix A350: ${mix.flights.map((f) => f.haul[0]).join('')}   Mix Draco X: ${mixDraco.flights.map((f) => f.haul[0]).join('')}`);
const refused = generateSet(idx, base({ aircraft: AIRCRAFT_BY_NAME['Draco X'], haul: 'long' }));
console.log('Draco X long →', refused.error);

// 3. filters
const lis = generateSet(idx, base({ aircraft: AIRCRAFT_BY_NAME['Airbus A320-212'], depCode: 'LIS', haul: 'short', count: 5 }));
ok(lis.flights.every((f) => f.dep.icao === 'LPPT'), 'IATA LIS should fix LPPT');
const both = generateSet(idx, base({ depCode: 'LPPT', arrCode: 'KJFK', count: 5 }));
ok(both.flights.length === 1 && !!both.note, 'both fixed → one flight + note');
console.log('Both fixed →', both.note);
const bad = generateSet(idx, base({ depCode: 'WS13' }));
ok(!!bad.error, 'unknown code refused');
const locked = generateSet(idx, base({ aircraft: AIRCRAFT_BY_NAME['Airbus A320-212'], lock: true, from: 'EU', to: 'EU', haul: 'short', count: 6 }));
ok(new Set(locked.flights.map((f) => f.dep.icao)).size === 1 && locked.lockedDep?.icao === locked.flights[0].dep.icao, 'lock departure');
const major = generateSet(idx, base({ aircraft: AIRCRAFT_BY_NAME['Cessna 182'], majorOnly: true, haul: 'short', from: 'EU', to: 'EU' }));
ok(major.flights.every((f) => f.dep.iata && f.arr.iata), 'major only');
const cargo = generateSet(idx, base({ aircraft: AIRCRAFT_BY_NAME['Boeing 777F'], cargo: true, haul: 'long', count: 5 }));
ok(cargo.flights.length > 0, 'cargo long');
const pt = generateSet(idx, base({ aircraft: AIRCRAFT_BY_NAME['Airbus A320-212'], depCountry: 'PT', haul: 'medium', count: 5 }));
ok(pt.flights.every((f) => f.dep.country === 'PT'), 'country filter');
const lim = generateSet(idx, base({ aircraft: AIRCRAFT_BY_NAME['Airbus A350-900'], haul: 'long', minNm: 0, maxNm: 1500 }));
ok(!!lim.error, 'long + max 1500 nm must be refused');
console.log('Long + max 1500 nm →', lim.error);
const q400 = generateSet(idx, base({ aircraft: AIRCRAFT_BY_NAME['Bombardier Dash 8 Q400'], haul: 'short', from: ANY, to: 'OC', count: 10 }));
ok(q400.flights.length === 10, `Q400 any→Oceania full set (${q400.flights.length})`);
console.log('Search "lisbon" →', searchAirports(idx, 'lisbon').map((a) => a.icao).join(' '), '| "fco" →', searchAirports(idx, 'fco')[0]?.icao);

// 4. builder parity with the Python build
const src = process.argv[2];
if (src && existsSync(`${src}/oa_airports.csv`)) {
  const t = Date.now();
  const d2 = buildFromSources(readFileSync(`${src}/oa_airports.csv`, 'utf8'), readFileSync(`${src}/oa_runways.csv`, 'utf8'), readFileSync(`${src}/mwgg_airports.json`, 'utf8'), doc.built);
  ok(JSON.stringify(d2.airports) === JSON.stringify(doc.airports), `TS builder differs from bundled list (${d2.airports.length} vs ${doc.airports.length})`);
  console.log(`TS builder: ${d2.airports.length} airports in ${Date.now() - t} ms, identical: ${JSON.stringify(d2.airports) === JSON.stringify(doc.airports)}`);
}

console.log(fails ? `\n${fails} FAILED` : '\nAll engine tests passed');
process.exit(fails ? 1 : 0);
