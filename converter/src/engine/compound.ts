import { Decimal } from './decimal';
import { findUnit } from './registry';
import { mulDim, type Dim } from './types';

export interface Compound { f: Decimal; dim: Dim; text: string }

const SUP: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };
const ZERO: Dim = [0, 0, 0, 0, 0, 0, 0, 0, 0];

/**
 * Evaluates a unit expression such as "kg*m/s^2", "km/h" or "W*h/kg". Operators: * · / ^ and brackets.
 * Units with an offset (temperatures) or a reciprocal scale (mpg) are not allowed inside expressions.
 * Returns null when the text is not a unit expression at all.
 */
export function parseCompound(src: string, hintDim?: readonly number[]): Compound | { error: string } | null {
  const s = src
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, (m) => '^' + [...m].map((c) => SUP[c]).join(''))
    .replace(/·|×/g, '*')
    .replace(/\s+per\s+/gi, '/')
    .trim();
  if (!s) return null;
  let i = 0;
  let err = '';

  function unitToken(): Compound | null {
    let j = i;
    while (j < s.length && !'*/^()'.includes(s[j])) j++;
    const text = s.slice(i, j).trim();
    if (!text) return null;
    // a bare number is a plain factor
    if (/^\d+(\.\d+)?$/.test(text)) { i = j; return { f: new Decimal(text), dim: ZERO, text }; }
    const m = findUnit(text, undefined, hintDim);
    if (!m) { err = `Unknown unit "${text}".`; return null; }
    if (!m.unit.o.isZero() || m.unit.inverse) { err = `${m.unit.name} cannot be used inside a unit expression.`; return null; }
    i = j;
    return { f: m.unit.f, dim: m.unit.dim, text };
  }
  function pow(base: Compound): Compound {
    if (s[i] !== '^') return base;
    i++;
    const m = /^-?\d+/.exec(s.slice(i));
    if (!m) { err = 'Expected a whole-number exponent after ^.'; return base; }
    i += m[0].length;
    const n = parseInt(m[0], 10);
    return { f: base.f.pow(n), dim: mulDim(ZERO, base.dim, n), text: base.text };
  }
  function atom(): Compound | null {
    if (s[i] === '(') {
      i++;
      const v = expr();
      if (!v) return null;
      if (s[i] !== ')') { err = 'Missing ")".'; return null; }
      i++;
      return pow(v);
    }
    const t = unitToken();
    return t ? pow(t) : null;
  }
  function expr(): Compound | null {
    let v = atom();
    if (!v) return null;
    while (i < s.length && (s[i] === '*' || s[i] === '/')) {
      const op = s[i++];
      const r = atom();
      if (!r) return null;
      v = op === '*' ? { f: v.f.mul(r.f), dim: mulDim(v.dim, r.dim, 1), text: '' } : { f: v.f.div(r.f), dim: mulDim(v.dim, r.dim, -1), text: '' };
    }
    return v;
  }

  const v = expr();
  if (!v || i !== s.length) return err ? { error: err } : null;
  return { ...v, text: src.trim() };
}

