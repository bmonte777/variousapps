// Step 2 of the recipe library pipeline (offline — reads the snapshot in scripts/recipes/cache):
//   TheMealDB meals → the food rules (rules.ts: swaps, or left out with the reason)
//   → each ingredient matched to the ingredient table (foods.ts) and its measure parsed (measure.ts)
//   → nutrition per serving from USDA SR Legacy / Open Food Facts
//   → English + Portuguese from the curated texts (curation/*.ts)
//   + the 19 Plan v7 recipes (src/modules/recomp/lib/plandata.ts + src/i18n/pt-recomp.ts), as they are
//   → src/modules/meals/data/recipes.json and scripts/recipes/report.md.
// Usage: node --experimental-strip-types scripts/recipes/build.ts [--dump id,id…]

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FOOD, FOODS, foodFor, type Food, type Nutr } from './foods.ts';
import { grams, parseMeasure, usdaWeights, type FoodWeights, type Measure } from './measure.ts';
import { guessMinutes, judge, proteinOf, type Verdict } from './rules.ts';
import { CURATED } from './curation/index.ts';
import type { Curated, IngFix } from './curation/types.ts';
import { MENU, RECIPES } from '../../src/modules/recomp/lib/plandata.ts';
import { PT_RECIPES } from '../../src/i18n/pt-recomp.ts';
import type { DUnit, FoodName, Ing, LibRecipe, Library, Macros, MealSlot, Protein } from '../../src/modules/meals/lib/types.ts';
import { ingText } from '../../src/modules/meals/lib/qty.ts';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const cache = (n: string) => JSON.parse(readFileSync(join(here, 'cache', n), 'utf8'));

export interface MealDbMeal {
  id: string;
  name: string;
  category: string;
  area: string;
  instructions: string;
  thumb: string;
  tags: string[];
  ingredients: { name: string; measure: string }[];
}

// ---------------------------------------------------------------- nutrition per 100 g
type UsdaRow = [string, string, number, number | null, number | null, number | null, number | null, number | null, number | null, [number, string, number][], string];
export interface Sources {
  usda: Record<string, UsdaRow>;
  off: Record<string, { n: number; kcal: number | null; p: number | null; f: number | null; c: number | null; fib: number | null; sat: number | null }>;
}
/** Per 100 g, carbohydrate *including* fibre (USDA's "by difference"); OFF and label values add their fibre back. */
export function per100(fd: Food, src: Sources): Nutr & { from: string } {
  const s = fd.src;
  if ('usda' in s) {
    const r = src.usda[String(s.usda)];
    if (!r) throw new Error(`${fd.key}: USDA food ${s.usda} not in the snapshot`);
    return { kcal: r[2], p: r[3] ?? 0, f: r[4] ?? 0, c: r[5] ?? 0, fib: r[6] ?? 0, sat: r[7] ?? 0, from: `USDA ${s.usda} ${r[1]}` };
  }
  if ('off' in s) {
    const o = src.off[s.off];
    const ok = o && o.n > 0 && o.kcal != null && o.p != null && o.f != null && o.c != null;
    const v = ok ? { kcal: o.kcal!, p: o.p!, f: o.f!, c: o.c!, fib: o.fib ?? 0, sat: o.sat ?? 0 } : s.fallback;
    return { ...v, sat: v.sat ?? 0, c: v.c + (v.fib ?? 0), from: ok ? `Open Food Facts "${s.off}" (median of ${o.n} products)` : `label values (Open Food Facts search "${s.off}" found nothing)` };
  }
  return { ...s.fixed, sat: s.fixed.sat ?? 0, c: s.fixed.c + s.fixed.fib, from: s.note };
}
export function weightsOf(fd: Food, src: Sources): FoodWeights {
  const r = 'usda' in fd.src ? src.usda[String(fd.src.usda)] : null;
  const w = { ...(r ? usdaWeights(r[9]) : {}), ...(fd.w || {}) };
  if (fd.liquid && w.density == null) w.density = 1;
  return w;
}

// ---------------------------------------------------------------- one ingredient line
const fd0 = (k: string) => FOOD[k];
const SPOON: Record<string, DUnit> = { tsp: 'tsp', tbsp: 'tbsp' };
export interface Line extends Ing {
  name: string; // TheMealDB's name ('' for added lines)
  measure: string;
}
/** TheMealDB name + measure (+ fix) → a structured line with its grams. */
export function makeLine(name: string, measure: string, verdict: Verdict | null, fix: IngFix | undefined, src: Sources): Line | { error: string } {
  const swap = verdict?.swaps.find((s) => s.from === name);
  const origKey = fix?.food ?? foodFor(name, measure) ?? swap?.to ?? null;
  if (!origKey) return { error: `no food in the table for "${name}"` };
  const orig = FOOD[origKey];
  if (!orig) return { error: `unknown food key "${origKey}"` };
  const m: Measure = parseMeasure(measure, name);
  const key = swap && !fix?.food ? swap.to : origKey;
  const fd = FOOD[key];
  if (!fd) return { error: `swap target "${key}" missing from the table` };
  const ow = weightsOf(orig, src);
  const w = weightsOf(fd, src);
  const line: Line = { name, measure, f: key, q: null, u: 'taste', g: 0 };
  // prep words that are part of the food's own name ("chopped tomatoes") are not prep
  if (m.prep.length) line.prep = m.prep.filter((p) => p !== 'skinless' && p !== 'boneless' && !(fd0(origKey).en[0].includes(p) || (origKey === 'tomato-canned' && p === 'diced')));
  if (m.part) line.part = m.part;
  if (m.size) line.size = m.size;
  if (swap) line.swap = { from: origKey, rule: swap.rule };
  if (swap?.prep && swap.rule !== 'potato') line.prep = [...(line.prep || []).filter((p) => p !== 'chopped'), swap.prep];

  // amount and unit, as the line will read
  let q = m.qty;
  let u: DUnit = 'taste';
  let gOrig = grams(m, ow); // grams of what TheMealDB lists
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
  if (orig.drainedCan && (m.unit === 'can' || (m.unit === 'g' && m.qty && Math.abs(m.qty / 400 - Math.round(m.qty / 400)) < 0.08 && m.qty >= 380))) {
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
    if (fix.size !== undefined) fix.size ? (line.size = fix.size) : delete line.size;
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
    // TheMealDB's measure gave no weight (e.g. "1" of a food without a piece weight)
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
export function gramsFor(q: number, u: string, size: string | undefined, part: string | undefined, w: FoodWeights): number | null {
  if (u === 'piece') return grams({ qty: q, unit: 'piece', size: size as Measure['size'], part: part as Measure['part'] }, w);
  if (u === 'g') return q;
  if (u === 'ml') return q * (w.density ?? 1);
  return grams({ qty: q, unit: u as Measure['unit'], part: part as Measure['part'] }, w);
}

// ---------------------------------------------------------------- nutrition of a recipe
/** Energy from the macros: 4 kcal per g of protein and carbs, 9 of fat, 2 of fibre, 7 of alcohol. */
export const kcalOf = (m: Macros) => 4 * m.p + 4 * m.c + 9 * m.f + 2 * m.fib + 7 * (m.alc ?? 0);
export function macros(lines: Ing[], serves: number, src: Sources): Macros & { kcalCalc: number } {
  const t = { kcal: 0, p: 0, f: 0, c: 0, fib: 0, sat: 0, alc: 0 };
  for (const l of lines) {
    if (!l.g) continue;
    const n = per100(FOOD[l.f], src);
    for (const k of ['kcal', 'p', 'f', 'c', 'fib', 'sat'] as const) t[k] += ((n[k] as number) ?? 0) * l.g / 100;
    t.alc += (FOOD[l.f].alc ?? 0) * l.g / 100;
  }
  const s = (x: number) => x / serves;
  const avail = Math.max(0, t.c - t.fib); // carbs as on a Portuguese label: without the fibre
  const out: Macros = { kcal: Math.round(s(t.kcal)), p: Math.round(s(t.p)), c: Math.round(s(avail)), f: Math.round(s(t.f)), fib: Math.round(s(t.fib)), sat: Math.round(s(t.sat) * 10) / 10 };
  if (t.alc) out.alc = Math.round(s(t.alc));
  return { ...out, kcalCalc: kcalOf(out) };
}

// ---------------------------------------------------------------- the build
export function loadSources(): Sources {
  return { usda: cache('usda-sr.json').foods, off: cache('off.json').results };
}
export function loadMeals(): MealDbMeal[] {
  return cache('mealdb.json').meals;
}

export interface Built {
  lib: Library;
  report: string;
  errors: string[];
}

function foodName(fd: Food): FoodName {
  const o: FoodName = { en: fd.en, pt: fd.pt, g: fd.g };
  if (fd.mass) o.mass = fd.mass;
  if (fd.ptMass) o.ptMass = fd.ptMass;
  if (fd.piece) o.piece = fd.piece;
  return o;
}
const minutesOf = (s: string) => Number((/(\d+)\s*min/.exec(s) || [])[1] || 0);

export function v7Recipes(): LibRecipe[] {
  // which menu slots each plan recipe is eaten at
  const slots = new Map<string, Set<MealSlot>>();
  const slotKey: Record<string, MealSlot> = { Breakfast: 'breakfast', Lunch: 'lunch', Snack: 'snack', Dinner: 'dinner', 'Late box': 'snack' };
  for (const d of MENU) for (const m of d.meals) for (const x of `${m.name} ${m.desc}`.matchAll(/\[(r\d+|s\d+)\|/g)) {
    const set = slots.get(x[1]) || new Set();
    set.add(slotKey[m.slot]);
    slots.set(x[1], set);
  }
  return RECIPES.map((r) => {
    const p = PT_RECIPES[r.id];
    const prot = new Set<Protein>();
    for (const line of r.ingredients) for (const w of line.split(/[,(—]/)) {
      const pr = proteinOf(w.replace(/\d+\s*(g|ml)\b/g, ''));
      if (pr) prot.add(pr);
    }
    const tags: string[] = [];
    if (/batch/i.test(r.time + r.desc)) tags.push('batch');
    if (/box|take-to-work/i.test(r.desc)) tags.push('portable');
    if (/night-shift/i.test(r.desc)) tags.push('night-shift');
    if (/soup/i.test(r.name)) tags.push('soup');
    if (/salad/i.test(r.name)) tags.push('salad');
    if (/curry/i.test(r.name)) tags.push('curry');
    if (/no cooking/i.test(r.desc) || /overnight/i.test(r.name)) tags.push('no-cook');
    if (/mackerel|sardine|salmon/i.test(r.name)) tags.push('omega-3');
    if (minutesOf(r.time) <= 25) tags.push('quick');
    if (r.macros.fib >= 10) tags.push('high-fibre');
    const meal = [...(slots.get(r.id) || new Set<MealSlot>(r.code.startsWith('S') ? ['snack'] : ['lunch', 'dinner']))];
    return {
      id: `v7-${r.id}`,
      src: 'v7' as const,
      name: { en: r.name, pt: p.name },
      desc: { en: r.desc, pt: p.desc },
      serves: r.serves,
      time: minutesOf(r.time),
      timeText: { en: r.time, pt: p.time },
      protein: [...prot],
      cuisine: 'portuguese',
      meal: (['breakfast', 'lunch', 'dinner', 'snack'] as MealSlot[]).filter((s) => meal.includes(s)),
      tags,
      m: { kcal: r.macros.kcal, p: r.macros.p, c: r.macros.c, f: r.macros.f, fib: r.macros.fib, sat: r.macros.sat },
      ingText: { en: [...r.ingredients], pt: [...p.ingredients] },
      steps: { en: [...r.method], pt: [...p.method] },
      notes: { en: r.note, pt: p.note },
      swaps: [],
      plan: { code: r.code, ptName: r.ptName, short: { en: r.short, pt: p.short } },
    };
  });
}

export function build(meals = loadMeals(), src = loadSources(), curated: Curated[] = CURATED): Built {
  const errors: string[] = [];
  const byId = new Map(meals.map((m) => [m.id, m]));
  const cur = new Map(curated.map((c) => [c.id, c]));
  const usedFoods = new Set<string>();
  const out: LibRecipe[] = v7Recipes();
  const rows: { m: MealDbMeal; v: Verdict; curated: boolean; unmapped: string[] }[] = [];
  const kcalCheck: string[] = [];

  for (const m of meals) {
    const v = judge(m);
    const unmapped = m.ingredients.filter((i) => !foodFor(i.name, i.measure)).map((i) => i.name);
    rows.push({ m, v, curated: cur.has(m.id), unmapped });
  }
  for (const c of curated) {
    const m = byId.get(c.id);
    if (!m) {
      errors.push(`${c.id}: not in TheMealDB snapshot`);
      continue;
    }
    const v = judge(m);
    if (!v.ok) {
      errors.push(`${c.id} ${m.name}: breaks the rules — ${v.drop.map((d) => d.why).join('; ')}`);
      continue;
    }
    const lines: Line[] = [];
    m.ingredients.forEach((i, idx) => {
      const fix = c.fix?.[idx];
      if (fix?.drop) return;
      const l = makeLine(i.name, i.measure, v, fix, src);
      if ('error' in l) errors.push(`${c.id} ${m.name}: ${l.error}`);
      else lines.push(l);
    });
    for (const a of c.add || []) {
      const { food, q, u, ...rest } = a;
      const l = makeLine(FOOD[food]?.aliases[0] || food, '', null, { food, q, u, ...rest }, src);
      if ('error' in l) errors.push(`${c.id} ${m.name}: added ${food}: ${l.error}`);
      else lines.push({ ...l, name: '' });
    }
    // fixes may not bring back what a rule swapped or forbids
    for (const l of lines) {
      const k = FOOD[l.f].kind || [];
      if (k.some((x) => x !== 'light-cheese' && x !== 'potato' && x !== 'processed-meat' && x !== 'sugar')) errors.push(`${c.id} ${m.name}: ${l.f} is against the rules (${k.join(', ')})`);
    }
    const mac = macros(lines, c.serves, src);
    if (Math.abs(mac.kcal - mac.kcalCalc) > Math.max(25, mac.kcal * 0.1)) kcalCheck.push(`${c.id} ${m.name}: ${mac.kcal} kcal vs 4/4/9 ${mac.kcalCalc}`);
    const prot = new Map<Protein, number>();
    for (const l of lines) {
      const p = FOOD[l.f].protein;
      if (p && l.g) prot.set(p, (prot.get(p) || 0) + (per100(FOOD[l.f], src).p * l.g) / 100 / c.serves);
    }
    const protein = [...prot.entries()].filter(([, g]) => g >= 4).sort((a, b) => b[1] - a[1]).map(([p]) => p);
    lines.forEach((l) => usedFoods.add(l.f));
    const swaps = v.swaps.filter((s) => s.rule === 'potato' || lines.some((l) => l.swap?.from === FOOD[l.f]?.key || l.name === s.from)).map((s) => ({ from: s.rule === 'potato' ? 'fried-potato' : foodFor(s.from) || s.from, to: s.to, rule: s.rule }));
    for (const s of c.swaps || []) if (!swaps.some((x) => x.rule === s.rule && x.to === s.to)) swaps.push(s);
    // the swap badges name both foods, in both languages
    for (const s of swaps) for (const k of [s.from, s.to]) if (FOOD[k]) usedFoods.add(k);
    const img = `meals/img/${m.id}.jpg`;
    const imgPath = join(root, 'public', img);
    const r: LibRecipe = {
      id: `mdb-${m.id}`,
      src: 'mealdb',
      ref: m.id,
      name: c.name,
      desc: c.desc,
      serves: c.serves,
      time: c.time,
      ...(c.wait ? { timeText: { en: `${c.time} min + ${c.wait.en}`, pt: `${c.time} min + ${c.wait.pt}` } } : {}),
      protein,
      cuisine: c.cuisine,
      meal: c.meal,
      tags: [...new Set([...(c.time <= 25 ? ['quick'] : []), ...c.tags])],
      m: { kcal: mac.kcal, p: mac.p, c: mac.c, f: mac.f, fib: mac.fib, sat: mac.sat, ...(mac.alc ? { alc: mac.alc } : {}) },
      ing: lines.map(({ name: _n, measure: _m, ...l }) => l),
      steps: c.steps,
      ...(c.notes ? { notes: c.notes } : {}),
      swaps,
      ...(existsSync(imgPath) && statSync(imgPath).size <= 25 * 1024 ? { img } : {}),
      photo: { by: 'TheMealDB', url: `https://www.themealdb.com/meal/${m.id}` },
    };
    out.push(r);
  }
  const foods: Record<string, FoodName> = {};
  for (const k of [...usedFoods].sort()) foods[k] = foodName(FOOD[k]);
  const lib: Library = {
    version: 1,
    built: new Date().toISOString().slice(0, 10),
    sources: {
      mealdb: cache('mealdb.json').fetched,
      usda: cache('usda-sr.json').fetched,
      off: cache('off.json').fetched,
    },
    foods,
    recipes: out,
  };
  return { lib, report: report(rows, out, src, usedFoods, kcalCheck, errors), errors };
}

function report(rows: { m: MealDbMeal; v: Verdict; curated: boolean; unmapped: string[] }[], lib: LibRecipe[], src: Sources, used: Set<string>, kcalCheck: string[], errors: string[]): string {
  const L: string[] = [];
  const passing = rows.filter((r) => r.v.ok);
  const dropped = rows.filter((r) => !r.v.ok);
  const swapped = passing.filter((r) => r.v.swaps.length);
  L.push('# Recipe library report', '');
  L.push(`Built by \`scripts/recipes/build.ts\` from the snapshot in \`scripts/recipes/cache/\` (TheMealDB ${cache('mealdb.json').fetched.slice(0, 10)}, USDA SR Legacy, Open Food Facts ${cache('off.json').fetched.slice(0, 10)}).`, '');
  L.push(`- TheMealDB meals: **${rows.length}**`);
  L.push(`- Pass the food rules: **${passing.length}** (${swapped.length} of them with swaps)`);
  L.push(`- Left out: **${dropped.length}**`);
  L.push(`- In the library: **${lib.length}** = ${lib.filter((r) => r.src === 'v7').length} Plan v7 + ${lib.filter((r) => r.src === 'mealdb').length} TheMealDB recipes written in English and Portuguese`);
  L.push(`- Waiting for their English/Portuguese text (Phase 4b): **${passing.filter((r) => !r.curated).length}**`, '');
  if (errors.length) L.push('## Build errors', '', ...errors.map((e) => `- ${e}`), '');
  L.push('## In the library (TheMealDB)', '', '| Id | Recipe | Serves | Min | kcal | P | C | F | Swaps |', '|---|---|---|---|---|---|---|---|---|');
  for (const r of lib.filter((x) => x.src === 'mealdb')) L.push(`| ${r.ref} | ${r.name.en} | ${r.serves} | ${r.time} | ${r.m.kcal} | ${r.m.p} | ${r.m.c} | ${r.m.f} | ${r.swaps.map((s) => `${s.from} → ${s.to}`).join(', ') || '—'} |`);
  L.push('', '## Swapped (passing recipes)', '');
  for (const r of swapped) L.push(`- ${r.m.id} **${r.m.name}**: ${r.v.swaps.map((s) => `${s.from} → ${s.to}${s.ratio !== 1 ? ` (×${s.ratio})` : ''}`).join('; ')}${r.curated ? ' — in the library' : ''}`);
  L.push('', '## Left out, and why', '');
  const byRule = new Map<string, typeof dropped>();
  for (const r of dropped) {
    const k = r.v.drop[0].rule;
    byRule.set(k, [...(byRule.get(k) || []), r]);
  }
  const RULE: Record<string, string> = { meal: 'Not a meal', dairy: 'Dairy with no light swap', 'white-carbs': 'White rice or pasta with no swap', protein: 'Red meat or no plan protein', potato: 'Potatoes', time: 'Too long' };
  for (const [k, rs] of byRule) {
    L.push(`### ${RULE[k] || k} (${rs.length})`, '');
    for (const r of rs) L.push(`- ${r.m.id} ${r.m.name}: ${r.v.drop.map((d) => d.why).join('; ')}`);
    L.push('');
  }
  L.push('## Passing, waiting for their text (Phase 4b)', '');
  for (const r of passing.filter((x) => !x.curated)) L.push(`- ${r.m.id} ${r.m.name} [${r.m.category}${r.m.area ? ' / ' + r.m.area : ''}] ~${guessMinutes(r.m.instructions) ?? '?'} min${r.v.warnings.length ? ' — ' + r.v.warnings.join('; ') : ''}${r.unmapped.length ? ` — not in the ingredient table yet: ${r.unmapped.join(', ')}` : ''}`);
  L.push('', '## Nutrition sources used', '');
  for (const k of [...used].sort()) {
    const fd = FOOD[k];
    const n = per100(fd, src);
    L.push(`- **${k}** (${fd.en[0]} / ${fd.pt[0]}): ${n.from}${fd.proxy ? ` — stand-in: ${fd.proxy}` : ''}; per 100 g ${Math.round(n.kcal)} kcal, ${n.p} g P, ${Math.round((n.c - n.fib) * 10) / 10} g C, ${n.f} g F, ${n.fib} g fibre`);
  }
  if (kcalCheck.length) L.push('', '## kcal vs 4/4/9 (+2 per g fibre) differ by more than 10 %', '', ...kcalCheck.map((x) => `- ${x}`));
  L.push('');
  return L.join('\n');
}

// ---------------------------------------------------------------- run
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dump = process.argv.indexOf('--dump');
  if (dump > 0) {
    // show what the pipeline makes of these meals before they are curated
    const src = loadSources();
    const ids = process.argv[dump + 1].split(',');
    for (const m of loadMeals().filter((x) => ids.includes(x.id))) {
      const v = judge(m);
      console.log(`\n### ${m.id} ${m.name} [${m.category}/${m.area}] ${v.ok ? 'OK' : 'DROP ' + v.drop.map((d) => d.why).join('; ')}${v.potatoMethod ? ' POTATO-METHOD' : ''}${v.warnings.length ? ' ' + v.warnings.join(';') : ''}`);
      m.ingredients.forEach((i, idx) => {
        const l = makeLine(i.name, i.measure, v, undefined, src);
        if ('error' in l) console.log(`  ${idx}. ${i.measure} | ${i.name} → ERROR ${l.error}`);
        else console.log(`  ${idx}. ${i.measure} | ${i.name} → ${ingText(l, foodName(FOOD[l.f]), 'en')} [${l.g} g${l.swap ? ' SWAP ' + l.swap.from : ''}]`);
      });
      console.log('  ' + m.instructions.replace(/\s+/g, ' '));
    }
  } else {
    const b = build();
    mkdirSync(join(root, 'src/modules/meals/data'), { recursive: true });
    writeFileSync(join(root, 'src/modules/meals/data/recipes.json'), JSON.stringify(b.lib) + '\n');
    writeFileSync(join(here, 'report.md'), b.report);
    console.log(`library: ${b.lib.recipes.length} recipes (${b.lib.recipes.filter((r) => r.src === 'v7').length} Plan v7), ${Object.keys(b.lib.foods).length} foods`);
    if (b.errors.length) {
      console.error(b.errors.join('\n'));
      process.exit(1);
    }
  }
}
export { FOODS };
