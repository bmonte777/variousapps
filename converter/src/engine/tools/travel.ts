import { fail, fmt, num, safe, sel, hms, numOpt, type Tool, type Out } from './util';

const G = 'Air, sea and sport';

// ISA
export function isa(hM: number) {
  // geopotential metres up to 20 km
  let T: number, p: number;
  if (hM <= 11000) { T = 288.15 - 0.0065 * hM; p = 101325 * (T / 288.15) ** 5.25588; }
  else { T = 216.65; p = 22632.06 * Math.exp(-9.80665 * (hM - 11000) / (287.05287 * 216.65)); }
  return { T, p, rho: p / (287.05287 * T), a: Math.sqrt(1.4 * 287.05287 * T) };
}
export function pressureAltitudeFt(hpa: number): number {
  return 145366.45 * (1 - (hpa / 1013.25) ** 0.190284);
}

export const BEAUFORT: [number, number, string, string][] = [
  [0, 0.3, 'Calm', 'Smoke rises vertically'], [1.5, 1.5, 'Light air', 'Smoke drifts'], [3.3, 3.3, 'Light breeze', 'Leaves rustle'], [5.4, 5.4, 'Gentle breeze', 'Leaves and twigs move'],
  [7.9, 7.9, 'Moderate breeze', 'Dust and small branches move'], [10.7, 10.7, 'Fresh breeze', 'Small trees sway'], [13.8, 13.8, 'Strong breeze', 'Large branches move'], [17.1, 17.1, 'Near gale', 'Whole trees move'],
  [20.7, 20.7, 'Gale', 'Twigs break off'], [24.4, 24.4, 'Strong gale', 'Slight structural damage'], [28.4, 28.4, 'Storm', 'Trees uprooted'], [32.6, 32.6, 'Violent storm', 'Widespread damage'], [36.9, 99, 'Hurricane force', 'Devastation'],
];
// upper bounds m/s for Beaufort 0..11 (WMO)
const BF_UP = [0.2, 1.5, 3.3, 5.4, 7.9, 10.7, 13.8, 17.1, 20.7, 24.4, 28.4, 32.6];
export const beaufortOf = (ms: number) => { const i = BF_UP.findIndex((u) => ms <= u); return i < 0 ? 12 : i; };
const BF_NAME = ['Calm', 'Light air', 'Light breeze', 'Gentle breeze', 'Moderate breeze', 'Fresh breeze', 'Strong breeze', 'Near gale', 'Gale', 'Strong gale', 'Storm', 'Violent storm', 'Hurricane force'];
const BF_LOW = [0, 0.3, 1.6, 3.4, 5.5, 8, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7];
const DOUGLAS = ['0 Calm (glassy), 0 m', '1 Calm (rippled), 0–0.1 m', '2 Smooth, 0.1–0.5 m', '3 Slight, 0.5–1.25 m', '4 Moderate, 1.25–2.5 m', '5 Rough, 2.5–4 m', '6 Very rough, 4–6 m', '7 High, 6–9 m', '8 Very high, 9–14 m', '9 Phenomenal, over 14 m'];
const dougOf = (h: number) => (h <= 0 ? 0 : h <= 0.1 ? 1 : h <= 0.5 ? 2 : h <= 1.25 ? 3 : h <= 2.5 ? 4 : h <= 4 ? 5 : h <= 6 ? 6 : h <= 9 ? 7 : h <= 14 ? 8 : 9);

const FT = 0.3048, KT = 1852 / 3600;

export const travelTools: Tool[] = [
  {
    id: 'flightlevel', name: 'Altitude and pressure', group: G, blurb: 'Flight level, pressure altitude, density altitude and ISA values.',
    fields: [
      { id: 'mode', label: 'Input is', kind: 'select', default: 'fl', options: sel(['fl', 'Flight level'], ['ft', 'Altitude, feet'], ['m', 'Altitude, metres'], ['hpa', 'Pressure, hPa (to altitude)']) },
      { id: 'x', label: 'Value', kind: 'number', default: '350' },
      { id: 'oat', label: 'Outside air temperature, °C (optional)', kind: 'number', default: '' },
    ],
    run: safe((v, ctx) => {
      const x = num(v, 'x', 'the value', ctx);
      const ft = v.mode === 'fl' ? x * 100 : v.mode === 'ft' ? x : v.mode === 'm' ? x / FT : pressureAltitudeFt(x);
      if (ft > 65000) fail('This model covers altitudes up to about 65 000 ft.');
      const s = isa(ft * FT);
      const outs: Out[] = [{ label: 'Feet', value: fmt(ft, ctx, 7) }, { label: 'Metres', value: fmt(ft * FT, ctx, 7) }, { label: 'Flight level', value: 'FL' + String(Math.round(ft / 100)).padStart(3, '0') }, { label: 'ISA pressure', value: `${fmt(s.p / 100, ctx, 6)} hPa` }, { label: 'ISA temperature', value: `${fmt(s.T - 273.15, ctx, 4)} °C` }, { label: 'ISA density', value: `${fmt(s.rho, ctx, 5)} kg/m³` }, { label: 'Speed of sound', value: `${fmt(s.a / KT, ctx, 5)} kt (${fmt(s.a * 3.6, ctx, 5)} km/h)` }];
      const oat = numOpt(v, 'oat', ctx);
      if (oat !== null && v.oat.trim() !== '') { const isaT = s.T - 273.15; outs.push({ label: 'ISA deviation', value: `${fmt(oat - isaT, ctx, 4)} °C` }, { label: 'Density altitude', value: `${fmt(ft + 120 * (oat - isaT), ctx, 6)} ft`, note: 'rule of thumb: 120 ft per °C' }); }
      return outs;
    }),
  },
  {
    id: 'qnh', name: 'QNH and QFE', group: G, blurb: 'Pressure units used in flying: hPa, inHg, mmHg. Altitude difference between two settings.',
    fields: [{ id: 'x', label: 'Pressure, hPa', kind: 'number', default: '1013,25' }, { id: 'y', label: 'Compare with setting, hPa', kind: 'number', default: '1000' }],
    run: safe((v, ctx) => {
      const p = num(v, 'x', 'the pressure', ctx), q = numOpt(v, 'y', ctx);
      const outs: Out[] = [{ label: 'hPa', value: fmt(p, ctx, 7) }, { label: 'inHg', value: fmt(p * 0.0295299830714, ctx, 6) }, { label: 'mmHg', value: fmt(p * 0.750061683, ctx, 6) }, { label: 'kPa', value: fmt(p / 10, ctx, 6) }, { label: 'psi', value: fmt(p * 0.0145037738, ctx, 6) }];
      if (q) outs.push({ label: `Altimeter reads ${q < p ? 'lower' : 'higher'} than ISA`, value: `${fmt((p - q) * 27, ctx, 4)} ft`, note: 'about 27 ft per hPa near sea level' });
      return outs;
    }),
  },
  {
    id: 'airspeed', name: 'Airspeed and Mach', group: G, blurb: 'Mach, TAS and CAS (subsonic, ISA) at an altitude.',
    fields: [
      { id: 'mode', label: 'Input is', kind: 'select', default: 'cas', options: sel(['cas', 'Calibrated airspeed (kt)'], ['tas', 'True airspeed (kt)'], ['mach', 'Mach number']) },
      { id: 'x', label: 'Value', kind: 'number', default: '250' }, { id: 'alt', label: 'Altitude, feet', kind: 'number', default: '35000' },
    ],
    run: safe((v, ctx) => {
      const x = num(v, 'x', 'the value', ctx), ft = num(v, 'alt', 'the altitude', ctx);
      if (ft > 65000 || ft < -1000) fail('Altitude must be between −1 000 and 65 000 ft.');
      const s = isa(ft * FT), p0 = 101325, a0 = 340.294;
      const qcOfCas = (cas: number) => p0 * ((1 + 0.2 * (cas * KT / a0) ** 2) ** 3.5 - 1);
      const machFromQc = (qc: number) => Math.sqrt(5 * ((qc / s.p + 1) ** (2 / 7) - 1));
      let M: number;
      if (v.mode === 'mach') M = x; else if (v.mode === 'tas') M = (x * KT) / s.a; else M = machFromQc(qcOfCas(x));
      if (M >= 1) fail('This calculation is valid for subsonic flight only.');
      const tas = M * s.a / KT;
      const qc = s.p * ((1 + 0.2 * M * M) ** 3.5 - 1);
      const cas = a0 * Math.sqrt(5 * ((qc / p0 + 1) ** (2 / 7) - 1)) / KT;
      const eas = tas * Math.sqrt(s.rho / 1.225);
      return [{ label: 'Mach', value: fmt(M, ctx, 4) }, { label: 'TAS', value: `${fmt(tas, ctx, 5)} kt (${fmt(tas * 1.852, ctx, 5)} km/h)` }, { label: 'CAS', value: `${fmt(cas, ctx, 5)} kt` }, { label: 'EAS', value: `${fmt(eas, ctx, 5)} kt` }];
    }),
  },
  {
    id: 'fuel', name: 'Aviation fuel volume and mass', group: G, blurb: 'Litres, US gallons, kg and lb for Jet A-1, Avgas 100LL and diesel (typical densities).',
    fields: [
      { id: 'fuel', label: 'Fuel', kind: 'select', default: '0.80', options: sel(['0.80', 'Jet A-1 (0.80 kg/L)'], ['0.72', 'Avgas 100LL (0.72 kg/L)'], ['0.84', 'Diesel (0.84 kg/L)'], ['0.745', 'Petrol (0.745 kg/L)']) },
      { id: 'mode', label: 'Input is', kind: 'select', default: 'l', options: sel(['l', 'Litres'], ['usg', 'US gallons'], ['kg', 'Kilograms'], ['lb', 'Pounds']) },
      { id: 'x', label: 'Value', kind: 'number', default: '1000' },
    ],
    run: safe((v, ctx) => {
      const rho = Number(v.fuel), x = num(v, 'x', 'the value', ctx);
      const L = v.mode === 'l' ? x : v.mode === 'usg' ? x * 3.785411784 : v.mode === 'kg' ? x / rho : x * 0.45359237 / rho;
      return [{ label: 'Litres', value: fmt(L, ctx, 7) }, { label: 'US gallons', value: fmt(L / 3.785411784, ctx, 7) }, { label: 'Imperial gallons', value: fmt(L / 4.54609, ctx, 7) }, { label: 'Kilograms', value: fmt(L * rho, ctx, 7) }, { label: 'Pounds', value: fmt((L * rho) / 0.45359237, ctx, 7) }];
    }),
  },
  {
    id: 'beaufort', name: 'Beaufort and sea state', group: G, blurb: 'Wind speed ↔ Beaufort force, with the Douglas sea scale for wave height.',
    fields: [
      { id: 'mode', label: 'Input is', kind: 'select', default: 'kt', options: sel(['kt', 'Knots'], ['ms', 'm/s'], ['kmh', 'km/h'], ['mph', 'mph'], ['bf', 'Beaufort force (0–12)']) },
      { id: 'x', label: 'Value', kind: 'number', default: '22' }, { id: 'wave', label: 'Significant wave height, m (optional)', kind: 'number', default: '' },
    ],
    run: safe((v, ctx) => {
      const x = num(v, 'x', 'the value', ctx);
      let F: number, ms: number;
      if (v.mode === 'bf') { F = Math.round(x); if (F < 0 || F > 12) fail('Beaufort force is 0 to 12.'); ms = 0.836 * F ** 1.5; }
      else { ms = v.mode === 'kt' ? x * KT : v.mode === 'kmh' ? x / 3.6 : v.mode === 'mph' ? x * 0.44704 : x; F = beaufortOf(ms); }
      const outs: Out[] = [{ label: 'Beaufort', value: `${F} — ${BF_NAME[F]}` }, { label: 'Range', value: F === 12 ? `above ${fmt(BF_LOW[12], ctx, 3)} m/s` : `${BF_LOW[F]}–${BF_UP[F]} m/s` }, { label: v.mode === 'bf' ? 'Typical speed (formula 0.836 B^1.5)' : 'm/s', value: fmt(ms, ctx, 5) }, { label: 'Knots', value: fmt(ms / KT, ctx, 5) }, { label: 'km/h', value: fmt(ms * 3.6, ctx, 5) }, { label: 'mph', value: fmt(ms / 0.44704, ctx, 5) }];
      const w = numOpt(v, 'wave', ctx);
      if (w !== null && v.wave.trim() !== '') outs.push({ label: 'Douglas sea state', value: DOUGLAS[dougOf(w)] });
      return outs;
    }),
  },
  {
    id: 'pace', name: 'Pace, speed and race times', group: G, blurb: 'min/km ↔ km/h ↔ min/mile, and finish times for a distance.',
    fields: [
      { id: 'mode', label: 'Input is', kind: 'select', default: 'pace', options: sel(['pace', 'Pace per km (m:ss)'], ['pacemi', 'Pace per mile (m:ss)'], ['kmh', 'Speed, km/h'], ['mph', 'Speed, mph']) },
      { id: 'x', label: 'Value', kind: 'text', default: '5:30' },
    ],
    run: safe((v, ctx) => {
      const t = v.x.trim().replace(',', '.');
      const mmss = (s: string): number => { const m = /^(\d+):(\d{1,2}(?:\.\d+)?)$/.exec(s); if (m) return Number(m[1]) * 60 + Number(m[2]); const n = Number(s); if (!isFinite(n) || s === '') return fail('Use m:ss, e.g. 5:30.'); return n * 60; };
      let secPerKm: number;
      if (v.mode === 'pace') secPerKm = mmss(t); else if (v.mode === 'pacemi') secPerKm = mmss(t) / 1.609344;
      else { const k = Number(t); if (!(k > 0)) return fail('Enter a positive speed.'); secPerKm = 3600 / (v.mode === 'kmh' ? k : k * 1.609344); }
      if (!(secPerKm > 0)) fail('Pace must be above zero.');
      const outs: Out[] = [{ label: 'Pace per km', value: hms(secPerKm).replace(/^0:/, '') }, { label: 'Pace per mile', value: hms(secPerKm * 1.609344).replace(/^0:/, '') }, { label: 'km/h', value: fmt(3600 / secPerKm, ctx, 5) }, { label: 'mph', value: fmt(3600 / secPerKm / 1.609344, ctx, 5) }, { label: 'Speed m/s', value: fmt(1000 / secPerKm, ctx, 5) }];
      for (const [n, km] of [['1500 m', 1.5], ['5 km', 5], ['10 km', 10], ['Half marathon', 21.0975], ['Marathon', 42.195]] as [string, number][]) outs.push({ label: n, value: hms(secPerKm * km), group: 'Finish time' });
      return outs;
    }),
  },
  {
    id: 'cycling', name: 'Power, weight and energy', group: G, blurb: 'Watts per kilogram, kilojoules to kilocalories, and work done over time.',
    fields: [
      { id: 'w', label: 'Power, watts', kind: 'number', default: '250' }, { id: 'kg', label: 'Rider + bike, kg (or rider for W/kg)', kind: 'number', default: '70' }, { id: 'h', label: 'Duration, hours', kind: 'number', default: '2' },
      { id: 'eff', label: 'Gross efficiency, %', kind: 'number', default: '24', hint: 'human gross efficiency is about 22–25 %' },
    ],
    run: safe((v, ctx) => {
      const w = num(v, 'w', 'the power', ctx), kg = num(v, 'kg', 'the mass', ctx), h = num(v, 'h', 'the duration', ctx), eff = num(v, 'eff', 'the efficiency', ctx);
      if (kg <= 0 || eff <= 0) fail('Mass and efficiency must be positive.');
      const kJ = (w * h * 3600) / 1000;
      return [{ label: 'Power-to-weight', value: `${fmt(w / kg, ctx, 4)} W/kg` }, { label: 'Work done', value: `${fmt(kJ, ctx, 5)} kJ` }, { label: 'Mechanical work in kcal', value: `${fmt(kJ / 4.184, ctx, 5)} kcal` }, { label: 'Energy burned (÷ efficiency)', value: `${fmt(kJ / 4.184 / (eff / 100), ctx, 5)} kcal`, note: 'estimate' }, { label: 'Watt-hours', value: fmt(w * h, ctx, 5) }];
    }),
  },
];
