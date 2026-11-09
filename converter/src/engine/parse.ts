import { Decimal } from './decimal';
import { convert, ConversionError } from './convert';
import { parseNumber } from './format';
import { findUnit } from './registry';
import type { Unit } from './types';

export interface Parsed {
  /** Total value, expressed in the first unit written. */
  value: Decimal;
  from: Unit;
  /** Present when the sentence says "to ...". */
  to?: Unit;
  /** More than one number+unit pair was given, e.g. 5 ft 3 in. */
  mixed: boolean;
}

export type ParseResult =
  | { ok: true; parsed: Parsed }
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
  if (!first) return { ok: false, error: `Unknown unit "${pairs[0].unitText}".` };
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
    if (!m) return { ok: false, error: `Unknown unit "${parts[1].trim()}".` };
    if (m.unit.dim.some((x, i) => x !== first.unit.dim[i])) {
      return { ok: false, error: `${first.unit.name} cannot be converted to ${m.unit.name}.` };
    }
    to = m.unit;
  }
  return { ok: true, parsed: { value: total, from: first.unit, to, mixed: pairs.length > 1 } };
}
