import { Decimal } from './decimal';
import { convert, ConversionError } from './convert';
import { parseNumber } from './format';
import { findUnit } from './registry';
import type { Unit } from './types';
import { parseCompound, type Compound } from './compound';
import { sameDim } from './types';

export interface Parsed {
  /** Total value, expressed in the first unit written. */
  value: Decimal;
  from: Unit;
  /** Present when the sentence says "to ...". */
  to?: Unit;
  /** More than one number+unit pair was given, e.g. 5 ft 3 in. */
  mixed: boolean;
}

/** A sentence made of unit expressions, such as "9.81 kg*m/s^2 to N". */
export interface ParsedCompound {
  value: Decimal;
  from: Compound;
  to?: Compound;
  /** value converted into `to`, present when both sides are known and compatible. */
  result?: Decimal;
}

export type ParseResult =
  | { ok: true; parsed: Parsed; compound?: undefined }
  | { ok: true; compound: ParsedCompound; parsed?: undefined }
  | { ok: false; error: string };

const SPLIT = /\s+(?:to|into|as|->|=>|=|→)\s+/i;
const NUM = /^\s*([-+−]?(?:\d[\d\s., ]*\d|\d|\.\d+)(?:e[-+]?\d+)?)\s*/i;

/**
 * Understands "26.2 mi to km", "60 mph in km/h" and mixed input such as "5 ft 3 in to cm".
 * A bare "26.2 mi" returns just the source side.
 */
export function parseQuery(text: string, decimal: 'comma' | 'point' = 'comma', hintCategory?: string): ParseResult {
  const src = text.trim();
  if (!src) return { ok: false, error: '' };
  let parts = src.split(SPLIT);
  if (parts.length === 1) {
    // "in" is both a word and a unit, so only use it as the separator when the right side is a unit.
    const hits = [...src.matchAll(/\s+in\s+/gi)];
    for (let k = hits.length - 1; k >= 0; k--) {
      const h = hits[k];
      const right = src.slice((h.index ?? 0) + h[0].length);
      if (findUnit(right)) { parts = [src.slice(0, h.index), right]; break; }
    }
  }
  if (parts.length > 2) return { ok: false, error: 'Use one "to": for example 5 ft 3 in to cm.' };
  const left = parts[0];

  // read number + unit pairs
  const pairs: { n: Decimal; unitText: string }[] = [];
  let rest = left;
  while (rest.trim()) {
    const m = NUM.exec(rest);
    if (!m) return { ok: false, error: `Expected a number at "${rest.trim().slice(0, 12)}".` };
    const n = parseNumber(m[1], decimal);
    if (!n) return { ok: false, error: `"${m[1].trim()}" is not a number.` };
    rest = rest.slice(m[0].length);
    // the unit runs until the next number
    const next = /\s+[-+−]?(?:\d|\.\d)/.exec(rest);
    const unitText = (next ? rest.slice(0, next.index) : rest).trim();
    rest = next ? rest.slice(next.index) : '';
    if (!unitText) return { ok: false, error: 'Add a unit after the number.' };
    pairs.push({ n, unitText });
  }
  if (!pairs.length) return { ok: false, error: '' };

  const first = findUnit(pairs[0].unitText, hintCategory);
  if (!first) {
    // not a single unit: try a unit expression such as kg*m/s^2
    const fromC = pairs.length === 1 ? parseCompound(pairs[0].unitText) : null;
    if (!fromC) return { ok: false, error: `Unknown unit "${pairs[0].unitText}".` };
    if ('error' in fromC) return { ok: false, error: fromC.error };
    let toC: Compound | undefined;
    if (parts[1]) {
      const t = parseCompound(parts[1], fromC.dim);
      if (!t) return { ok: false, error: `Unknown unit "${parts[1].trim()}".` };
      if ('error' in t) return { ok: false, error: t.error };
      if (!sameDim(fromC.dim, t.dim)) return { ok: false, error: `"${pairs[0].unitText}" and "${parts[1].trim()}" measure different things.` };
      toC = t;
    }
    const v = pairs[0].n;
    return { ok: true, compound: { value: v, from: fromC, to: toC, result: toC ? v.mul(fromC.f).div(toC.f) : undefined } };
  }
  let total = pairs[0].n;
  for (let i = 1; i < pairs.length; i++) {
    const m = findUnit(pairs[i].unitText, first.unit.category, first.unit.dim);
    if (!m) return { ok: false, error: `Unknown unit "${pairs[i].unitText}".` };
    try {
      total = total.add(convert(pairs[i].n, m.unit, first.unit));
    } catch (e) {
      return { ok: false, error: e instanceof ConversionError ? e.message : String(e) };
    }
  }

  let to: Unit | undefined;
  if (parts[1]) {
    const m = findUnit(parts[1], first.unit.category, first.unit.dim);
    if (!m) {
      const t = first.unit.o.isZero() && !first.unit.inverse ? parseCompound(parts[1], first.unit.dim) : null;
      if (t && !('error' in t)) {
        if (!sameDim(first.unit.dim, t.dim)) return { ok: false, error: `${first.unit.name} cannot be converted to "${parts[1].trim()}".` };
        const fromC: Compound = { f: first.unit.f, dim: first.unit.dim, text: pairs[0].unitText };
        return { ok: true, compound: { value: total, from: fromC, to: t, result: total.mul(fromC.f).div(t.f) } };
      }
      return { ok: false, error: t && 'error' in t ? t.error : `Unknown unit "${parts[1].trim()}".` };
    }
    if (m.unit.dim.some((x, i) => x !== first.unit.dim[i])) {
      return { ok: false, error: `${first.unit.name} cannot be converted to ${m.unit.name}.` };
    }
    to = m.unit;
  }
  return { ok: true, parsed: { value: total, from: first.unit, to, mixed: pairs.length > 1 } };
}
