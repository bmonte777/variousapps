import { Decimal } from './decimal';
import { findUnit } from './registry';
import { convert } from './convert';
import { formatDecimal } from './format';
import type { Unit } from './types';

/** Presets of units, largest first, for splitting one quantity such as 5 ft 11 in. */
export const MIXED: Record<string, string[][]> = {
  length: [['mi', 'yd', 'ft', 'in'], ['yd', 'ft', 'in'], ['ft', 'in'], ['km', 'm', 'cm'], ['m', 'cm', 'mm'], ['nmi', 'm']],
  mass: [['st', 'lb'], ['lb', 'oz'], ['t', 'kg', 'g'], ['kg', 'g']],
  time: [['d', 'h', 'min', 's'], ['h', 'min', 's'], ['min', 's'], ['wk', 'd', 'h'], ['a', 'd']],
  angle: [['°', '′', '″'], ['°', '′']],
  volume: [['gallon', 'quart', 'pint', 'cup'], ['l', 'ml'], ['quart', 'pint', 'fl oz']],
  area: [['km²', 'ha', 'm²'], ['ac', 'ft²']],
  data: [['GiB', 'MiB', 'KiB'], ['GB', 'MB', 'kB']],
};

export interface MixedPart { unit: Unit; whole: string }
export interface MixedResult { text: string; parts: MixedPart[]; negative: boolean }

export function resolveMixed(cat: string, symbols: string[]): Unit[] | null {
  const out: Unit[] = [];
  for (const s of symbols) {
    const m = findUnit(s, cat);
    if (!m || m.unit.category !== cat) return null;
    out.push(m.unit);
  }
  return out;
}

/** Split `value` (in `from`) over the listed units, largest first. Last unit takes the fraction. */
export function splitMixed(value: Decimal, from: Unit, units: Unit[], opts: { sig: number; decimal: 'comma' | 'point' }): MixedResult {
  const neg = value.isNegative();
  let rest = convert(value.abs(), from, units[units.length - 1]); // in the smallest unit
  const parts: MixedPart[] = [];
  // express everything in the smallest unit, then peel from the top
  const sizes = units.map((u) => convert(new Decimal(1), u, units[units.length - 1]));
  for (let i = 0; i < units.length - 1; i++) {
    const n = rest.div(sizes[i]).floor();
    parts.push({ unit: units[i], whole: n.toFixed(0) });
    rest = rest.sub(n.mul(sizes[i]));
  }
  const last = formatDecimal(rest, { sig: Math.min(opts.sig, 8), decimal: opts.decimal });
  parts.push({ unit: units[units.length - 1], whole: last });
  const text = (neg ? '−' : '') + parts.map((p) => `${p.whole} ${p.unit.symbol}`).join(' ');
  return { text, parts, negative: neg };
}
