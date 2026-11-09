import { fail, fmt, num, numOpt, safe, sel, type Tool, type Out } from './util';

const G = 'Electrical, health and lab';

// AWG
export const awgDiameterMm = (n: number) => 0.127 * 92 ** ((36 - n) / 39);
export const awgAreaMm2 = (n: number) => (Math.PI / 4) * awgDiameterMm(n) ** 2;

// Common analytes: mg/dL ↔ mmol/L factors (mmol/L = mg/dL × f)
const ANALYTES: [string, string, number][] = [
  ['glucose', 'Glucose', 0.0555], ['chol', 'Cholesterol (total, HDL, LDL)', 0.02586], ['tg', 'Triglycerides', 0.01129], ['creat', 'Creatinine (mg/dL ↔ µmol/L)', 88.4],
  ['urea', 'Urea nitrogen BUN', 0.357], ['calcium', 'Calcium', 0.2495], ['uric', 'Uric acid', 0.05948], ['bili', 'Bilirubin (mg/dL ↔ µmol/L)', 17.1],
];

export const scienceTools: Tool[] = [
  {
    id: 'awg', name: 'Wire gauge (AWG)', group: G, blurb: 'AWG number ↔ diameter and cross-section. Ampacity is not given: it depends on insulation and installation.',
    fields: [{ id: 'mode', label: 'Input is', kind: 'select', default: 'awg', options: sel(['awg', 'AWG number (0000 = −3, 000 = −2, 00 = −1)'], ['mm', 'Diameter, mm'], ['mm2', 'Cross-section, mm²']) }, { id: 'x', label: 'Value', kind: 'number', default: '14' }],
    run: safe((v, ctx) => {
      const x = num(v, 'x', 'the value', ctx);
      let n: number;
      if (v.mode === 'awg') n = x; else { const d = v.mode === 'mm' ? x : Math.sqrt((4 * x) / Math.PI); if (d <= 0) fail('Must be positive.'); n = 36 - 39 * Math.log(d / 0.127) / Math.log(92); }
      const d = awgDiameterMm(n);
      const nr = Math.round(n);
      return [{ label: 'AWG (nearest whole)', value: nr <= -1 ? `${'0'.repeat(1 - nr)}` + ` (${nr})` : String(nr), note: `exact ${fmt(n, ctx, 4)}` }, { label: 'Diameter', value: `${fmt(d, ctx, 5)} mm` }, { label: 'Diameter (inches)', value: `${fmt(d / 25.4, ctx, 5)} in` }, { label: 'Cross-section', value: `${fmt(awgAreaMm2(n), ctx, 5)} mm²` }, { label: 'Resistance (copper, 20 °C)', value: `${fmt(0.017241 / awgAreaMm2(n) * 1000, ctx, 4)} Ω/km` }];
    }),
  },
  {
    id: 'battery', name: 'Battery capacity', group: G, blurb: 'mAh ↔ Wh ↔ kWh for a given voltage, and runtime at a load.',
    fields: [{ id: 'mah', label: 'Capacity, mAh', kind: 'number', default: '5000' }, { id: 'v', label: 'Nominal voltage, V', kind: 'number', default: '3,7' }, { id: 'load', label: 'Load, watts (optional)', kind: 'number', default: '5' }],
    run: safe((v, ctx) => {
      const mah = num(v, 'mah', 'the capacity', ctx), V = num(v, 'v', 'the voltage', ctx), P = numOpt(v, 'load', ctx);
      const wh = (mah * V) / 1000;
      const outs: Out[] = [{ label: 'Watt-hours', value: fmt(wh, ctx, 6) }, { label: 'Kilowatt-hours', value: fmt(wh / 1000, ctx, 6) }, { label: 'Joules', value: fmt(wh * 3600, ctx, 6) }, { label: 'Coulombs', value: fmt(mah * 3.6, ctx, 6) }, { label: 'Ampere-hours', value: fmt(mah / 1000, ctx, 6) }];
      if (P && P > 0) outs.push({ label: 'Runtime at load', value: `${fmt(wh / P, ctx, 4)} h` });
      return outs;
    }),
  },
  {
    id: 'db', name: 'Decibels, dBm and nepers', group: G, blurb: 'Power and voltage ratios, dBm ↔ watts, dBV, dBµV, and nepers.',
    fields: [{ id: 'mode', label: 'Input is', kind: 'select', default: 'dbm', options: sel(['dbm', 'dBm'], ['w', 'Watts'], ['dbp', 'dB (power ratio)'], ['dbv', 'dB (voltage ratio)'], ['pr', 'Power ratio ×'], ['vr', 'Voltage ratio ×']) }, { id: 'x', label: 'Value', kind: 'number', default: '30' }, { id: 'z', label: 'Impedance, Ω (for voltage levels)', kind: 'number', default: '50' }],
    run: safe((v, ctx) => {
      const x = num(v, 'x', 'the value', ctx), Z = num(v, 'z', 'the impedance', ctx);
      let pr: number, w: number | null = null;
      switch (v.mode) { case 'dbm': w = 10 ** (x / 10) / 1000; pr = 0; break; case 'w': if (x <= 0) fail('Power must be positive.'); w = x; pr = 0; break; case 'dbp': pr = 10 ** (x / 10); break; case 'dbv': pr = 10 ** (x / 10); break; case 'pr': if (x <= 0) fail('Ratio must be positive.'); pr = x; break; default: if (x <= 0) fail('Ratio must be positive.'); pr = x * x; }
      if (w !== null) {
        const vr = Math.sqrt(w * Z);
        return [{ label: 'Watts', value: fmt(w, ctx, 6) }, { label: 'dBm', value: fmt(10 * Math.log10(w * 1000), ctx, 6) }, { label: 'dBW', value: fmt(10 * Math.log10(w), ctx, 6) }, { label: `Voltage across ${Z} Ω`, value: `${fmt(vr, ctx, 6)} V rms` }, { label: 'dBV', value: fmt(20 * Math.log10(vr), ctx, 6) }, { label: 'dBµV', value: fmt(20 * Math.log10(vr * 1e6), ctx, 6) }];
      }
      return [{ label: 'Power ratio', value: `${fmt(pr, ctx, 7)} ×` }, { label: 'Voltage ratio', value: `${fmt(Math.sqrt(pr), ctx, 7)} ×` }, { label: 'Decibels', value: fmt(10 * Math.log10(pr), ctx, 7) + ' dB' }, { label: 'Nepers', value: fmt(0.5 * Math.log(pr), ctx, 7) + ' Np' }];
    }),
  },
  {
    id: 'kva', name: 'kVA, kW, amps', group: G, blurb: 'Apparent, real power and current for single- and three-phase supplies.',
    fields: [
      { id: 'phase', label: 'Supply', kind: 'select', default: '3', options: sel(['1', 'Single phase'], ['3', 'Three phase']) }, { id: 'v', label: 'Voltage (line-to-line for three phase), V', kind: 'number', default: '400' },
      { id: 'mode', label: 'Input is', kind: 'select', default: 'kva', options: sel(['kva', 'kVA'], ['kw', 'kW'], ['a', 'Amps']) }, { id: 'x', label: 'Value', kind: 'number', default: '25' }, { id: 'pf', label: 'Power factor', kind: 'number', default: '0,9' },
    ],
    run: safe((v, ctx) => {
      const V = num(v, 'v', 'the voltage', ctx), x = num(v, 'x', 'the value', ctx), pf = num(v, 'pf', 'the power factor', ctx), k = v.phase === '3' ? Math.sqrt(3) : 1;
      if (pf <= 0 || pf > 1 || V <= 0) fail('Power factor is 0–1 and voltage positive.');
      const kva = v.mode === 'kva' ? x : v.mode === 'kw' ? x / pf : (x * V * k) / 1000;
      return [{ label: 'Apparent power', value: `${fmt(kva, ctx, 6)} kVA` }, { label: 'Real power', value: `${fmt(kva * pf, ctx, 6)} kW` }, { label: 'Reactive power', value: `${fmt(kva * Math.sqrt(1 - pf * pf), ctx, 6)} kvar` }, { label: 'Current', value: `${fmt((kva * 1000) / (V * k), ctx, 6)} A` }];
    }),
  },
  {
    id: 'ohm', name: "Ohm's law", group: G, blurb: 'Enter any two of voltage, current, resistance, power; get the rest.',
    fields: [{ id: 'V', label: 'Voltage, V', kind: 'number', default: '12' }, { id: 'I', label: 'Current, A', kind: 'number', default: '' }, { id: 'R', label: 'Resistance, Ω', kind: 'number', default: '48' }, { id: 'P', label: 'Power, W', kind: 'number', default: '' }],
    run: safe((v, ctx) => {
      const g = (k: string) => numOpt(v, k, ctx);
      let V = g('V'), I = g('I'), R = g('R'), P = g('P');
      const have = [V, I, R, P].filter((x) => x !== null).length;
      if (have !== 2) fail('Fill exactly two of the four fields.');
      if (V !== null && I !== null) { R = V / I; P = V * I; } else if (V !== null && R !== null) { I = V / R; P = (V * V) / R; } else if (V !== null && P !== null) { I = P / V; R = (V * V) / P; } else if (I !== null && R !== null) { V = I * R; P = I * I * R; } else if (I !== null && P !== null) { V = P / I; R = P / (I * I); } else { V = Math.sqrt(P! * R!); I = Math.sqrt(P! / R!); }
      return [{ label: 'Voltage', value: `${fmt(V!, ctx, 6)} V` }, { label: 'Current', value: `${fmt(I!, ctx, 6)} A` }, { label: 'Resistance', value: `${fmt(R!, ctx, 6)} Ω` }, { label: 'Power', value: `${fmt(P!, ctx, 6)} W` }];
    }),
  },
  {
    id: 'ppm', name: 'ppm, percent and ratios', group: G, blurb: 'Percent, per mille, ppm, ppb, ppt and mg/kg, mg/L in dilute water solutions.',
    fields: [{ id: 'mode', label: 'Input is', kind: 'select', default: 'ppm', options: sel(['pct', 'Percent'], ['permille', 'Per mille'], ['ppm', 'ppm'], ['ppb', 'ppb'], ['ppt', 'ppt'], ['frac', 'Fraction (0.0001)']) }, { id: 'x', label: 'Value', kind: 'number', default: '250' }],
    run: safe((v, ctx) => {
      const x = num(v, 'x', 'the value', ctx), f = { pct: x / 100, permille: x / 1000, ppm: x / 1e6, ppb: x / 1e9, ppt: x / 1e12, frac: x }[v.mode]!;
      return [{ label: 'Fraction', value: fmt(f, ctx, 8) }, { label: 'Percent', value: fmt(f * 100, ctx, 8) + ' %' }, { label: 'Per mille', value: fmt(f * 1000, ctx, 8) + ' ‰' }, { label: 'ppm (mg/kg, mg/L in water)', value: fmt(f * 1e6, ctx, 8) }, { label: 'ppb (µg/L)', value: fmt(f * 1e9, ctx, 8) }, { label: 'ppt (ng/L)', value: fmt(f * 1e12, ctx, 8) }, { label: '1 part in', value: f ? fmt(1 / f, ctx, 6) : '—' }];
    }),
  },
  {
    id: 'ph', name: 'pH and hydrogen ions', group: G, blurb: 'pH ↔ [H⁺] in mol/L, with pOH and [OH⁻] at 25 °C.',
    fields: [{ id: 'mode', label: 'Input is', kind: 'select', default: 'ph', options: sel(['ph', 'pH'], ['h', '[H⁺], mol/L'], ['poh', 'pOH']) }, { id: 'x', label: 'Value', kind: 'number', default: '7,4' }],
    run: safe((v, ctx) => {
      const x = num(v, 'x', 'the value', ctx);
      let ph: number;
      if (v.mode === 'ph') ph = x; else if (v.mode === 'poh') ph = 14 - x; else { if (x <= 0) fail('Concentration must be positive.'); ph = -Math.log10(x); }
      return [{ label: 'pH', value: fmt(ph, ctx, 6) }, { label: '[H⁺]', value: `${fmt(10 ** -ph, ctx, 5)} mol/L` }, { label: 'pOH', value: fmt(14 - ph, ctx, 6) }, { label: '[OH⁻]', value: `${fmt(10 ** (ph - 14), ctx, 5)} mol/L` }, { label: 'Character', value: Math.abs(ph - 7) < 0.05 ? 'neutral' : ph < 7 ? 'acidic' : 'basic' }];
    }),
  },
  {
    id: 'molar', name: 'mg/L ↔ mol/L', group: G, blurb: 'Mass concentration to molarity with a molar mass you give.',
    fields: [{ id: 'mode', label: 'Input is', kind: 'select', default: 'mgl', options: sel(['mgl', 'mg/L'], ['gl', 'g/L'], ['mol', 'mol/L'], ['mmol', 'mmol/L']) }, { id: 'x', label: 'Value', kind: 'number', default: '180' }, { id: 'M', label: 'Molar mass, g/mol', kind: 'number', default: '180,16', hint: 'glucose 180.16 · NaCl 58.44 · water 18.015' }],
    run: safe((v, ctx) => {
      const x = num(v, 'x', 'the value', ctx), M = num(v, 'M', 'the molar mass', ctx);
      if (M <= 0) fail('Molar mass must be positive.');
      const gl = { mgl: x / 1000, gl: x, mol: x * M, mmol: (x * M) / 1000 }[v.mode]!;
      return [{ label: 'g/L', value: fmt(gl, ctx, 7) }, { label: 'mg/L', value: fmt(gl * 1000, ctx, 7) }, { label: 'mol/L', value: fmt(gl / M, ctx, 7) }, { label: 'mmol/L', value: fmt((gl / M) * 1000, ctx, 7) }, { label: 'µmol/L', value: fmt((gl / M) * 1e6, ctx, 7) }];
    }),
  },
  {
    id: 'clinical', name: 'Lab values: mg/dL ↔ mmol/L', group: G, blurb: 'Common analytes between US and SI units. Information only; not medical advice.',
    fields: [{ id: 'an', label: 'Analyte', kind: 'select', default: 'glucose', options: ANALYTES.map((a) => ({ value: a[0], label: a[1] })) }, { id: 'mode', label: 'Input is', kind: 'select', default: 'conv', options: sel(['conv', 'mg/dL (conventional)'], ['si', 'SI unit (mmol/L or µmol/L)']) }, { id: 'x', label: 'Value', kind: 'number', default: '100' }],
    run: safe((v, ctx) => {
      const f = ANALYTES.find((a) => a[0] === v.an)![2], x = num(v, 'x', 'the value', ctx), si = v.mode === 'conv' ? x * f : x, conv = v.mode === 'conv' ? x : x / f;
      const unit = f > 10 ? 'µmol/L' : 'mmol/L';
      return [{ label: 'mg/dL', value: fmt(conv, ctx, 5) }, { label: unit, value: fmt(si, ctx, 5) }, { label: 'mg/L', value: fmt(conv * 10, ctx, 5) }];
    }),
  },
  {
    id: 'bmi', name: 'Body measures', group: G, blurb: 'Height and weight in any units, BMI value (arithmetic only, no judgement).',
    fields: [{ id: 'h', label: 'Height, cm', kind: 'number', default: '178' }, { id: 'w', label: 'Weight, kg', kind: 'number', default: '75' }],
    run: safe((v, ctx) => {
      const h = num(v, 'h', 'the height', ctx), w = num(v, 'w', 'the weight', ctx);
      if (h <= 0 || w <= 0) fail('Values must be positive.');
      const inch = h / 2.54;
      return [{ label: 'BMI (kg/m²)', value: fmt(w / (h / 100) ** 2, ctx, 4) }, { label: 'Height', value: `${Math.floor(inch / 12)} ft ${fmt(inch % 12, ctx, 3)} in` }, { label: 'Weight', value: `${fmt(w / 0.45359237, ctx, 4)} lb  ·  ${Math.floor(w / 6.35029318)} st ${fmt((w / 6.35029318 % 1) * 14, ctx, 3)} lb` }];
    }),
  },
];
