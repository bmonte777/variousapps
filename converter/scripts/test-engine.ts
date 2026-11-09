// Engine checks. Run in CI before any build; a failure stops the release.
import { CATEGORIES, Decimal, convert, formatDecimal, getUnit, parseQuery, parseNumber } from '../src/engine';
import { sameDim } from '../src/engine/types';

let failed = 0, passed = 0;
const fail = (msg: string) => { failed++; console.error('FAIL  ' + msg); };
const ok = () => { passed++; };

function near(actual: Decimal, expected: string, rel = '1e-9', label = '') {
  const e = new Decimal(expected);
  const tol = e.isZero() ? new Decimal(rel) : e.abs().mul(rel);
  if (actual.sub(e).abs().gt(tol)) fail(`${label}: got ${actual.toSignificantDigits(15)} expected ${expected}`);
  else ok();
}
function u(uid: string) {
  const x = getUnit(uid);
  if (!x) throw new Error('missing unit ' + uid);
  return x;
}
function c(v: string, from: string, to: string) { return convert(v, u(from), u(to)); }

// ---- reference values (official definitions and widely published conversions) ----
const refs: [string, string, string, string][] = [
  // value, from, to, expected
  ['1', 'length.mi', 'length.km', '1.609344'],
  ['1', 'length.in', 'length.mm', '25.4'],
  ['1', 'length.nmi', 'length.m', '1852'],
  ['1', 'length.ftus', 'length.m', '0.3048006096012192'],
  ['1', 'length.ly', 'length.km', '9460730472580.8'],
  ['1', 'length.pc', 'length.ly', '3.261563777167433'],
  ['1', 'length.au', 'length.km', '149597870.7'],
  ['1', 'area.ac', 'area.m2', '4046.8564224'],
  ['1', 'area.ha', 'area.ac', '2.4710538146717'],
  ['1', 'volume.galus', 'volume.l', '3.785411784'],
  ['1', 'volume.galuk', 'volume.l', '4.54609'],
  ['1', 'volume.galus', 'volume.galuk', '0.8326741846289889'],
  ['1', 'volume.cupus', 'volume.ml', '236.5882365'],
  ['1', 'volume.tbspus', 'volume.tspus', '3'],
  ['1', 'mass.lb', 'mass.kg', '0.45359237'],
  ['1', 'mass.lb', 'mass.oz', '16'],
  ['1', 'mass.st', 'mass.lb', '14'],
  ['1', 'mass.ton', 'mass.lb', '2000'],
  ['1', 'mass.lton', 'mass.lb', '2240'],
  ['1', 'mass.ozt', 'mass.g', '31.1034768'],
  ['100', 'temperature.c', 'temperature.f', '212'],
  ['0', 'temperature.c', 'temperature.k', '273.15'],
  ['-40', 'temperature.c', 'temperature.f', '-40'],
  ['32', 'temperature.f', 'temperature.c', '0'],
  ['0', 'temperature.k', 'temperature.c', '-273.15'],
  ['0', 'temperature.k', 'temperature.r', '0'],
  ['100', 'temperature.c', 'temperature.re', '80'],
  ['100', 'temperature.c', 'temperature.de', '0'],
  ['100', 'temperature.c', 'temperature.n', '33'],
  ['100', 'temperature.c', 'temperature.ro', '60'],
  ['1', 'time.h', 'time.s', '3600'],
  ['1', 'time.yr', 'time.d', '365.2425'],
  ['1', 'time.wk', 'time.h', '168'],
  ['1', 'speed.mph', 'speed.kmh', '1.609344'],
  ['1', 'speed.kn', 'speed.kmh', '1.852'],
  ['100', 'speed.kmh', 'speed.ms', '27.77777777777778'],
  ['180', 'angle.deg', 'angle.rad', '3.141592653589793'],
  ['1', 'angle.turn', 'angle.deg', '360'],
  ['1', 'angle.deg', 'angle.arcsec', '3600'],
  ['400', 'angle.grad', 'angle.deg', '360'],
  ['1', 'pressure.atm', 'pressure.pa', '101325'],
  ['1', 'pressure.bar', 'pressure.psi', '14.503773773022'],
  ['1', 'pressure.atm', 'pressure.mmhg', '760.0000000000001'],
  ['1', 'pressure.atm', 'pressure.torr', '760'],
  ['29.92', 'pressure.inhg', 'pressure.hpa', '1013.2'],
  ['1', 'energy.kcal', 'energy.kj', '4.184'],
  ['1', 'energy.kwh', 'energy.mj', '3.6'],
  ['1', 'energy.btu', 'energy.j', '1055.05585262'],
  ['1', 'energy.ev', 'energy.j', '1.602176634e-19'],
  ['1', 'power.hp', 'power.w', '745.6998715822702'],
  ['1', 'power.ps', 'power.w', '735.49875'],
  ['1', 'power.tr', 'power.kw', '3.516852842066667'],
  ['1', 'data.gb', 'data.mb', '1000'],
  ['1', 'data.gib', 'data.mib', '1024'],
  ['1', 'data.b', 'data.bit', '8'],
  ['1', 'data.gb', 'data.gib', '0.9313225746154785'],
  ['8', 'fuel.l100', 'fuel.kml', '12.5'],
  ['30', 'fuel.mpgus', 'fuel.l100', '7.84048'],
  ['30', 'fuel.mpguk', 'fuel.mpgus', '24.98'],
];
for (const [v, a, b, e] of refs) near(c(v, a, b), e, '1e-5', `${v} ${a} -> ${b}`);

// ---- structure: every unit shares its category's dimension, ids and symbols are sane ----
for (const cat of CATEGORIES) {
  if (!cat.units.length) fail(`${cat.id} has no units`);
  if (!cat.units.some((x) => x.id === cat.defaultFrom)) fail(`${cat.id}: defaultFrom ${cat.defaultFrom} missing`); else ok();
  if (!cat.units.some((x) => x.id === cat.defaultTo)) fail(`${cat.id}: defaultTo ${cat.defaultTo} missing`); else ok();
  for (const x of cat.units) {
    if (!sameDim(x.dim, cat.dim)) fail(`${x.uid} dimension differs from category`); else ok();
    if (x.f.isZero() || !x.f.isFinite()) fail(`${x.uid} has a bad factor`); else ok();
  }
}

// ---- round trip: A -> B -> A returns the start, for every pair in every category ----
for (const cat of CATEGORIES) {
  const samples = ['1', '37.5', '0.0042', '12345'];
  for (const a of cat.units) for (const b of cat.units) for (const s of samples) {
    const back = convert(convert(s, a, b), b, a);
    const e = new Decimal(s);
    if (back.sub(e).abs().gt(e.abs().mul('1e-25'))) { fail(`round trip ${s} ${a.uid} -> ${b.uid}`); break; }
    ok();
  }
}

// ---- number formatting and parsing ----
const f = (x: string, sig = 10, d: 'comma' | 'point' = 'comma') => formatDecimal(new Decimal(x), { sig, decimal: d });
const eq = (a: string, b: string, l: string) => (a === b ? ok() : fail(`${l}: got "${a}" expected "${b}"`));
eq(f('1609.344'), '1 609,344', 'format comma');
eq(f('1609.344', 10, 'point'), '1,609.344', 'format point');
eq(f('0.1'), '0,1', 'no float noise');
eq(f('0.30000000000000004', 10), '0,3', 'sig digits');
eq(f('1e-9'), '1×10⁻⁹', 'small number');
eq(f('-12.5'), '−12,5', 'negative');
const p = (t: string, d: 'comma' | 'point' = 'comma') => parseNumber(t, d)?.toString();
eq(String(p('26,2')), '26.2', 'parse comma');
eq(String(p('1.234,5')), '1234.5', 'parse both marks');
eq(String(p('1,234.5', 'point')), '1234.5', 'parse point');
eq(String(p('abc')), 'undefined', 'parse junk');

// ---- sentences ----
function q(t: string) { const r = parseQuery(t, 'point'); if (!r.ok) throw new Error(`${t}: ${r.error}`); if (!r.parsed) throw new Error(`${t}: compound`); return r.parsed; }
{
  const a = q('26.2 mi to km');
  eq(a.from.uid, 'length.mi', 'sentence from'); eq(a.to?.uid ?? '', 'length.km', 'sentence to');
  near(convert(a.value, a.from, a.to!), '42.1648128', '1e-9', 'marathon');
}
{
  const a = q('5 ft 3 in to cm');
  eq(String(a.mixed), 'true', 'mixed flag');
  near(convert(a.value, a.from, a.to!), '160.02', '1e-9', '5 ft 3 in');
}
{ const a = q('60 mph in km/h'); near(convert(a.value, a.from, a.to!), '96.56064', '1e-9', 'in as separator'); }
{ const a = q('3 in to cm'); near(convert(a.value, a.from, a.to!), '7.62', '1e-9', '3 in to cm'); }
{ const a = q('72 degF to degC'); near(convert(a.value, a.from, a.to!), '22.2222222222222', '1e-9', 'degF'); }
{ const a = q('1 gallon to litres'); eq(a.from.uid, 'volume.galus', 'gallon is US by default'); }
{ const a = q('2 kg'); eq(String(a.to), 'undefined', 'no target'); }
for (const bad of ['5 ft to kg', 'hello', '5 zorks to cm']) {
  const r = parseQuery(bad, 'point');
  if (r.ok) fail(`"${bad}" should not parse`); else ok();
}

// ---- more reference values ----
const refs2: [string, string, string, string][] = [
  ['1', 'force.lbf', 'force.n', '4.4482216152605'], ['1', 'force.kgf', 'force.n', '9.80665'], ['1', 'torque.lbfft', 'torque.nm', '1.3558179483314'],
  ['1', 'density.gcm3', 'density.kgm3', '1000'], ['1', 'density.lbft3', 'density.kgm3', '16.01846337396'], ['1', 'frequency.rpm', 'frequency.hz', '0.0166666666666667'],
  ['1', 'acceleration.g', 'acceleration.ms2', '9.80665'], ['1', 'flowvol.galmin', 'flowvol.lmin', '3.785411784'], ['1', 'flowvol.ft3min', 'flowvol.ls', '0.47194745'],
  ['1', 'dynvisc.cp', 'dynvisc.pas', '0.001'], ['1', 'kinvisc.cst', 'kinvisc.m2s', '1e-6'], ['1', 'thermcond.btu', 'thermcond.wmk', '1.7307346'],
  ['1', 'specheat.btulb', 'specheat.jkgk', '4186.8'], ['10', 'tempdiff.dc', 'tempdiff.df', '18'], ['5', 'pace.minkm', 'pace.minmi', '8.04672'],
  ['1', 'current.a', 'current.ma', '1000'], ['1', 'voltage.kv', 'voltage.v', '1000'], ['1', 'resistance.kohm', 'resistance.ohm', '1000'],
  ['1', 'capacitance.uf', 'capacitance.nf', '1000'], ['1', 'charge.ah', 'charge.c', '3600'], ['1', 'charge.mah', 'charge.c', '3.6'],
  ['1', 'fluxdensity.t', 'fluxdensity.g', '10000'], ['1000', 'hfield.oe', 'hfield.am', '79577.4715459477'],
  ['1', 'illuminance.fc', 'illuminance.lx', '10.7639104167097'], ['1', 'luminance.fl', 'luminance.nit', '3.4262590996353'], ['1', 'activity.ci', 'activity.bq', '3.7e10'],
  ['1', 'absdose.gy', 'absdose.rad', '100'], ['1', 'eqdose.sv', 'eqdose.rem', '100'], ['1', 'exposure.r', 'exposure.ckg', '2.58e-4'],
  ['1', 'molarity.moll', 'molarity.mmoll', '1000'], ['100', 'massconc.mgdl', 'massconc.gl', '1'], ['1', 'massfrac.pct', 'massfrac.ppm', '10000'],
  ['1', 'datarate.mbs', 'datarate.mbit', '8'], ['100', 'datarate.mbit', 'datarate.mbs', '12.5'],
  ['1', 'hlength.covado', 'hlength.cm', '66'], ['1', 'hlength.shaku', 'hlength.cm', '30.3030303'], ['1', 'hmass.arroba', 'hmass.kg', '14.688'],
  ['1', 'hmass.tola', 'hmass.g', '11.6638038'], ['1', 'harea.tsubo', 'harea.m2', '3.30578512'], ['1', 'hvolume.almude', 'hvolume.l', '16.8'],
  ['1', 'hvolume.sho', 'hvolume.l', '1.8039'], ['1', 'hvolume.koku', 'hvolume.l', '180.39'], ['1', 'hvolume.canada', 'hvolume.l', '1.4'],
];
for (const [v, a, b, e] of refs2) near(c(v, a, b), e, '1e-5', `${v} ${a} -> ${b}`);

// ---- prefixes and compound units ----
{
  const r = parseQuery('3 GN to kN', 'point'); if (!r.ok || !r.parsed) fail('GN to kN'); else near(convert(r.parsed.value, r.parsed.from, r.parsed.to!), '3000000', '1e-9', 'GN to kN');
  const m = parseQuery('2 microlitres to mL', 'point'); if (!m.ok || !m.parsed) fail('microlitres'); else near(convert(m.parsed.value, m.parsed.from, m.parsed.to!), '0.002', '1e-9', 'microlitres');
  const k = parseQuery('9.81 kg*m/s^2 to N', 'point'); if (!k.ok || !k.compound) fail('kg*m/s^2'); else near(k.compound.result!, '9.81', '1e-9', 'kg*m/s^2');
  const w = parseQuery('1 kW*h to MJ', 'point'); if (!w.ok || !w.compound) fail('kW*h'); else near(w.compound.result!, '3.6', '1e-9', 'kW*h');
  const a = parseQuery('1 N*m to lbf*ft', 'point'); if (!a.ok || !a.compound) fail('N*m'); else near(a.compound.result!, '0.7375621493', '1e-8', 'N*m to lbf*ft');
  const d = parseQuery('100 km/h to m/s', 'point'); if (!d.ok) fail('km/h'); else ok();
  const bad = parseQuery('1 kg*m to N', 'point'); if (bad.ok) fail('dimension mismatch should fail'); else ok();
}

console.log(`${passed} checks passed, ${failed} failed, ${CATEGORIES.length} categories, ${CATEGORIES.reduce((n, x) => n + x.units.length, 0)} units`);
if (failed) throw new Error(`${failed} engine checks failed`);
