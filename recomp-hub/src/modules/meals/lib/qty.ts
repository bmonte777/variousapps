// Quantities: rounding, fractions, decimal commas, one ingredient line in English or Portuguese
// for any number of servings, and the scaler for the plan's own free-text lines. Pure code: the
// tests run it.

import type { DUnit, FoodName, Ing, Lang, Size } from './types.ts';
import { PREP, ptWord, UNIT } from './words.ts';

export function fmtNum(x: number, lang: Lang, digits = 1): string {
  const r = Math.round(x * 10 ** digits) / 10 ** digits;
  const s = String(r);
  return lang === 'pt' ? s.replace('.', ',') : s;
}

const FR: [number, string][] = [[0, ''], [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾'], [1, '']];
/** 1.5 → "1½", 0.25 → "¼", 2.97 → "3" (steps of ¼ under 2, ½ under 5, whole numbers above). */
export function frac(x: number): string {
  if (x <= 0) return '0';
  if (x >= 5) return String(Math.round(x));
  if (x >= 2) {
    const h = Math.round(x * 2) / 2;
    return h % 1 ? `${Math.floor(h)}½` : String(h);
  }
  const whole = Math.floor(x);
  const rest = x - whole;
  let best = FR[0];
  for (const f of FR) if (Math.abs(f[0] - rest) < Math.abs(best[0] - rest)) best = f;
  const w = whole + (best[0] === 1 ? 1 : 0);
  if (!w && !best[1]) return '¼'; // never "0"
  if (!best[1]) return String(w);
  return `${w || ''}${best[1]}`;
}
/** The value frac() shows (for agreement: "1 onion" / "2 onions"). */
export function fracValue(x: number): number {
  const s = frac(x);
  const m = /^(\d*)([¼⅓½⅔¾]?)$/.exec(s);
  if (!m) return x;
  const v: Record<string, number> = { '': 0, '¼': 0.25, '⅓': 1 / 3, '½': 0.5, '⅔': 2 / 3, '¾': 0.75 };
  return Number(m[1] || 0) + v[m[2]];
}
/** Grams and millilitres, rounded the way a cook reads them. */
export function metric(x: number): number {
  if (x < 3) return Math.round(x * 2) / 2 || 0.5;
  if (x < 30) return Math.round(x);
  if (x < 100) return Math.round(x / 5) * 5;
  if (x < 500) return Math.round(x / 10) * 10;
  return Math.round(x / 25) * 25;
}
export function metricText(x: number, u: 'g' | 'ml', lang: Lang): string {
  const v = metric(x);
  if (v >= 1000) return `${fmtNum(v / 1000, lang, v % 100 ? 2 : 1)} ${u === 'g' ? 'kg' : 'L'}`;
  return `${fmtNum(v, lang)} ${u}`;
}

const SIZE: Record<Size, { en: string; pt: [string, string, string, string] }> = {
  small: { en: 'small', pt: ['pequeno', 'pequena', 'pequenos', 'pequenas'] },
  medium: { en: 'medium', pt: ['médio', 'média', 'médios', 'médias'] },
  large: { en: 'large', pt: ['grande', 'grande', 'grandes', 'grandes'] },
};

function prepText(ing: Ing, lang: Lang, g: 'm' | 'f', plural: boolean): string {
  const ps = (ing.prep || []).filter((p) => PREP[p] && p !== 'zest and juice');
  if (!ps.length) return '';
  const words = ps.map((p) => (lang === 'en' ? PREP[p].en : ptWord(PREP[p].pt, g, plural)));
  const joined = words.length > 1 ? `${words.slice(0, -1).join(', ')} ${lang === 'en' ? 'and' : 'e'} ${words[words.length - 1]}` : words[0];
  return `, ${joined}`;
}

/** One ingredient line, for `factor` × the recipe's servings. */
export function ingText(ing: Ing, food: FoodName, lang: Lang, factor = 1): string {
  if (ing.raw != null) return ing.raw;
  const names = lang === 'en' ? food.en : food.pt;
  const massPl = lang === 'en' ? food.mass === 'pl' : food.ptMass === 'pl';
  const mass = names[massPl ? 1 : 0];
  const q = ing.q == null ? null : ing.q * factor;
  const de = lang === 'pt' ? ' de ' : ' ';

  if (q == null || ing.u === 'taste') {
    const p = prepText(ing, lang, food.g, massPl);
    if (p) return mass + p;
    return lang === 'en' ? `${mass}, to taste` : `${mass} q.b.`;
  }
  let line: string;
  let g = food.g;
  let plural = massPl;
  if (ing.part) {
    const n = frac(q);
    const noun = names[fracValue(q) > 1 ? 1 : 0];
    const part = ing.prep?.includes('zest and juice') ? (lang === 'en' ? 'zest and juice of' : 'raspa e sumo de') : ing.part === 'juice' ? (lang === 'en' ? 'juice of' : 'sumo de') : lang === 'en' ? 'zest of' : 'raspa de';
    return `${part} ${n} ${noun}`;
  }
  switch (ing.u as DUnit) {
    case 'g':
    case 'ml':
      line = `${metricText(q, ing.u as 'g' | 'ml', lang)}${de}${mass}`;
      break;
    case 'piece': {
      const pc = food.piece;
      const many = fracValue(q) > 1;
      const nm = pc ? (lang === 'en' ? pc.en : pc.pt)[many ? 1 : 0] : names[many ? 1 : 0];
      g = pc ? pc.g : food.g;
      plural = many;
      const sz = ing.size && ing.size !== 'medium' ? ing.size : null;
      line = lang === 'en' ? `${frac(q)} ${sz ? sz + ' ' : ''}${nm}` : `${frac(q)} ${nm}${sz ? ' ' + ptWord(SIZE[sz].pt, g, many) : ''}`;
      break;
    }
    default: {
      const u = UNIT[ing.u];
      const n = ing.u === 'pinch' ? Math.max(1, Math.round(q)) : q;
      const many = fracValue(n) > 1;
      const uw = u ? (lang === 'en' ? u.en : u.pt)[many && !['tsp', 'tbsp'].includes(ing.u) ? 1 : 0] : ing.u;
      line = lang === 'en' ? `${frac(n)} ${uw}${['tsp', 'tbsp'].includes(ing.u) ? ' ' : ' of '}${mass}` : `${frac(n)} ${uw} de ${mass}`;
    }
  }
  if (ing.cans) {
    const c = ing.cans * factor;
    const many = fracValue(c) > 1;
    line += lang === 'en' ? ` (${frac(c)} ${many ? 'cans' : 'can'}, drained)` : ` (${frac(c)} ${many ? 'latas escorridas' : 'lata escorrida'})`;
  }
  return line + prepText(ing, lang, g, plural);
}

// ---------------------------------------------------------------- the plan's free-text lines
const UNI: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };
/** Scales every amount in one of the plan's ingredient lines ("1½ cans", "800 g", "1,5 L"). */
export function scaleLine(line: string, factor: number, lang: Lang): string {
  if (factor === 1) return line;
  return line.replace(/(\d+(?:[.,]\d+)?)(\s?[½¼¾⅓⅔])?|([½¼¾⅓⅔])/g, (m: string, n: string | undefined, u1: string | undefined, u2: string | undefined, off: number, all: string) => {
    const before = all.slice(0, off);
    const rest = all.slice(off + m.length);
    if (/×\s*$/.test(before) || /^\s*(?:×|x\s?\d|%|°|cm\b|mm\b|-\d)/.test(rest) || /[\w-]$/.test(before)) return m; // sizes, percentages, codes
    const u = (u1 || u2 || '').trim();
    const v = (n ? Number(n.replace(',', '.')) : 0) + (u ? UNI[u] : 0);
    const sc = v * factor;
    const unit = /^\s*(g|ml|kg|L)\b/.exec(rest);
    if (unit) return unit[1] === 'kg' || unit[1] === 'L' ? fmtNum(sc, lang, 1) : fmtNum(metric(sc), lang);
    return frac(sc);
  });
}
