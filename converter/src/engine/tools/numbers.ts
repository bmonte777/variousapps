import { Decimal } from '../decimal';
import { PREFIXES } from '../prefixes';
import { fail, fmt, num, safe, sel, type Tool } from './util';

const G = 'Numbers';

// ---------- number words ----------
const EN_ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const EN_SCALE = ['', 'thousand', 'million', 'billion', 'trillion', 'quadrillion'];

function enBelow1000(n: number): string {
  const parts: string[] = [];
  if (n >= 100) { parts.push(EN_ONES[Math.floor(n / 100)] + ' hundred'); n %= 100; }
  if (n > 0) {
    if (n < 20) parts.push(EN_ONES[n]);
    else parts.push(EN_TENS[Math.floor(n / 10)] + (n % 10 ? '-' + EN_ONES[n % 10] : ''));
  }
  return parts.join(' and ');
}
export function wordsEN(n: bigint): string {
  if (n === 0n) return 'zero';
  if (n < 0n) return 'minus ' + wordsEN(-n);
  const groups: number[] = [];
  let x = n;
  while (x > 0n) { groups.push(Number(x % 1000n)); x /= 1000n; }
  if (groups.length > EN_SCALE.length) fail('Numbers above 999 quadrillion are not supported in words.');
  const out: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    if (!groups[i]) continue;
    let w = enBelow1000(groups[i]);
    if (i === 0 && out.length && groups[i] < 100) w = 'and ' + w;
    out.push(EN_SCALE[i] ? `${w} ${EN_SCALE[i]}` : w);
  }
  return out.join(', ').replace(/, and /g, ' and ');
}

const PT_ONES = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'catorze', 'quinze', 'dezasseis', 'dezassete', 'dezoito', 'dezanove'];
const PT_TENS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const PT_HUND = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];

function ptBelow1000(n: number): string {
  if (n === 100) return 'cem';
  const parts: string[] = [];
  if (n >= 100) { parts.push(PT_HUND[Math.floor(n / 100)]); n %= 100; }
  if (n > 0) {
    if (n < 20) parts.push(PT_ONES[n]);
    else { parts.push(PT_TENS[Math.floor(n / 10)]); if (n % 10) parts.push(PT_ONES[n % 10]); }
  }
  return parts.join(' e ');
}
function ptBelowMillion(n: number): string {
  const th = Math.floor(n / 1000), rest = n % 1000;
  const parts: string[] = [];
  if (th) parts.push(th === 1 ? 'mil' : ptBelow1000(th) + ' mil');
  if (rest) {
    const joiner = th && (rest < 100 || rest % 100 === 0) ? ' e ' : th ? ' ' : '';
    parts.push(joiner + ptBelow1000(rest));
  }
  return parts.join('').trim();
}
/** European Portuguese, long scale: mil milhões = 10⁹, bilião = 10¹². */
export function wordsPT(n: bigint): string {
  if (n === 0n) return 'zero';
  if (n < 0n) return 'menos ' + wordsPT(-n);
  if (n >= 1000000000000n) fail('Numbers from one trillion up are not supported in Portuguese words.');
  const millions = Number(n / 1000000n), rest = Number(n % 1000000n);
  const parts: string[] = [];
  if (millions) parts.push(millions === 1 ? 'um milhão' : ptBelowMillion(millions) + ' milhões');
  if (rest) {
    const joiner = millions && (rest < 100 || (rest < 1000 && rest % 100 === 0) || rest % 1000 === 0 && rest < 1000000 && rest / 1000 < 100) ? ' e ' : millions ? ' ' : '';
    parts.push(joiner + ptBelowMillion(rest));
  }
  return parts.join('').trim();
}

// ---------- Roman numerals ----------
const ROMAN: [number, string][] = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
export function toRoman(n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > 3999) fail('Roman numerals cover 1 to 3999.');
  let s = '';
  for (const [v, r] of ROMAN) while (n >= v) { s += r; n -= v; }
  return s;
}
export function fromRoman(text: string): number {
  const t = text.toUpperCase();
  if (!/^[MDCLXVI]+$/.test(t)) fail('Not a Roman numeral.');
  const val: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  let total = 0;
  for (let i = 0; i < t.length; i++) {
    const a = val[t[i]], b = val[t[i + 1]] ?? 0;
    total += a < b ? -a : a;
  }
  if (toRoman(total) !== t) fail(`"${text}" is not the standard form (${toRoman(total)}).`);
  return total;
}

// ---------- bases ----------
function parseInBase(text: string, base: number): bigint {
  const t = text.trim().replace(/[_\s]/g, '').toLowerCase();
  const neg = t.startsWith('-');
  const body = neg ? t.slice(1) : t;
  if (!body) fail('Enter a number.');
  let n = 0n;
  for (const ch of body) {
    const d = parseInt(ch, 36);
    if (Number.isNaN(d) || d >= base) return fail(`"${ch}" is not a digit in base ${base}.`);
    n = n * BigInt(base) + BigInt(d);
  }
  return neg ? -n : n;
}

// ---------- rational approximation ----------
export function toFraction(x: number, maxDen = 1000): [number, number] {
  const sign = x < 0 ? -1 : 1;
  let a = Math.abs(x);
  let h1 = 1, h0 = 0, k1 = 0, k0 = 1;
  let b = a;
  for (let i = 0; i < 40; i++) {
    const ai = Math.floor(b);
    const h2 = ai * h1 + h0, k2 = ai * k1 + k0;
    if (k2 > maxDen) break;
    h0 = h1; h1 = h2; k0 = k1; k1 = k2;
    if (Math.abs(a - h1 / k1) < 1e-12) break;
    b = 1 / (b - ai);
    if (!isFinite(b)) break;
  }
  return [sign * h1, k1];
}

function parseRational(text: string, ctx: { decimal: 'comma' | 'point' }): number {
  const t = text.trim();
  const pct = /^(.*?)\s*%$/.exec(t);
  const toNum = (s: string) => {
    const mixed = /^(-?\d+)\s+(\d+)\s*\/\s*(\d+)$/.exec(s.trim());
    if (mixed) { const w = Number(mixed[1]); const f = Number(mixed[2]) / Number(mixed[3]); return w < 0 ? w - f : w + f; }
    const frac = /^(-?[\d.,]+)\s*\/\s*([\d.,]+)$/.exec(s.trim());
    if (frac) return Number(frac[1].replace(',', '.')) / Number(frac[2].replace(',', '.'));
    const colon = /^([\d.,]+)\s*:\s*([\d.,]+)$/.exec(s.trim());
    if (colon) return Number(colon[1].replace(',', '.')) / Number(colon[2].replace(',', '.'));
    const d = Number((ctx.decimal === 'comma' ? s.replace(',', '.') : s.replace(/,/g, '')).replace(/\s/g, ''));
    return d;
  };
  if (pct) return toNum(pct[1]) / 100;
  const v = toNum(t);
  if (!isFinite(v)) fail('Enter a decimal, a fraction such as 3/8, a mixed number such as 2 1/4, or a percentage such as 37.5%.');
  return v;
}

function indianGroup(intPart: string): string {
  const neg = intPart.startsWith('-') ? '-' : '';
  const d = neg ? intPart.slice(1) : intPart;
  if (d.length <= 3) return neg + d;
  return neg + d.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + d.slice(-3);
}

export const numberTools: Tool[] = [
  {
    id: 'base', name: 'Number bases', group: G, blurb: 'Binary, octal, decimal, hexadecimal and any base from 2 to 36. Whole numbers of any size.',
    fields: [
      { id: 'text', label: 'Number', kind: 'text', default: '255', hint: 'Prefixes 0x, 0b and 0o are understood' },
      { id: 'base', label: 'Written in base', kind: 'select', default: 'auto', options: sel(['auto', 'Auto (from prefix, else decimal)'], '2', '8', '10', '16', '36') },
      { id: 'custom', label: 'Extra base to show', kind: 'number', default: '5', hint: '2 to 36' },
    ],
    run: safe((v, ctx) => {
      let text = v.text.trim().toLowerCase();
      let base = v.base === 'auto' ? 10 : Number(v.base);
      if (v.base === 'auto') {
        const m = /^(-?)0([xbo])(.+)$/.exec(text);
        if (m) { base = m[2] === 'x' ? 16 : m[2] === 'b' ? 2 : 8; text = m[1] + m[3]; }
      } else text = text.replace(/^(-?)0[xbo]/, '$1');
      const n = parseInBase(text, base);
      const custom = Math.round(num(v, 'custom', 'the extra base', ctx));
      if (custom < 2 || custom > 36) fail('The extra base must be between 2 and 36.');
      const s = (b: number) => n.toString(b).toUpperCase();
      return [
        { label: 'Binary (2)', value: s(2) }, { label: 'Octal (8)', value: s(8) }, { label: 'Decimal (10)', value: n.toString(10) },
        { label: 'Hexadecimal (16)', value: s(16) }, { label: 'Base 36', value: s(36) }, { label: `Base ${custom}`, value: s(custom) },
      ];
    }),
  },
  {
    id: 'roman', name: 'Roman numerals', group: G, blurb: 'Number to Roman numeral and back, 1 to 3999.',
    fields: [{ id: 'text', label: 'Number or numeral', kind: 'text', default: '2026' }],
    run: safe((v) => {
      const t = v.text.trim();
      if (/^[MDCLXVImdclxvi]+$/.test(t)) { const n = fromRoman(t); return [{ label: 'Number', value: String(n) }, { label: 'Standard form', value: toRoman(n) }]; }
      const n = Number(t.replace(/[\s,.]/g, ''));
      if (!Number.isFinite(n)) fail('Enter a whole number or a Roman numeral.');
      return [{ label: 'Roman numeral', value: toRoman(n) }, { label: 'Number', value: String(n) }];
    }),
  },
  {
    id: 'words', name: 'Number in words', group: G, blurb: 'English and European Portuguese (long scale: mil milhões, bilião).',
    fields: [{ id: 'text', label: 'Whole number', kind: 'text', default: '1234567' }],
    run: safe((v) => {
      const t = v.text.trim().replace(/[\s.,_]/g, '');
      if (!/^-?\d+$/.test(t)) fail('Enter a whole number.');
      const n = BigInt(t);
      return [{ label: 'English', value: wordsEN(n) }, { label: 'Português (Portugal)', value: wordsPT(n) }];
    }),
  },
  {
    id: 'fraction', name: 'Fractions, decimals, percent', group: G, blurb: 'Type any of: 0.375, 3/8, 2 1/4, 37.5%, 3:8.',
    fields: [
      { id: 'text', label: 'Value', kind: 'text', default: '3/8' },
      { id: 'den', label: 'Largest denominator', kind: 'number', default: '64', hint: 'for the nearest fraction' },
    ],
    run: safe((v, ctx) => {
      const x = parseRational(v.text, ctx);
      const maxDen = Math.max(1, Math.round(num(v, 'den', 'the largest denominator', ctx)));
      const [n, d] = toFraction(x, maxDen);
      const exact = Math.abs(n / d - x) < 1e-12;
      const whole = Math.trunc(n / d), rem = Math.abs(n) - Math.abs(whole) * d;
      const outs = [
        { label: 'Decimal', value: fmt(x, ctx, 12) },
        { label: 'Percent', value: fmt(x * 100, ctx, 12) + ' %' },
        { label: 'Per mille', value: fmt(x * 1000, ctx, 12) + ' ‰' },
        { label: exact ? 'Fraction' : `Nearest fraction (denominator ≤ ${maxDen})`, value: d === 1 ? String(n) : `${n}/${d}`, note: exact ? undefined : `error ${fmt(Math.abs(n / d - x), ctx, 3)}` },
      ];
      if (Math.abs(whole) >= 1 && rem) outs.push({ label: 'Mixed number', value: `${whole} ${rem}/${d}` });
      if (x !== 0) outs.push({ label: 'Ratio 1 : x', value: `1 : ${fmt(1 / x, ctx, 8)}` });
      return outs;
    }),
  },
  {
    id: 'notation', name: 'Notation and grouping', group: G, blurb: 'Scientific, engineering and Indian (lakh, crore) forms of one number.',
    fields: [
      { id: 'text', label: 'Number', kind: 'text', default: '123456789.5' },
      { id: 'sig', label: 'Significant digits', kind: 'number', default: '6' },
    ],
    run: safe((v, ctx) => {
      const n = new Decimal(((): string => { const d = ctx.decimal === 'comma' ? v.text.replace(',', '.') : v.text.replace(/,/g, ''); return d.replace(/\s/g, ''); })());
      if (n.isNaN()) fail('Enter a number.');
      const sig = Math.max(1, Math.min(30, Math.round(num(v, 'sig', 'the significant digits', ctx))));
      const exp = n.isZero() ? 0 : n.abs().e;
      const eng = Math.floor(exp / 3) * 3;
      const mant = n.div(new Decimal(10).pow(eng)).toSignificantDigits(sig);
      const sciMant = n.div(new Decimal(10).pow(exp)).toSignificantDigits(sig);
      const [i, f] = n.toFixed().split('.');
      const crore = n.abs().div(1e7), lakh = n.abs().div(1e5);
      const outs = [
        { label: 'Scientific', value: `${sciMant.toString().replace('.', ctx.decimal === 'comma' ? ',' : '.')} × 10^${exp}` },
        { label: 'Engineering', value: `${mant.toString().replace('.', ctx.decimal === 'comma' ? ',' : '.')} × 10^${eng}` },
        { label: 'E notation', value: n.toSignificantDigits(sig).toExponential() },
        { label: 'International grouping', value: fmt(n, ctx, 30) },
        { label: 'Indian grouping', value: indianGroup(i) + (f ? (ctx.decimal === 'comma' ? ',' : '.') + f : '') },
      ];
      if (n.abs().gte(1e5)) outs.push({ label: 'Lakh / crore', value: n.abs().gte(1e7) ? `${fmt(crore, ctx, 8)} crore` : `${fmt(lakh, ctx, 8)} lakh` });
      return outs;
    }),
  },
  {
    id: 'siprefix', name: 'SI prefixes', group: G, blurb: 'One value shown with every prefix from quetta to quecto.',
    fields: [
      { id: 'value', label: 'Value', kind: 'number', default: '4,7' },
      { id: 'from', label: 'Prefix of the value', kind: 'select', default: '0', options: PREFIXES.map((p) => ({ value: String(p.exp), label: `${p.name} (${p.symbol})` })).concat([{ value: '0', label: 'none' }]).sort((a, b) => Number(b.value) - Number(a.value)) },
    ],
    run: safe((v, ctx) => {
      const x = new Decimal(num(v, 'value', 'the value', ctx));
      const from = Number(v.from);
      const base = x.mul(new Decimal(10).pow(from));
      return [{ label: 'none', value: fmt(base, ctx, 12) }, ...PREFIXES.map((p) => ({ label: `${p.name} (${p.symbol})`, value: fmt(base.div(new Decimal(10).pow(p.exp)), ctx, 12) }))];
    }),
  },
];
