import { Decimal } from './decimal';

const PI = '3.14159265358979323846264338327950288419716939937510582097494459';

/**
 * Tiny exact-arithmetic evaluator for unit factors: numbers, + - * /, brackets and "pi".
 * It lets the unit tables write definitions the way the standards do, for example
 * "0.45359237*9.80665/0.3048" for the slug, with no hand-rounded decimals.
 */
export function evalExpr(src: string): Decimal {
  const s = src.replace(/\s+/g, '');
  let i = 0;

  function atom(): Decimal {
    if (s.startsWith('pi', i)) { i += 2; return new Decimal(PI); }
    if (s[i] === '(') {
      i++;
      const v = sum();
      if (s[i] !== ')') throw new Error(`Missing ")" in "${src}"`);
      i++;
      return v;
    }
    if (s[i] === '-') { i++; return atom().neg(); }
    const m = /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i.exec(s.slice(i));
    if (!m) throw new Error(`Bad expression "${src}" at position ${i}`);
    i += m[0].length;
    return new Decimal(m[0]);
  }
  function product(): Decimal {
    let v = atom();
    while (s[i] === '*' || s[i] === '/') {
      const op = s[i++];
      const r = atom();
      v = op === '*' ? v.mul(r) : v.div(r);
    }
    return v;
  }
  function sum(): Decimal {
    let v = product();
    while (s[i] === '+' || s[i] === '-') {
      const op = s[i++];
      const r = product();
      v = op === '+' ? v.add(r) : v.sub(r);
    }
    return v;
  }

  const v = sum();
  if (i !== s.length) throw new Error(`Unexpected "${s[i]}" in "${src}"`);
  return v;
}
