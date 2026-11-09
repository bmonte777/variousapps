import { fail, fmt, num, safe, sel, deg, rad, numOpt, type Tool, type Ctx, type Out } from './util';

const G = 'Photography and astronomy';

export const SENSORS: [string, string, number, number][] = [
  ['ff', 'Full frame 36 × 24 mm', 36, 24], ['apsc', 'APS-C (Sony/Nikon/Fuji) 23.5 × 15.6 mm', 23.5, 15.6], ['apsc-c', 'APS-C (Canon) 22.3 × 14.9 mm', 22.3, 14.9],
  ['mft', 'Micro Four Thirds 17.3 × 13 mm', 17.3, 13], ['mf44', 'Medium format 44 × 33 mm', 43.8, 32.9], ['1in', '1-inch type 13.2 × 8.8 mm', 13.2, 8.8],
  ['1/1.7', '1/1.7-inch 7.6 × 5.7 mm', 7.6, 5.7], ['1/2.3', '1/2.3-inch 6.17 × 4.55 mm', 6.17, 4.55], ['phone', 'Phone main camera ≈ 1/1.3-inch 9.8 × 7.3 mm', 9.8, 7.3],
];
const sensorOf = (id: string) => SENSORS.find((s) => s[0] === id) ?? SENSORS[0];
const diag = (s: [string, string, number, number]) => Math.hypot(s[2], s[3]);
const sensorOpts = () => SENSORS.map((s) => ({ value: s[0], label: s[1] }));

export function coc(sensorId: string) { return diag(sensorOf(sensorId)) / 1500; }
export function hyperfocal(f: number, N: number, c: number) { return (f * f) / (N * c) + f; }

export const photoTools: Tool[] = [
  {
    id: 'ev', name: 'Exposure value', group: G, blurb: 'f-number, shutter and ISO ↔ EV. Equivalent exposures and stops.',
    fields: [
      { id: 'N', label: 'f-number', kind: 'number', default: '8' }, { id: 't', label: 'Shutter (s or 1/n)', kind: 'text', default: '1/125' }, { id: 'iso', label: 'ISO', kind: 'number', default: '100' },
    ],
    run: safe((v, ctx) => {
      const N = num(v, 'N', 'the f-number', ctx), iso = num(v, 'iso', 'the ISO', ctx);
      const ts = v.t.trim().replace(',', '.'); const fr = /^1\s*\/\s*([\d.]+)$/.exec(ts);
      const t = fr ? 1 / Number(fr[1]) : Number(ts.replace(/s$/, ''));
      if (!(N > 0) || !(t > 0) || !(iso > 0)) fail('F-number, shutter and ISO must be positive.');
      const ev = Math.log2((N * N) / t), ev100 = ev - Math.log2(iso / 100);
      const lux = 2.5 * 2 ** ev100, cdm2 = (2 ** ev100) * 12.5 / 100 * (100 / 100);
      const outs: Out[] = [{ label: 'EV at this ISO', value: fmt(ev, ctx, 5) }, { label: 'EV100', value: fmt(ev100, ctx, 5) }, { label: 'Illuminance (incident, C=250)', value: `${fmt(lux, ctx, 4)} lx` }];
      void cdm2;
      for (const n of [1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22]) { const tt = (n * n) / 2 ** ev; outs.push({ label: `Same exposure at f/${n}`, value: tt >= 0.4 ? `${fmt(tt, ctx, 3)} s` : `1/${fmt(1 / tt, ctx, 3)} s` }); }
      return outs;
    }),
  },
  {
    id: 'stops', name: 'Stops and ND filters', group: G, blurb: 'Stops ↔ ratio ↔ ND number ↔ optical density, and what that does to a shutter time.',
    fields: [
      { id: 'mode', label: 'Value is', kind: 'select', default: 'stops', options: sel(['stops', 'Stops'], ['factor', 'Light factor (×)'], ['od', 'Optical density (ND 0.9 = 3 stops)'], ['nd', 'ND number (ND8, ND1000 …)']) },
      { id: 'x', label: 'Value', kind: 'number', default: '10' },
      { id: 't', label: 'Base shutter, seconds', kind: 'number', default: '0,01' },
    ],
    run: safe((v, ctx) => {
      const x = num(v, 'x', 'the value', ctx);
      const st = v.mode === 'stops' ? x : v.mode === 'od' ? x / Math.log10(2) : Math.log2(x);
      if (!isFinite(st)) fail('Not a valid value.');
      const t = numOpt(v, 't', ctx);
      const outs: Out[] = [{ label: 'Stops', value: fmt(st, ctx, 6) }, { label: 'Light reduced by', value: `${fmt(2 ** st, ctx, 6)} ×` }, { label: 'ND number', value: `ND${fmt(2 ** st, ctx, 4)}` }, { label: 'Optical density', value: fmt(st * Math.log10(2), ctx, 4) }, { label: 'Transmission', value: `${fmt(100 / 2 ** st, ctx, 4)} %` }];
      if (t && t > 0) { const nt = t * 2 ** st; outs.push({ label: 'New shutter time', value: nt >= 60 ? `${Math.floor(nt / 60)} min ${fmt(nt % 60, ctx, 3)} s` : `${fmt(nt, ctx, 4)} s` }); }
      return outs;
    }),
  },
  {
    id: 'fstop', name: 'f-number, T-stop, aperture', group: G, blurb: 'f-number ↔ T-stop (with transmission), entrance pupil and f-stop scale.',
    fields: [
      { id: 'f', label: 'Focal length, mm', kind: 'number', default: '50' }, { id: 'N', label: 'f-number', kind: 'number', default: '1,8' }, { id: 'T', label: 'Lens transmission, %', kind: 'number', default: '92' },
    ],
    run: safe((v, ctx) => {
      const f = num(v, 'f', 'the focal length', ctx), N = num(v, 'N', 'the f-number', ctx), tr = num(v, 'T', 'the transmission', ctx);
      if (tr <= 0 || tr > 100 || N <= 0) fail('Transmission is 0–100 %, f-number above 0.');
      return [{ label: 'T-stop', value: `T${fmt(N / Math.sqrt(tr / 100), ctx, 4)}` }, { label: 'Entrance pupil', value: `${fmt(f / N, ctx, 5)} mm` }, { label: 'Stops from f/1', value: fmt(2 * Math.log2(N), ctx, 4) }, { label: 'Relative light vs f/1', value: `1 / ${fmt(N * N, ctx, 4)}` }];
    }),
  },
  {
    id: 'crop', name: 'Crop factor and field of view', group: G, blurb: 'Equivalent focal length and aperture, and angles of view for any sensor.',
    fields: [
      { id: 'sensor', label: 'Sensor', kind: 'select', default: 'apsc', options: sensorOpts },
      { id: 'f', label: 'Focal length, mm', kind: 'number', default: '35' }, { id: 'N', label: 'f-number', kind: 'number', default: '1,4' },
    ],
    run: safe((v, ctx) => {
      const s = sensorOf(v.sensor), f = num(v, 'f', 'the focal length', ctx), N = num(v, 'N', 'the f-number', ctx), crop = diag(SENSORS[0]) / diag(s);
      const fov = (d: number) => deg(2 * Math.atan(d / (2 * f)));
      return [
        { label: 'Crop factor', value: fmt(crop, ctx, 4) }, { label: 'Full-frame equivalent focal length', value: `${fmt(f * crop, ctx, 4)} mm` }, { label: 'Equivalent aperture (depth of field)', value: `f/${fmt(N * crop, ctx, 3)}` },
        { label: 'Horizontal field of view', value: `${fmt(fov(s[2]), ctx, 4)}°` }, { label: 'Vertical field of view', value: `${fmt(fov(s[3]), ctx, 4)}°` }, { label: 'Diagonal field of view', value: `${fmt(fov(diag(s)), ctx, 4)}°` },
      ];
    }),
  },
  {
    id: 'dof', name: 'Depth of field', group: G, blurb: 'Hyperfocal distance, near and far limits.',
    fields: [
      { id: 'sensor', label: 'Sensor', kind: 'select', default: 'ff', options: sensorOpts },
      { id: 'f', label: 'Focal length, mm', kind: 'number', default: '50' }, { id: 'N', label: 'f-number', kind: 'number', default: '8' }, { id: 'd', label: 'Subject distance, m', kind: 'number', default: '3' },
    ],
    run: safe((v, ctx) => {
      const f = num(v, 'f', 'the focal length', ctx), N = num(v, 'N', 'the f-number', ctx), s = num(v, 'd', 'the distance', ctx) * 1000, c = coc(v.sensor);
      const H = hyperfocal(f, N, c), near = (s * (H - f)) / (H + s - 2 * f), far = s >= H ? Infinity : (s * (H - f)) / (H - s);
      const m = (x: number) => (isFinite(x) ? `${fmt(x / 1000, ctx, 4)} m` : 'infinity');
      return [{ label: 'Circle of confusion', value: `${fmt(c * 1000, ctx, 3)} µm`, note: 'sensor diagonal / 1500' }, { label: 'Hyperfocal distance', value: m(H) }, { label: 'Near limit', value: m(near) }, { label: 'Far limit', value: m(far) }, { label: 'Total depth', value: isFinite(far) ? m(far - near) : 'infinity' }];
    }),
  },
  {
    id: 'print', name: 'Print size and pixels', group: G, blurb: 'Pixels ↔ print size at a given resolution, megapixels, pixel pitch.',
    fields: [
      { id: 'w', label: 'Width, pixels', kind: 'number', default: '6000' }, { id: 'h', label: 'Height, pixels', kind: 'number', default: '4000' },
      { id: 'dpi', label: 'Print resolution, dpi', kind: 'number', default: '300' }, { id: 'sw', label: 'Sensor width, mm (for pixel pitch)', kind: 'number', default: '36' },
    ],
    run: safe((v, ctx) => {
      const w = num(v, 'w', 'the width', ctx), h = num(v, 'h', 'the height', ctx), dpi = num(v, 'dpi', 'the dpi', ctx), sw = numOpt(v, 'sw', ctx);
      if (w <= 0 || h <= 0 || dpi <= 0) fail('Values must be positive.');
      const outs: Out[] = [{ label: 'Megapixels', value: fmt((w * h) / 1e6, ctx, 5) }, { label: 'Print size', value: `${fmt((w / dpi) * 2.54, ctx, 4)} × ${fmt((h / dpi) * 2.54, ctx, 4)} cm` }, { label: 'Print size (inches)', value: `${fmt(w / dpi, ctx, 4)} × ${fmt(h / dpi, ctx, 4)} in` }, { label: 'Aspect ratio', value: fmt(w / h, ctx, 5) + ' : 1' }, { label: 'At 150 dpi', value: `${fmt((w / 150) * 2.54, ctx, 4)} × ${fmt((h / 150) * 2.54, ctx, 4)} cm` }, { label: 'Pixels per cm', value: fmt(dpi / 2.54, ctx, 4) }];
      if (sw && sw > 0) outs.push({ label: 'Pixel pitch', value: `${fmt((sw / w) * 1000, ctx, 4)} µm` });
      return outs;
    }),
  },
  // ---------------- astronomy ----------------
  {
    id: 'mag', name: 'Magnitudes', group: G, blurb: 'Magnitude difference ↔ brightness ratio, and distance modulus.',
    fields: [
      { id: 'dm', label: 'Magnitude difference', kind: 'number', default: '5' },
      { id: 'dist', label: 'Distance, parsecs (for distance modulus)', kind: 'number', default: '10' },
    ],
    run: safe((v, ctx) => {
      const dm = num(v, 'dm', 'the magnitude difference', ctx), d = numOpt(v, 'dist', ctx);
      const outs: Out[] = [{ label: 'Brightness ratio', value: `${fmt(10 ** (0.4 * dm), ctx, 6)} ×` }, { label: 'Same as stops', value: fmt(dm / 0.7526, ctx, 5) }];
      if (d && d > 0) outs.push({ label: 'Distance modulus (m − M)', value: fmt(5 * Math.log10(d) - 5, ctx, 6) }, { label: 'Distance in light-years', value: fmt(d * 3.261563777, ctx, 6) });
      return outs;
    }),
  },
  {
    id: 'angsize', name: 'Angular size', group: G, blurb: 'Size and distance ↔ angle, in degrees, arcminutes, arcseconds, milliradians.',
    fields: [
      { id: 'mode', label: 'Find', kind: 'select', default: 'angle', options: sel(['angle', 'Angle from size and distance'], ['size', 'Size from angle and distance']) },
      { id: 'size', label: 'Size (any length unit)', kind: 'number', default: '3474,8', when: { field: 'mode', in: ['angle'] } },
      { id: 'ang', label: 'Angle, arcseconds', kind: 'number', default: '1864', when: { field: 'mode', in: ['size'] } },
      { id: 'dist', label: 'Distance (same unit)', kind: 'number', default: '384400' },
    ],
    run: safe((v, ctx) => {
      const d = num(v, 'dist', 'the distance', ctx);
      let a: number;
      if (v.mode === 'angle') a = 2 * Math.atan(num(v, 'size', 'the size', ctx) / (2 * d)); else a = rad(num(v, 'ang', 'the angle', ctx) / 3600);
      const outs: Out[] = [{ label: 'Degrees', value: fmt(deg(a), ctx, 7) + '°' }, { label: 'Arcminutes', value: fmt(deg(a) * 60, ctx, 7) + '′' }, { label: 'Arcseconds', value: fmt(deg(a) * 3600, ctx, 7) + '″' }, { label: 'Milliradians', value: fmt(a * 1000, ctx, 7) }];
      if (v.mode === 'size') outs.unshift({ label: 'Size', value: fmt(2 * d * Math.tan(a / 2), ctx, 7) });
      return outs;
    }),
  },
  {
    id: 'ra', name: 'Right ascension and declination', group: G, blurb: 'RA hours ↔ degrees, declination DMS ↔ degrees.',
    fields: [
      { id: 'ra', label: 'Right ascension', kind: 'text', default: '5h 34m 31.9s', hint: '5h 34m 31.9s · 5:34:31.9 · 83.633°' },
      { id: 'dec', label: 'Declination', kind: 'text', default: '+22° 00′ 52″', hint: '+22° 00′ 52″ · 22.0144' },
    ],
    run: safe((v, ctx) => {
      const sexa = (s: string): number[] => (s.replace(/[^\d.,+\-\s:]/g, ' ').replace(/,/g, '.').match(/-?[\d.]+/g) ?? []).map(Number);
      const ra = v.ra.trim(), dec = v.dec.trim();
      let raH: number;
      if (/°/.test(ra) || (/^[\d.,]+$/.test(ra) && Number(ra.replace(',', '.')) > 24)) raH = sexa(ra)[0] / 15;
      else { const p = sexa(ra); if (!p.length) fail('Enter right ascension.'); raH = p[0] + (p[1] ?? 0) / 60 + (p[2] ?? 0) / 3600; }
      const neg = /^\s*-/.test(dec) || /−/.test(dec); const dp = sexa(dec.replace('−', '-')).map(Math.abs);
      if (!dp.length) fail('Enter declination.');
      const dd = (neg ? -1 : 1) * (dp[0] + (dp[1] ?? 0) / 60 + (dp[2] ?? 0) / 3600);
      if (Math.abs(dd) > 90 || raH < 0 || raH >= 24) fail('RA must be 0–24 h and declination within ±90°.');
      const hh = Math.floor(raH), mm = Math.floor((raH - hh) * 60), ss = ((raH - hh) * 60 - mm) * 60;
      const ad = Math.abs(dd), dg = Math.floor(ad), am = Math.floor((ad - dg) * 60), as = ((ad - dg) * 60 - am) * 60;
      return [{ label: 'RA hours', value: `${hh}h ${mm}m ${fmt(ss, ctx, 5)}s` }, { label: 'RA degrees', value: fmt(raH * 15, ctx, 8) + '°' }, { label: 'RA decimal hours', value: fmt(raH, ctx, 8) }, { label: 'Dec degrees', value: fmt(dd, ctx, 8) + '°' }, { label: 'Dec DMS', value: `${dd < 0 ? '−' : '+'}${dg}° ${am}′ ${fmt(as, ctx, 4)}″` }];
    }),
  },
  {
    id: 'sidereal', name: 'Sidereal and solar time', group: G, blurb: 'Convert an interval between solar and sidereal time.',
    fields: [{ id: 'mode', label: 'Convert', kind: 'select', default: 'sol', options: sel(['sol', 'Solar → sidereal'], ['sid', 'Sidereal → solar']) }, { id: 'h', label: 'Hours', kind: 'number', default: '24' }],
    run: safe((v, ctx) => {
      const h = num(v, 'h', 'the hours', ctx), k = 1.00273790935;
      const r = v.mode === 'sol' ? h * k : h / k;
      const s = r * 3600;
      return [{ label: 'Result, decimal hours', value: fmt(r, ctx, 10) }, { label: 'h:min:s', value: `${Math.floor(r)} h ${Math.floor((s % 3600) / 60)} min ${fmt(s % 60, ctx, 5)} s` }, { label: 'Sidereal day', value: '23 h 56 min 4.0905 s of solar time' }];
    }),
  },
  {
    id: 'scale', name: 'Image scale', group: G, blurb: 'Arcseconds per pixel, field size and Nyquist sampling for a telescope and camera.',
    fields: [
      { id: 'fl', label: 'Focal length, mm', kind: 'number', default: '1000' }, { id: 'px', label: 'Pixel size, µm', kind: 'number', default: '3,76' },
      { id: 'w', label: 'Sensor width, pixels', kind: 'number', default: '4144' }, { id: 'h', label: 'Sensor height, pixels', kind: 'number', default: '2822' },
    ],
    run: safe((v, ctx) => {
      const fl = num(v, 'fl', 'the focal length', ctx), px = num(v, 'px', 'the pixel size', ctx), w = num(v, 'w', 'the width', ctx), h = num(v, 'h', 'the height', ctx);
      const sc = (px / fl) * 206.265;
      return [{ label: 'Image scale', value: `${fmt(sc, ctx, 5)} ″/px` }, { label: 'Field of view', value: `${fmt((sc * w) / 60, ctx, 4)}′ × ${fmt((sc * h) / 60, ctx, 4)}′` }, { label: 'Field of view (degrees)', value: `${fmt((sc * w) / 3600, ctx, 4)}° × ${fmt((sc * h) / 3600, ctx, 4)}°` }, { label: 'Seeing for good sampling (scale × 2–3)', value: `${fmt(sc * 2, ctx, 3)}″ – ${fmt(sc * 3, ctx, 3)}″` }];
    }),
  },
  {
    id: 'sqm', name: 'Sky darkness', group: G, blurb: 'SQM (mag/arcsec²) ↔ luminance ↔ approximate Bortle class and limiting magnitude.',
    fields: [{ id: 'sqm', label: 'SQM reading, mag/arcsec²', kind: 'number', default: '21,3' }],
    run: safe((v, ctx) => {
      const m = num(v, 'sqm', 'the SQM value', ctx);
      const cd = 10.8e4 * 10 ** (-0.4 * m);
      const table: [number, number, string][] = [[17.5, 9, '9 (inner-city)'], [18.38, 8, '8 (city)'], [18.94, 7, '7 (suburban/urban)'], [19.5, 6, '6 (bright suburban)'], [20.4, 5, '5 (suburban)'], [21.3, 4, '4 (rural/suburban)'], [21.69, 3, '3 (rural)'], [21.89, 2, '2 (typical dark site)'], [99, 1, '1 (excellent dark site)']];
      const b = table.find((r) => m < r[0])![2];
      return [{ label: 'Luminance', value: `${fmt(cd * 1e3, ctx, 4)} mcd/m²` }, { label: 'Approximate Bortle class', value: b, note: 'rough guide, not an official conversion' }, { label: 'Naked-eye limiting magnitude (est.)', value: fmt(7.93 - 5 * Math.log10(10 ** (4.316 - m / 5) + 1), ctx, 3) }];
    }),
  },
];
export type { Ctx };
