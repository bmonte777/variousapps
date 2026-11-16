// The ingredient table and the line maths, shared by the library build and the device.
//
// At build time (scripts/recipes/build.ts) the table is made from foods.ts and the committed
// USDA / Open Food Facts snapshot; the same build writes it, compact, to
// src/modules/meals/data/foods.json, which the app loads for Discover (Spoonacular) and your own
// recipes. Both sides run the functions below on their table, so a line, its grams and a recipe's
// nutrition come out exactly the same on the device as in the library (the tests check every
// library recipe). Pure code: no outside calls.

import { grams, parseMeasure, type FoodWeights, type Measure } from './measure.ts';
import type { Verdict } from './rules.ts';
import type { DUnit, FoodName, Ing, Macros, Protein, Rule } from './types.ts';

/** Per 100 g; carbohydrate *including* fibre (USDA's "by difference"). */
export interface Nutr {
  kcal: number;
  p: number;
  f: number;
  c: number;
  fib: number;
  sat: number;
}
/** One food of the table as the app ships it. */
export interface TFood extends FoodName {
  key: string;
  n: Nutr;
  w: FoodWeights;
  yield?: number;
  drainedCan?: number;
  liquid?: boolean;
  alc?: number;
  kind?: string[];
  protein?: Protein;
  aliases: string[];
}
export interface FoodsFile {
  version: number;
  sources: { usda: string; off: string };
  foods: TFood[];
}
export interface Table {
  list: TFood[];
  food: Record<string, TFood>;
}
export const tableOf = (list: TFood[]): Table => ({ list, food: Object.fromEntries(list.map((x) => [x.key, x])) });

/** A fix to one line (the curated texts' IngFix, or a food picked by hand on the device). */
export interface LineFix {
  food?: string;
  q?: number | null;
  u?: string;
  size?: string | null;
  prep?: string[];
  part?: 'juice' | 'zest' | null;
  cans?: number;
  opt?: boolean;
}

export function nameOf(fd: Pick<TFood, 'en' | 'pt' | 'g' | 'mass' | 'ptMass' | 'piece'>): FoodName {
  const o: FoodName = { en: fd.en, pt: fd.pt, g: fd.g };
  if (fd.mass) o.mass = fd.mass;
  if (fd.ptMass) o.ptMass = fd.ptMass;
  if (fd.piece) o.piece = fd.piece;
  return o;
}

// ---------------------------------------------------------------- name → food
/** An ingredient name (+ its measure, for the ambiguous ones) → food key, by the table's names. */
export function foodForIn(list: Iterable<{ key: string; aliases: string[] }>, name: string, measure = ''): string | null {
  const n = name.toLowerCase().trim();
  const m = measure.toLowerCase();
  const spoon = /\b(tsp|teaspoons?|tbsp|tbs|tblsp|tablespoons?|pinch|sprinkling|sprinking)\b/.test(m) && !/chopped|handful|bunch|leaves/.test(m);
  // the same word for a fresh herb and a ground spice: a teaspoon of it is the spice
  if (n === 'coriander' && (spoon || /ground/.test(m))) return 'coriander-ground';
  if (n === 'ginger' && /\btsp|teaspoon|ground/.test(m) && !/shredded|grated|minced|chopped/.test(m)) return 'ginger-ground';
  if (n === 'thyme' && /sprig|handful|bunch|fresh/.test(m)) return 'thyme';
  if (n === 'red pepper' && spoon) return 'cayenne';
  if (n === 'mint' && /\btsp\b|teaspoon/.test(m) && !/chopped/.test(m)) return 'dried-mint';
  if (n === 'cumin' && /seed/.test(m)) return 'cumin-seeds';
  for (const fd of list) if (fd.aliases.includes(n)) return fd.key;
  return null;
}

// ---------------------------------------------------------------- one ingredient line
const SPOON: Record<string, DUnit> = { tsp: 'tsp', tbsp: 'tbsp' };
export interface Line extends Ing {
  /** the source's ingredient name ('' for added lines) */
  name: string;
  measure: string;
}

/**
 * A source's ingredient name + measure (+ fix) → a structured line with its grams.
 * `resolved` is a food already found for the name (the device's matcher); unlike a fix's food it
 * still lets the rules swap it. `typed`: a line written by a person (yours, a page's, Spoonacular's):
 * "400 g of chickpeas" then means 400 g, not TheMealDB's "400 g can" (one drained can).
 */
export function makeLineIn(t: Table, name: string, measure: string, verdict: Verdict | null, fix: LineFix | undefined, resolved?: string | null, typed = false): Line | { error: string } {
  const swap = verdict?.swaps.find((s) => s.from === name);
  const origKey = fix?.food ?? resolved ?? foodForIn(t.list, name, measure) ?? swap?.to ?? null;
  if (!origKey) return { error: `no food in the table for "${name}"` };
  const orig = t.food[origKey];
  if (!orig) return { error: `unknown food key "${origKey}"` };
  const m: Measure = parseMeasure(measure, name);
  const key = swap && !fix?.food ? swap.to : origKey;
  const fd = t.food[key];
  if (!fd) return { error: `swap target "${key}" missing from the table` };
  const ow = weightsIn(orig);
  const w = weightsIn(fd);
  const line: Line = { name, measure, f: key, q: null, u: 'taste', g: 0 };
  // prep words that are part of the food's own name ("chopped tomatoes") are not prep
  if (m.prep.length) line.prep = m.prep.filter((p) => p !== 'skinless' && p !== 'boneless' && !(orig.en[0].includes(p) || (origKey === 'tomato-canned' && p === 'diced')));
  if (m.part) line.part = m.part;
  if (m.size) line.size = m.size;
  if (swap) line.swap = { from: origKey, rule: swap.rule };
  if (swap?.prep && swap.rule !== 'potato') line.prep = [...(line.prep || []).filter((p) => p !== 'chopped'), swap.prep];

  // amount and unit, as the line will read
  let q = m.qty;
  let u: DUnit = 'taste';
  let gOrig = grams(m, ow); // grams of what the source lists
  if (m.unit === 'can' && orig.drainedCan) gOrig = (m.qty ?? 1) * orig.drainedCan;
  if (q == null || m.unit === 'taste') {
    q = null;
    u = 'taste';
    gOrig = 0;
  } else if (m.unit === 'g' || m.unit === 'kg' || m.unit === 'oz' || m.unit === 'lb' || m.unit === 'can' || m.unit === 'pack' || m.unit === 'knob' || m.unit === 'cm' || (m.unit === 'cup' && !fd.liquid)) {
    u = 'g';
    q = gOrig;
  } else if (m.unit === 'ml' || m.unit === 'l' || m.unit === 'floz' || m.unit === 'pint' || m.unit === 'cup') {
    u = fd.liquid ? 'ml' : 'g';
    q = fd.liquid ? (gOrig ?? 0) / (ow.density ?? 1) : gOrig;
  } else if (m.unit && SPOON[m.unit]) {
    u = SPOON[m.unit];
  } else if (m.unit === 'dsp') {
    u = 'tsp';
    q = q * 2;
  } else if (m.unit === 'dash') {
    u = 'tsp';
    q = Math.max(0.5, q * 0.25);
  } else if (m.unit === 'pinch' || m.unit === 'handful' || m.unit === 'bunch' || m.unit === 'slice') {
    u = m.unit;
  } else if (m.unit === 'sprig' || m.unit === 'leaf') {
    u = fd.piece || /leaf|leaves/.test(fd.en[0]) ? 'piece' : m.unit;
  } else if (m.unit === 'stalk' || m.unit === 'stick') {
    u = fd.piece ? 'piece' : 'g';
    if (u === 'g') q = gOrig;
  } else {
    u = 'piece';
  }
  // canned pulses: a 400 g can is one drained can
  if (orig.drainedCan && (m.unit === 'can' || (!typed && m.unit === 'g' && m.qty && Math.abs(m.qty / 400 - Math.round(m.qty / 400)) < 0.08 && m.qty >= 380))) {
    const cans = m.unit === 'can' ? m.qty ?? 1 : Math.round(m.qty! / 400);
    line.cans = cans;
    gOrig = cans * orig.drainedCan;
    q = gOrig;
    u = 'g';
  }
  // the swap changes the food and the amount (by weight); the line reads in the new food's units
  let g = gOrig;
  if (swap && gOrig != null && swap.rule !== 'potato') {
    g = gOrig * swap.ratio;
    if (u === 'piece' || u === 'g' || u === 'ml' || u === 'tsp' || u === 'tbsp') {
      if (fd.liquid && (u === 'g' || u === 'ml')) {
        u = 'ml';
        q = g / (w.density ?? 1);
      } else if (u === 'tsp' || u === 'tbsp') {
        // spoons stay spoons (the same volume of the new food)
        q = (q ?? 0) * swap.ratio;
        const per = u === 'tsp' ? w.tspG ?? (w.tbspG ? w.tbspG / 3 : 5 * (w.density ?? 1)) : w.tbspG ?? 15 * (w.density ?? 1);
        g = q * per;
      } else {
        u = 'g';
        q = g;
      }
    }
  }
  // the fix wins
  if (fix) {
    if (fix.q !== undefined) q = fix.q;
    if (fix.u !== undefined) u = fix.u as DUnit;
    if (fix.size !== undefined) fix.size ? (line.size = fix.size as Line['size']) : delete line.size;
    if (fix.prep !== undefined) fix.prep.length ? (line.prep = fix.prep) : delete line.prep;
    if (fix.part !== undefined) fix.part ? (line.part = fix.part) : delete line.part;
    if (fix.opt) line.opt = true;
    if (fix.cans !== undefined) fix.cans ? (line.cans = fix.cans) : delete line.cans;
    if (fix.q !== undefined || fix.u !== undefined || fix.size !== undefined || fix.part !== undefined) {
      g = q == null || u === 'taste' ? 0 : gramsFor(q, u, line.size, line.part, w);
      if (g == null) return { error: `${name}: no weight for ${q} ${u} of ${fd.key}` };
      if (line.cans && fix.q !== undefined && fix.cans === undefined && fd.drainedCan) line.cans = Math.round((q ?? 0) / fd.drainedCan * 4) / 4 || undefined;
    }
  }
  if (q != null && u !== 'taste' && g == null) {
    // the measure gave no weight (e.g. "1" of a food without a piece weight)
    return { error: `${name}: no weight for "${measure}" of ${fd.key}` };
  }
  // small amounts of a liquid read better in spoons ("1½ tbsp olive oil", not "22 ml")
  if (u === 'ml' && q != null && q < 50 && !fix?.u) {
    if (q >= 15) {
      q = Math.round((q / 15) * 2) / 2;
      u = 'tbsp';
    } else {
      q = Math.max(0.25, Math.round((q / 5) * 4) / 4);
      u = 'tsp';
    }
  }
  if (line.prep?.some((p) => p === 'to serve' || p === 'to garnish') && q == null) line.opt = true;
  line.q = q == null ? null : Math.round(q * 1000) / 1000;
  line.u = u;
  line.g = Math.round((g ?? 0) * (fd.yield ?? 1) * 10) / 10;
  if (!line.prep?.length) delete line.prep;
  return line;
}
export const weightsIn = (fd: TFood): FoodWeights => fd.w;
export function gramsFor(q: number, u: string, size: string | undefined, part: string | undefined, w: FoodWeights): number | null {
  if (u === 'piece') return grams({ qty: q, unit: 'piece', size: size as Measure['size'], part: part as Measure['part'] }, w);
  if (u === 'g') return q;
  if (u === 'ml') return q * (w.density ?? 1);
  return grams({ qty: q, unit: u as Measure['unit'], part: part as Measure['part'] }, w);
}

// ---------------------------------------------------------------- nutrition of a recipe
/** Energy from the macros: 4 kcal per g of protein and carbs, 9 of fat, 2 of fibre, 7 of alcohol. */
export const kcalOf = (m: Macros) => 4 * m.p + 4 * m.c + 9 * m.f + 2 * m.fib + 7 * (m.alc ?? 0);
/** Per serving; carbs as on a Portuguese label (without the fibre). `extra` is whole-recipe nutrition from outside the table. */
export function macrosIn(t: Table, lines: Ing[], serves: number, extra?: Omit<Nutr, never>): Macros & { kcalCalc: number } {
  const tot = { kcal: 0, p: 0, f: 0, c: 0, fib: 0, sat: 0, alc: 0 };
  for (const l of lines) {
    if (!l.g) continue;
    const fd = t.food[l.f];
    if (!fd) continue;
    const n = fd.n;
    for (const k of ['kcal', 'p', 'f', 'c', 'fib', 'sat'] as const) tot[k] += ((n[k] as number) ?? 0) * l.g / 100;
    tot.alc += (fd.alc ?? 0) * l.g / 100;
  }
  if (extra) for (const k of ['kcal', 'p', 'f', 'c', 'fib', 'sat'] as const) tot[k] += extra[k];
  const s = (x: number) => x / serves;
  const avail = Math.max(0, tot.c - tot.fib);
  const out: Macros = { kcal: Math.round(s(tot.kcal)), p: Math.round(s(tot.p)), c: Math.round(s(avail)), f: Math.round(s(tot.f)), fib: Math.round(s(tot.fib)), sat: Math.round(s(tot.sat) * 10) / 10 };
  if (tot.alc) out.alc = Math.round(s(tot.alc));
  return { ...out, kcalCalc: kcalOf(out) };
}
/** The plan proteins a recipe really brings: at least 4 g a serving, the biggest first. */
export function proteinsIn(t: Table, lines: Ing[], serves: number): Protein[] {
  const prot = new Map<Protein, number>();
  for (const l of lines) {
    const fd = t.food[l.f];
    const p = fd?.protein;
    if (p && l.g) prot.set(p, (prot.get(p) || 0) + (fd.n.p * l.g) / 100 / serves);
  }
  return [...prot.entries()].filter(([, g]) => g >= 4).sort((a, b) => b[1] - a[1]).map(([p]) => p);
}
/** The swap badges a recipe shows: what the rules changed (and the potato method). */
export function swapsIn(t: Table, v: Verdict, lines: Line[]): { from: string; to: string; rule: Rule }[] {
  return v.swaps
    .filter((s) => s.rule === 'potato' || lines.some((l) => l.swap?.from === t.food[l.f]?.key || l.name === s.from))
    .map((s) => ({ from: s.rule === 'potato' ? 'fried-potato' : foodForIn(t.list, s.from) || s.from, to: s.to, rule: s.rule }));
}
/** Kinds of food the rules never let into a recipe (light cheese, potatoes, turkey ham and a little sugar are fine). */
export const breaksRules = (fd: TFood | undefined) => (fd?.kind || []).some((x) => x !== 'light-cheese' && x !== 'potato' && x !== 'processed-meat' && x !== 'sugar');
