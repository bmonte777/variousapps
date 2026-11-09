import { fail, fmt, num, safe, sel, numOpt, type Tool, type Out } from './util';

const G = 'Home, size and screen';

// ---------- cooking ----------
export const INGREDIENTS: [string, string, number][] = [ // g per US cup (240 mL)
  ['water', 'Water, milk (240 g/cup)', 240], ['flour', 'Plain flour (125 g/cup)', 125], ['bread', 'Bread flour (127 g/cup)', 127], ['sugar', 'Granulated sugar (200 g/cup)', 200], ['icing', 'Icing sugar (120 g/cup)', 120], ['brown', 'Brown sugar, packed (213 g/cup)', 213],
  ['butter', 'Butter (227 g/cup)', 227], ['oil', 'Oil (216 g/cup)', 216], ['honey', 'Honey (340 g/cup)', 340], ['rice', 'Rice, raw (185 g/cup)', 185], ['oats', 'Rolled oats (90 g/cup)', 90], ['cocoa', 'Cocoa powder (85 g/cup)', 85], ['salt', 'Table salt (288 g/cup)', 288], ['almonds', 'Ground almonds (96 g/cup)', 96], ['cream', 'Cream (232 g/cup)', 232],
];
const GAS: [number, string, string, string][] = [[0.25, '225 °F', '110 °C', 'Very cool'], [0.5, '250 °F', '120 °C', 'Very cool'], [1, '275 °F', '140 °C', 'Cool'], [2, '300 °F', '150 °C', 'Cool'], [3, '325 °F', '160 °C', 'Moderate'], [4, '350 °F', '180 °C', 'Moderate'], [5, '375 °F', '190 °C', 'Moderately hot'], [6, '400 °F', '200 °C', 'Hot'], [7, '425 °F', '220 °C', 'Hot'], [8, '450 °F', '230 °C', 'Very hot'], [9, '475 °F', '240 °C', 'Very hot']];

// ---------- sizes ----------
// ring: inner circumference in mm → ISO size = circumference; US size = (diam_mm − 11.63)/0.8128
const ringDiam = (c: number) => c / Math.PI;

// ---------- paper ----------
function isoDims(series: 'A' | 'B' | 'C', n: number): [number, number] {
  const A_EXACT: Record<number, [number, number]> = { 0: [841, 1189], 1: [594, 841], 2: [420, 594], 3: [297, 420], 4: [210, 297], 5: [148, 210], 6: [105, 148], 7: [74, 105], 8: [52, 74], 9: [37, 52], 10: [26, 37] };
  const B_EXACT: Record<number, [number, number]> = { 0: [1000, 1414], 1: [707, 1000], 2: [500, 707], 3: [353, 500], 4: [250, 353], 5: [176, 250], 6: [125, 176], 7: [88, 125], 8: [62, 88], 9: [44, 62], 10: [31, 44] };
  const C_EXACT: Record<number, [number, number]> = { 0: [917, 1297], 1: [648, 917], 2: [458, 648], 3: [324, 458], 4: [229, 324], 5: [162, 229], 6: [114, 162], 7: [81, 114], 8: [57, 81], 9: [40, 57], 10: [28, 40] };
  return (series === 'A' ? A_EXACT : series === 'B' ? B_EXACT : C_EXACT)[n];
}
const US_PAPER: [string, number, number][] = [['US Letter', 215.9, 279.4], ['US Legal', 215.9, 355.6], ['US Tabloid / Ledger', 279.4, 431.8], ['US Executive', 184.15, 266.7], ['Half Letter / Statement', 139.7, 215.9]];

export const homeTools: Tool[] = [
  {
    id: 'cooking', name: 'Cooking: volume ↔ weight', group: G, blurb: 'Cups, spoons and millilitres to grams for common ingredients. Typical values; flour and sugar vary by how you scoop.',
    fields: [
      { id: 'ing', label: 'Ingredient', kind: 'select', default: 'flour', options: INGREDIENTS.map((i) => ({ value: i[0], label: i[1] })) },
      { id: 'unit', label: 'Amount in', kind: 'select', default: 'cup', options: sel(['cup', 'US cups'], ['tbsp', 'US tablespoons'], ['tsp', 'US teaspoons'], ['ml', 'Millilitres'], ['metric-cup', 'Metric cups (250 mL)'], ['g', 'Grams (to volume)'], ['oz', 'Ounces by weight (to volume)']) },
      { id: 'x', label: 'Amount', kind: 'number', default: '1,5' },
    ],
    run: safe((v, ctx) => {
      const cupG = INGREDIENTS.find((i) => i[0] === v.ing)![2], x = num(v, 'x', 'the amount', ctx);
      const mlPerG = 240 / cupG;
      const mlOf: Record<string, number> = { cup: 240, tbsp: 14.7867648, tsp: 4.92892159, ml: 1, 'metric-cup': 250 };
      const g = v.unit === 'g' ? x : v.unit === 'oz' ? x * 28.349523125 : (x * mlOf[v.unit]) / mlPerG;
      const ml = g * mlPerG;
      return [{ label: 'Grams', value: fmt(g, ctx, 4) }, { label: 'Ounces (weight)', value: fmt(g / 28.349523125, ctx, 4) }, { label: 'Millilitres', value: fmt(ml, ctx, 4) }, { label: 'US cups', value: fmt(ml / 240, ctx, 4) }, { label: 'Tablespoons', value: fmt(ml / 14.7867648, ctx, 4) }, { label: 'Teaspoons', value: fmt(ml / 4.92892159, ctx, 4) }];
    }),
  },
  {
    id: 'oven', name: 'Oven temperatures', group: G, blurb: 'Gas mark, °C (conventional and fan), °F.',
    fields: [{ id: 'mode', label: 'Input is', kind: 'select', default: 'c', options: sel(['c', '°C conventional'], ['f', '°F'], ['gas', 'Gas mark']) }, { id: 'x', label: 'Value', kind: 'number', default: '180' }],
    run: safe((v, ctx) => {
      const x = num(v, 'x', 'the value', ctx);
      let c: number;
      if (v.mode === 'gas') { const g = GAS.find((r) => r[0] === x); if (!g) return fail('Gas marks: 1/4, 1/2, 1 … 9 (enter 0.25 or 0.5 for fractions).'); c = parseInt(g[2]); } else c = v.mode === 'c' ? x : ((x - 32) * 5) / 9;
      const near = GAS.reduce((a, b) => (Math.abs(parseInt(b[2]) - c) < Math.abs(parseInt(a[2]) - c) ? b : a));
      return [{ label: '°C (conventional)', value: fmt(c, ctx, 4) }, { label: '°C (fan, −20)', value: fmt(c - 20, ctx, 4) }, { label: '°F', value: fmt((c * 9) / 5 + 32, ctx, 4) }, { label: 'Nearest gas mark', value: String(near[0]), note: `${near[3]} — ${near[2]}` }];
    }),
  },
  {
    id: 'shoe', name: 'Shoe sizes', group: G, blurb: 'EU (Paris points), UK, US men, US women and foot length. Brands differ by up to a size, so treat as a guide.',
    fields: [
      { id: 'sys', label: 'System', kind: 'select', default: 'eu', options: sel(['eu', 'EU'], ['uk', 'UK'], ['usm', 'US men'], ['usw', 'US women'], ['cm', 'Foot length, cm']) },
      { id: 'x', label: 'Size', kind: 'number', default: '42' },
    ],
    run: safe((v, ctx) => {
      const x = num(v, 'x', 'the size', ctx);
      // Foot length L (cm); last length = L + 1.5 cm allowance. EU = 1.5 × last (Paris points); UK = 3 × last(in) − 25.
      let L: number;
      if (v.sys === 'cm') L = x;
      else if (v.sys === 'eu') L = x / 1.5 - 1.5;
      else if (v.sys === 'uk') L = ((x + 25) / 3) * 2.54 - 1.5;
      else if (v.sys === 'usm') L = ((x - 1 + 25) / 3) * 2.54 - 1.5;
      else L = ((x - 2.5 + 25) / 3) * 2.54 - 1.5;
      const uk = ((L + 1.5) / 2.54) * 3 - 25;
      const eu = 1.5 * (L + 1.5);
      return [{ label: 'Foot length', value: `${fmt(L, ctx, 4)} cm` }, { label: 'EU', value: fmt(eu, ctx, 3) }, { label: 'UK', value: fmt(uk, ctx, 3) }, { label: 'US men', value: fmt(uk + 1, ctx, 3) }, { label: 'US women', value: fmt(uk + 2.5, ctx, 3) }, { label: 'Japan (cm)', value: fmt(L, ctx, 3), note: 'JP size is the foot length in cm' }];
    }),
  },
  {
    id: 'ring', name: 'Ring sizes', group: G, blurb: 'Inner circumference or diameter ↔ ISO, US and UK sizes.',
    fields: [{ id: 'mode', label: 'Input is', kind: 'select', default: 'circ', options: sel(['circ', 'Inner circumference, mm (= ISO/EU size)'], ['diam', 'Inner diameter, mm']) }, { id: 'x', label: 'Value', kind: 'number', default: '57' }],
    run: safe((v, ctx) => {
      const x = num(v, 'x', 'the value', ctx), c = v.mode === 'circ' ? x : x * Math.PI, d = ringDiam(c);
      const us = (d - 11.63) / 0.8128;
      return [{ label: 'Inner diameter', value: `${fmt(d, ctx, 4)} mm` }, { label: 'Inner circumference / ISO size', value: `${fmt(c, ctx, 4)} mm` }, { label: 'US / Canada', value: fmt(us, ctx, 3) }, { label: 'Japan', value: fmt(c - 40, ctx, 3), note: 'approximate (circumference − 40)' }];
    }),
  },
  {
    id: 'paper', name: 'Paper sizes', group: G, blurb: 'ISO A, B, C series and US sizes in mm, cm, inches and points. Pixels at common resolutions.',
    fields: [
      { id: 'size', label: 'Paper', kind: 'select', default: 'A4', options: () => [...['A', 'B', 'C'].flatMap((s) => Array.from({ length: 11 }, (_, n) => ({ value: `${s}${n}`, label: `${s}${n}` }))), ...US_PAPER.map((p) => ({ value: p[0], label: p[0] }))] },
      { id: 'orient', label: 'Orientation', kind: 'select', default: 'p', options: sel(['p', 'Portrait'], ['l', 'Landscape']) },
    ],
    run: safe((v, ctx) => {
      let w: number, h: number;
      const us = US_PAPER.find((p) => p[0] === v.size);
      if (us) [, w, h] = us; else [w, h] = isoDims(v.size[0] as 'A' | 'B' | 'C', Number(v.size.slice(1)));
      if (v.orient === 'l') [w, h] = [h, w];
      const px = (dpi: number) => `${Math.round((w / 25.4) * dpi)} × ${Math.round((h / 25.4) * dpi)}`;
      return [{ label: 'Millimetres', value: `${fmt(w, ctx, 5)} × ${fmt(h, ctx, 5)}` }, { label: 'Centimetres', value: `${fmt(w / 10, ctx, 5)} × ${fmt(h / 10, ctx, 5)}` }, { label: 'Inches', value: `${fmt(w / 25.4, ctx, 5)} × ${fmt(h / 25.4, ctx, 5)}` }, { label: 'PostScript points', value: `${fmt((w / 25.4) * 72, ctx, 5)} × ${fmt((h / 25.4) * 72, ctx, 5)}` }, { label: 'Pixels at 72 dpi', value: px(72) }, { label: 'Pixels at 150 dpi', value: px(150) }, { label: 'Pixels at 300 dpi', value: px(300) }, { label: 'Area', value: `${fmt((w * h) / 1e6, ctx, 5)} m²` }];
    }),
  },
  {
    id: 'screen', name: 'Screen and CSS units', group: G, blurb: 'px, pt, em, rem, vw; and pixel density from diagonal and resolution.',
    fields: [
      { id: 'mode', label: 'Input is', kind: 'select', default: 'px', options: sel(['px', 'CSS pixels'], ['pt', 'Points'], ['rem', 'rem'], ['em', 'em'], ['mm', 'Millimetres'], ['in', 'Inches']) },
      { id: 'x', label: 'Value', kind: 'number', default: '16' }, { id: 'base', label: 'Root font size, px', kind: 'number', default: '16' }, { id: 'vw', label: 'Viewport width, px', kind: 'number', default: '1920' },
    ],
    run: safe((v, ctx) => {
      const x = num(v, 'x', 'the value', ctx), base = num(v, 'base', 'the font size', ctx), vw = num(v, 'vw', 'the viewport', ctx);
      const px = { px: x, pt: (x * 96) / 72, rem: x * base, em: x * base, mm: (x * 96) / 25.4, in: x * 96 }[v.mode]!;
      return [{ label: 'CSS pixels', value: fmt(px, ctx, 6) }, { label: 'Points', value: fmt((px * 72) / 96, ctx, 6) }, { label: 'rem / em', value: fmt(px / base, ctx, 6) }, { label: 'Millimetres (CSS)', value: fmt((px * 25.4) / 96, ctx, 6) }, { label: 'Inches (CSS)', value: fmt(px / 96, ctx, 6) }, { label: 'Percent of viewport width', value: fmt((px / vw) * 100, ctx, 5) + ' vw' }];
    }),
  },
  {
    id: 'ppi', name: 'Pixel density', group: G, blurb: 'Diagonal and resolution → ppi, physical size and megapixels.',
    fields: [{ id: 'w', label: 'Width, pixels', kind: 'number', default: '2560' }, { id: 'h', label: 'Height, pixels', kind: 'number', default: '1440' }, { id: 'd', label: 'Diagonal, inches', kind: 'number', default: '27' }],
    run: safe((v, ctx) => {
      const w = num(v, 'w', 'the width', ctx), h = num(v, 'h', 'the height', ctx), d = num(v, 'd', 'the diagonal', ctx);
      if (w <= 0 || h <= 0 || d <= 0) fail('Values must be positive.');
      const ppi = Math.hypot(w, h) / d, wi = (d * w) / Math.hypot(w, h), hi = (d * h) / Math.hypot(w, h);
      return [{ label: 'Pixel density', value: `${fmt(ppi, ctx, 5)} ppi` }, { label: 'Pixels per cm', value: fmt(ppi / 2.54, ctx, 5) }, { label: 'Pixel pitch', value: `${fmt(25400 / ppi, ctx, 4)} µm` }, { label: 'Screen size', value: `${fmt(wi * 2.54, ctx, 4)} × ${fmt(hi * 2.54, ctx, 4)} cm` }, { label: 'Megapixels', value: fmt((w * h) / 1e6, ctx, 4) }, { label: 'Aspect', value: fmt(w / h, ctx, 4) + ' : 1' }];
    }),
  },
];
export { numOpt };
