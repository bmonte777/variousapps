import { Decimal } from './decimal';

export interface FormatOptions {
  /** Significant digits kept in the result. */
  sig: number;
  decimal: 'comma' | 'point';
}

const NNBSP = ' ';

function group(intPart: string, sep: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
}

/** Plain, grouped number text. Very large and very small values switch to scientific notation. */
export function formatDecimal(x: Decimal, opt: FormatOptions): string {
  if (x.isNaN()) return '–';
  if (!x.isFinite()) return x.isNegative() ? '−∞' : '∞';
  if (x.isZero()) return '0';
  const dec = opt.decimal === 'comma' ? ',' : '.';
  const grp = opt.decimal === 'comma' ? NNBSP : ',';
  const r = x.toSignificantDigits(opt.sig);
  const abs = r.abs();
  const neg = r.isNegative() ? '−' : '';
  if (abs.gte('1e15') || abs.lt('1e-7')) {
    const [m, e] = abs.toExponential().split('e');
    const exp = e.replace('+', '');
    return `${neg}${m.replace('.', dec)}×10${toSuperscript(exp)}`;
  }
  const [i, f] = abs.toFixed().split('.');
  return `${neg}${group(i, grp)}${f ? dec + f : ''}`;
}

function toSuperscript(s: string): string {
  const map: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };
  return s.split('').map((c) => map[c] ?? c).join('');
}

/** Parse what a person types into a number. Accepts a decimal comma or point and spaces as grouping. */
export function parseNumber(text: string, decimal: 'comma' | 'point'): Decimal | null {
  let s = text.trim().replace(/[\s  ]/g, '').replace('−', '-');
  if (!s) return null;
  if (s.includes(',') && s.includes('.')) {
    // the last separator is the decimal mark
    const lastC = s.lastIndexOf(','), lastP = s.lastIndexOf('.');
    s = lastC > lastP ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (s.includes(',')) {
    s = decimal === 'comma' ? s.replace(',', '.') : s.replace(/,/g, '');
  }
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null;
  try { return new Decimal(s); } catch { return null; }
}
