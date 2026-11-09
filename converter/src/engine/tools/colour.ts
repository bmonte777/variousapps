import { fail, fmt, safe, type Tool, type Ctx } from './util';

const G = 'Colour and text';
type RGB = [number, number, number];

export const NAMES: Record<string, string> = { black: '000000', white: 'ffffff', red: 'ff0000', lime: '00ff00', blue: '0000ff', yellow: 'ffff00', cyan: '00ffff', aqua: '00ffff', magenta: 'ff00ff', fuchsia: 'ff00ff', silver: 'c0c0c0', gray: '808080', grey: '808080', maroon: '800000', olive: '808000', green: '008000', purple: '800080', teal: '008080', navy: '000080', orange: 'ffa500', pink: 'ffc0cb', brown: 'a52a2a', gold: 'ffd700', coral: 'ff7f50', salmon: 'fa8072', tomato: 'ff6347', crimson: 'dc143c', indigo: '4b0082', violet: 'ee82ee', turquoise: '40e0d0', khaki: 'f0e68c', lavender: 'e6e6fa', beige: 'f5f5dc', ivory: 'fffff0', tan: 'd2b48c', orchid: 'da70d6', plum: 'dda0dd', chocolate: 'd2691e', sienna: 'a0522d', skyblue: '87ceeb', steelblue: '4682b4', slategray: '708090', darkgreen: '006400', darkred: '8b0000', darkblue: '00008b', lightblue: 'add8e6', lightgreen: '90ee90', lightgray: 'd3d3d3', rebeccapurple: '663399', hotpink: 'ff69b4', limegreen: '32cd32', forestgreen: '228b22', royalblue: '4169e1', firebrick: 'b22222', midnightblue: '191970', seagreen: '2e8b57', peru: 'cd853f', wheat: 'f5deb3', linen: 'faf0e6', mintcream: 'f5fffa', aquamarine: '7fffd4', chartreuse: '7fff00', deeppink: 'ff1493', dodgerblue: '1e90ff' };

export function parseColour(text: string): RGB {
  const t = text.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!t) return fail('Enter a colour.');
  const nm = NAMES[t.replace(/ /g, '')];
  const hex = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/.exec(nm ?? t);
  if (hex) {
    let h = hex[1];
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const fn = /^(rgb|hsl|hsv|hsb|cmyk|lab|oklch|oklab)a?\(?\s*([^)]*)\)?$/.exec(t);
  if (fn) {
    const nums = fn[2].split(/[\s,/]+/).filter(Boolean).map((s) => parseFloat(s.replace(/%$/, '')));
    if (nums.some((n) => !isFinite(n))) fail('Numbers expected inside the colour function.');
    switch (fn[1]) {
      case 'rgb': if (nums.length < 3) break; return [nums[0], nums[1], nums[2]].map((x) => clamp(Math.round(x), 0, 255)) as RGB;
      case 'hsl': if (nums.length < 3) break; return hslToRgb(nums[0], nums[1] / 100, nums[2] / 100);
      case 'hsv': case 'hsb': if (nums.length < 3) break; return hsvToRgb(nums[0], nums[1] / 100, nums[2] / 100);
      case 'cmyk': if (nums.length < 4) break; return [0, 1, 2].map((i) => Math.round(255 * (1 - nums[i] / 100) * (1 - nums[3] / 100))) as RGB;
      case 'lab': if (nums.length < 3) break; return labToRgb(nums[0], nums[1], nums[2]);
      case 'oklab': if (nums.length < 3) break; return oklabToRgb(nums[0], nums[1], nums[2]);
      case 'oklch': if (nums.length < 3) break; return oklabToRgb(nums[0], nums[1] * Math.cos((nums[2] * Math.PI) / 180), nums[1] * Math.sin((nums[2] * Math.PI) / 180));
    }
    return fail(`Not enough numbers for ${fn[1]}.`);
  }
  const bare = t.split(/[\s,;]+/).map(Number);
  if (bare.length === 3 && bare.every((n) => isFinite(n))) return bare.map((x) => clamp(Math.round(x), 0, 255)) as RGB;
  return fail('Use #RRGGBB, rgb(…), hsl(…), cmyk(…), lab(…), oklch(…) or a colour name.');
}
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

function hslToRgb(h: number, s: number, l: number): RGB {
  h = ((h % 360) + 360) % 360;
  const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  return [0, 8, 4].map((n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))))) as RGB;
}
function hsvToRgb(h: number, s: number, v: number): RGB {
  h = ((h % 360) + 360) % 360;
  const f = (n: number) => { const k = (n + h / 60) % 6; return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))); };
  return [f(5), f(3), f(1)];
}
const lin = (c: number) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const unlin = (c: number) => Math.round(255 * clamp(c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055, 0, 1));
function toXyz([r, g, b]: RGB): [number, number, number] {
  const R = lin(r), G2 = lin(g), B = lin(b);
  return [0.4124564 * R + 0.3575761 * G2 + 0.1804375 * B, 0.2126729 * R + 0.7151522 * G2 + 0.072175 * B, 0.0193339 * R + 0.119192 * G2 + 0.9503041 * B];
}
const WHITE = [0.95047, 1, 1.08883];
function toLab(rgb: RGB): [number, number, number] {
  const xyz = toXyz(rgb);
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const [fx, fy, fz] = xyz.map((v, i) => f(v / WHITE[i]));
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
function labToRgb(L: number, a: number, b: number): RGB {
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
  const inv = (t: number) => (t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27));
  const X = inv(fx) * WHITE[0], Y = (L > 8 ? fy ** 3 : L / (24389 / 27)) * 1, Z = inv(fz) * WHITE[2];
  return [unlin(3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z), unlin(-0.969266 * X + 1.8760108 * Y + 0.041556 * Z), unlin(0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z)];
}
function toOklab([r, g, b]: RGB): [number, number, number] {
  const R = lin(r), G2 = lin(g), B = lin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G2 + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G2 + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G2 + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function oklabToRgb(L: number, a: number, b: number): RGB {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [unlin(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), unlin(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), unlin(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)];
}
function hsl([r, g, b]: RGB) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  return { h, s, l, v: mx, sv: mx === 0 ? 0 : d / mx };
}
export function luminance(rgb: RGB) { return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]); }
export function contrast(a: RGB, b: RGB) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
const hex2 = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0').toUpperCase();
const n1 = (x: number, c: Ctx, s = 4) => fmt(x, c, s);

export function describeColour(rgb: RGB, c: Ctx) {
  const k = hsl(rgb), lab = toLab(rgb), ok = toOklab(rgb);
  const kk = 1 - Math.max(...rgb) / 255;
  const cm = kk >= 1 ? [0, 0, 0] : rgb.map((x) => (1 - x / 255 - kk) / (1 - kk));
  const lch = [lab[0], Math.hypot(lab[1], lab[2]), (Math.atan2(lab[2], lab[1]) * 180 / Math.PI + 360) % 360];
  const okc = [ok[0], Math.hypot(ok[1], ok[2]), (Math.atan2(ok[2], ok[1]) * 180 / Math.PI + 360) % 360];
  const name = Object.entries(NAMES).sort((a, b) => dist(a[1]) - dist(b[1]))[0];
  function dist(h: string) { const q = parseColour(h); return (q[0] - rgb[0]) ** 2 + (q[1] - rgb[1]) ** 2 + (q[2] - rgb[2]) ** 2; }
  const exact = dist(name[1]) === 0;
  return [
    { label: 'HEX', value: '#' + rgb.map(hex2).join('') },
    { label: 'RGB', value: `rgb(${rgb.join(', ')})` },
    { label: 'RGB percent', value: rgb.map((x) => n1(x / 2.55, c, 4)).join(' %, ') + ' %' },
    { label: 'HSL', value: `hsl(${n1(k.h, c)}°, ${n1(k.s * 100, c)}%, ${n1(k.l * 100, c)}%)` },
    { label: 'HSV / HSB', value: `${n1(k.h, c)}°, ${n1(k.sv * 100, c)}%, ${n1(k.v * 100, c)}%` },
    { label: 'CMYK (naive)', value: `${n1(cm[0] * 100, c, 3)}, ${n1(cm[1] * 100, c, 3)}, ${n1(cm[2] * 100, c, 3)}, ${n1(kk * 100, c, 3)}`, note: 'no ICC profile; not for press' },
    { label: 'CIE Lab (D65)', value: `${n1(lab[0], c)}, ${n1(lab[1], c)}, ${n1(lab[2], c)}` },
    { label: 'LCH', value: `${n1(lch[0], c)}, ${n1(lch[1], c)}, ${n1(lch[2], c)}°` },
    { label: 'OKLab', value: `${n1(ok[0], c)}, ${n1(ok[1], c)}, ${n1(ok[2], c)}` },
    { label: 'OKLCH', value: `oklch(${n1(okc[0], c)} ${n1(okc[1], c)} ${n1(okc[2], c)})` },
    { label: exact ? 'Name' : 'Nearest name', value: name[0], note: 'short list of common names' },
    { label: 'Contrast vs white / black', value: `${n1(contrast(rgb, [255, 255, 255]), c, 3)} : 1 / ${n1(contrast(rgb, [0, 0, 0]), c, 3)} : 1` },
  ];
}

export const colourTools: Tool[] = [{
  id: 'colour', name: 'Colour', group: G, blurb: 'HEX, RGB, HSL, HSV, CMYK, Lab, LCH, OKLab and OKLCH from any one of them.',
  fields: [{ id: 'text', label: 'Colour', kind: 'text', default: '#E8590C', hint: '#RRGGBB · rgb(232,89,12) · hsl(21 90% 48%) · oklch(0.65 0.18 45) · tomato' }],
  run: safe((v, ctx) => describeColour(parseColour(v.text), ctx)),
}];
