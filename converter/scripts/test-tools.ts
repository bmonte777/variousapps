import { TOOLS, getTool, type Values } from '../src/engine/tools';
import { plusCode, toUTM, fromUTM, maidenhead, geohash, parseLatLon } from '../src/engine/tools/coords';
import { parseColour, describeColour } from '../src/engine/tools/colour';
import { __setRates, convertMoney, isStale } from '../src/engine/tools/currency';
import { isa } from '../src/engine/tools/travel';
import { awgDiameterMm } from '../src/engine/tools/science';

let ok = 0, bad = 0;
const t = (name: string, cond: boolean, extra = '') => { if (cond) ok++; else { bad++; console.log('FAIL', name, extra); } };
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
const ctx = { decimal: 'point' as const, sig: 8 };
const ctxC = { decimal: 'comma' as const, sig: 8 };

function run(id: string, over: Values = {}, c = ctx) {
  const tool = getTool(id)!;
  const v: Values = {};
  for (const f of tool.fields) v[f.id] = f.default;
  Object.assign(v, over);
  return tool.run(v, c);
}
const val = (id: string, label: string, over: Values = {}, c = ctx): string => {
  const r = run(id, over, c);
  if ('error' in r) return 'ERROR ' + r.error;
  return r.outs.find((o) => o.label === label || o.label.startsWith(label))?.value ?? 'MISSING ' + label;
};

// every tool runs with its defaults (currency needs rates)
for (const tool of TOOLS) {
  if (tool.id === 'currency') continue;
  const v: Values = {};
  for (const f of tool.fields) v[f.id] = f.kind === 'number' ? f.default.replace(',', '.') : f.default;
  const r = tool.run(v, ctx);
  t(`${tool.id} defaults`, 'outs' in r && r.outs.length > 0, 'error' in r ? r.error : '');
  const r2 = tool.run(v, ctxC); // comma setting must not crash
  t(`${tool.id} defaults (comma)`, 'outs' in r2 || 'error' in r2);
  for (const f of tool.fields) t(`${tool.id}.${f.id} has label`, !!f.label);
}
t('unique tool ids', new Set(TOOLS.map((x) => x.id)).size === TOOLS.length);

// numbers
t('hex of 255', val('base', 'Hexadecimal', { text: '255' }) === 'FF');
t('0xFF auto', val('base', 'Decimal', { text: '0xFF' }) === '255');
t('binary big', val('base', 'Binary', { text: '1000000000000000000000' }).length === 70);
t('bad digit', val('base', 'Decimal', { text: '12', base: '2' }).startsWith('ERROR'));
t('roman 2026', val('roman', 'Roman numeral', { text: '2026' }) === 'MMXXVI');
t('roman back', val('roman', 'Number', { text: 'MCMXCIV' }) === '1994');
t('roman non-standard', val('roman', 'Number', { text: 'IIII' }).startsWith('ERROR'));
t('words en', val('words', 'English', { text: '1234' }) === 'one thousand, two hundred and thirty-four');
t('words pt', val('words', 'Português', { text: '2001' }) === 'dois mil e um');
t('words pt 100', val('words', 'Português', { text: '100' }) === 'cem');
t('fraction 3/8', val('fraction', 'Decimal', { text: '3/8' }) === '0.375');
t('fraction percent', val('fraction', 'Percent', { text: '37.5%' }).startsWith('37.5'));
t('mixed number', val('fraction', 'Decimal', { text: '2 1/4' }) === '2.25');
t('indian grouping', val('notation', 'Indian grouping', { text: '1234567' }) === '12,34,567');

// time
t('epoch iso', val('epoch', 'ISO 8601', { text: '1767225600' }) === '2026-01-01T00:00:00Z');
t('epoch from date', val('epoch', 'Epoch seconds', { text: '2026-01-01 00:00' }) === '1767225600');
t('JD of J2000', val('julian', 'Julian date', { mode: 'date', text: '2000-01-01 12:00' }) === '2451545.000000');
t('datediff', val('datediff', 'Days', { a: '2026-01-01', b: '2026-03-01', mode: 'diff' }) === '59');
t('add month', val('datediff', 'Result', { a: '2026-01-31', mode: 'add', y: '0', m: '0', d: '30' }) === '2026-03-02');
t('clock', val('clock', 'Decimal hours', { text: '1:30:00' }) === '1.5');
t('tz Lisbon→NY', val('tz', 'America/New_York', { when: '2026-07-01 12:00', from: 'Europe/Lisbon', to: 'America/New_York' }) === '2026-07-01 07:00:00');
t('tz winter', val('tz', 'America/New_York', { when: '2026-01-15 12:00', from: 'Europe/Lisbon', to: 'America/New_York' }) === '2026-01-15 07:00:00');

// colour
t('hex→rgb', val('colour', 'RGB', { text: '#ff8000' }) === 'rgb(255, 128, 0)');
t('hsl→hex', val('colour', 'HEX', { text: 'hsl(120, 100%, 50%)' }) === '#00FF00');
t('white lab', describeColour(parseColour('white'), ctx).find((o) => o.label.startsWith('CIE'))!.value.startsWith('100'));
t('red hsl', val('colour', 'HSL', { text: 'red' }).startsWith('hsl(0°'));
t('lab round trip', val('colour', 'HEX', { text: 'lab(53.2408, 80.0925, 67.2032)' }) === '#FF0000');
t('oklch round trip', val('colour', 'HEX', { text: 'oklch(0.6279 0.2577 29.23)' }) === '#FF0000');
t('cmyk', val('colour', 'HEX', { text: 'cmyk(0, 100, 100, 0)' }) === '#FF0000');
t('bad colour', val('colour', 'HEX', { text: 'banana' }).startsWith('ERROR'));

// text
t('utf8 hex', val('encode', 'UTF-8 hex', { text: 'é' }) === 'C3 A9');
t('b64 back', val('encode', 'Text', { mode: 'b64', text: 'T2zDoQ==' }) === 'Olá');
t('morse SOS', val('morse', 'Morse', { text: 'SOS' }) === '... --- ...');
t('morse back', val('morse', 'Text', { text: '... --- ...' }) === 'SOS');

// coords
const [la, lo] = parseLatLon('38°43\'20.3"N 9°8\'21.5"W');
t('dms parse', near(la, 38.72231, 1e-4) && near(lo, -9.13931, 1e-4), `${la} ${lo}`);
t('plus code Google HQ', plusCode(37.4220, -122.0841).startsWith('849VCWC8+'), plusCode(37.4220, -122.0841));
t('plus code spec example', plusCode(47.0000625, 8.0000625) === '8FVC2222+22');
const u = toUTM(38.7223, -9.1393);
t('utm zone', u.zone === 29 && u.band === 'S');
const back = fromUTM(u.zone, false, u.easting, u.northing);
t('utm round trip', near(back[0], 38.7223, 1e-6) && near(back[1], -9.1393, 1e-6));
t('utm reference (Eiffel, pyproj)', (() => { const e = toUTM(48.8584, 2.2945); return e.zone === 31 && near(e.easting, 448252, 3) && near(e.northing, 5411954.91, 0.05); })());
t('maidenhead', maidenhead(38.7223, -9.1393, 3) === 'IM58kr', maidenhead(38.7223, -9.1393, 3));
t('geohash', geohash(57.64911, 10.40744, 11) === 'u4pruydqqvj', geohash(57.64911, 10.40744, 11));
t('bearing Lisbon→Porto', near(parseFloat(val('bearing', 'Distance', { a: '38.7223, -9.1393', b: '41.1579, -8.6291' })), 274, 5));
t('slope 100%', val('slope', 'Degrees', { mode: 'pct', x: '100' }).startsWith('45'));

// photo & astro
t('EV 100', val('ev', 'EV100', { N: '1', t: '1', iso: '100' }) === '0');
t('EV f/8 1/125', val('ev', 'EV100', { N: '8', t: '1/125', iso: '100' }).startsWith('12.9'));
t('ND1000 stops', val('stops', 'Stops', { mode: 'nd', x: '1000' }).startsWith('9.96'));
t('crop apsc', val('crop', 'Crop factor', { sensor: 'apsc' }).startsWith('1.5'));
t('hyperfocal', val('dof', 'Hyperfocal', { sensor: 'ff', f: '50', N: '8', d: '3' }).includes('m'));
t('mag 5 = 100x', val('mag', 'Brightness ratio', { dm: '5' }).startsWith('100'));
t('moon angular', val('angsize', 'Degrees', { mode: 'angle', size: '3474.8', dist: '384400' }).startsWith('0.5179'), val('angsize', 'Degrees', { mode: 'angle', size: '3474.8', dist: '384400' }));
t('RA 12h = 180°', val('ra', 'RA degrees', { ra: '12h 0m 0s', dec: '0' }).startsWith('180'));
t('image scale', val('scale', 'Image scale', { fl: '1000', px: '4.8' }).startsWith('0.99'));

// air, sea, sport
t('ISA sea level', near(isa(0).p, 101325, 1) && near(isa(0).T, 288.15, 1e-6));
t('ISA 11km', near(isa(11000).p, 22632, 5));
t('FL350 pressure', near(parseFloat(val('flightlevel', 'ISA pressure', { mode: 'fl', x: '350' })), 238.4, 1));
t('mach FL350', val('airspeed', 'Mach', { mode: 'tas', x: '450', alt: '35000' }).startsWith('0.78'), val('airspeed', 'Mach', { mode: 'tas', x: '450', alt: '35000' }));
t('beaufort 22kt', val('beaufort', 'Beaufort', { mode: 'kt', x: '22' }).startsWith('6'));
t('beaufort 12', val('beaufort', 'Beaufort', { mode: 'kt', x: '80' }).startsWith('12'));
t('pace 5:30', val('pace', 'km/h', { mode: 'pace', x: '5:30' }).startsWith('10.9'));
t('marathon 5:00', val('pace', 'Marathon', { mode: 'pace', x: '5:00' }) === '3:30:59');
t('jet fuel', val('fuel', 'Kilograms', { fuel: '0.80', mode: 'l', x: '1000' }) === '800');

// home
t('oven 180', val('oven', 'Nearest gas mark', { mode: 'c', x: '180' }) === '4');
t('flour cup', val('cooking', 'Grams', { ing: 'flour', unit: 'cup', x: '1' }) === '125');
t('paper A4', val('paper', 'Millimetres', { size: 'A4' }).startsWith('210'));
t('paper letter inch', val('paper', 'Inches', { size: 'US Letter' }).startsWith('8.5'));
t('shoe EU 42', val('shoe', 'UK', { sys: 'eu', x: '42' }).startsWith('8'), val('shoe', 'UK', { sys: 'eu', x: '42' }));
t('ring 57', val('ring', 'US', { mode: 'circ', x: '57' }).startsWith('8'), val('ring', 'US', { mode: 'circ', x: '57' }));
t('ppi 27in 1440p', val('ppi', 'Pixel density', {}).startsWith('108.7'));
t('css 12pt', val('screen', 'CSS pixels', { mode: 'pt', x: '12' }) === '16');

// science
t('awg 10 diameter', near(awgDiameterMm(10), 2.588, 0.001));
t('awg 14 → mm²', val('awg', 'Cross-section', { mode: 'awg', x: '14' }).startsWith('2.08'));
t('mAh→Wh', val('battery', 'Watt-hours', { mah: '5000', v: '3.7' }) === '18.5');
t('dBm 30 = 1 W', val('db', 'Watts', { mode: 'dbm', x: '30' }) === '1');
t('3 dB', val('db', 'Power ratio', { mode: 'dbp', x: '3' }).startsWith('1.995'));
t('kVA 3ph', val('kva', 'Current', { phase: '3', v: '400', mode: 'kva', x: '25', pf: '0.9' }).startsWith('36.08'));
t('ohm', val('ohm', 'Current', { V: '12', I: '', R: '48', P: '' }).startsWith('0.25'));
t('ohm needs two', val('ohm', 'Current', { V: '12', I: '', R: '', P: '' }).startsWith('ERROR'));
t('ph 7', val('ph', '[H⁺]', { mode: 'ph', x: '7' }).startsWith('0.0000001'));
t('ppm', val('ppm', 'Percent', { mode: 'ppm', x: '10000' }).startsWith('1 %'), val('ppm', 'Percent', { mode: 'ppm', x: '10000' }));
t('glucose', val('clinical', 'mmol/L', { an: 'glucose', mode: 'conv', x: '100' }).startsWith('5.55'));
t('mg/L→mol/L', val('molar', 'mol/L', { mode: 'gl', x: '180.16', M: '180.16' }) === '1');

// currency maths with injected rates (the live fetch cannot run offline)
__setRates({ USD: 1, EUR: 0.9, JPY: 150 }, { BTC: 50000 });
t('EUR→USD', near(convertMoney(90, 'EUR', 'USD')!, 100, 1e-9));
t('USD→JPY', near(convertMoney(2, 'USD', 'JPY')!, 300, 1e-9));
t('BTC→EUR', near(convertMoney(1, 'BTC', 'EUR')!, 45000, 1e-6));
t('EUR→BTC', near(convertMoney(45000, 'EUR', 'BTC')!, 1, 1e-9));
t('unknown code', convertMoney(1, 'XXX', 'USD') === null);
t('stale marker', isStale(Date.now() - 30 * 3600 * 1000) && !isStale(Date.now() - 3600 * 1000));
t('currency tool output', val('currency', 'EUR → USD', { amount: '90', from: 'EUR', to: 'USD' }).startsWith('100'));
t('currency tool shows date', val('currency', 'Rate date', { amount: '1', from: 'EUR', to: 'USD' }).startsWith('Rates from'));

console.log(`${ok} tool checks passed, ${bad} failed, ${TOOLS.length} tools`);
if (bad) throw new Error('tool tests failed');
