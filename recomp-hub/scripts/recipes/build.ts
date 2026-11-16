// Step 2 of the recipe library pipeline (offline — reads the snapshot in scripts/recipes/cache):
//   TheMealDB meals → the food rules (rules.ts: swaps, or left out with the reason)
//   → each ingredient matched to the ingredient table (foods.ts) and its measure parsed (measure.ts)
//   → nutrition per serving from USDA SR Legacy / Open Food Facts
//   → English + Portuguese from the curated texts (curation/*.ts)
//   + the 19 Plan v7 recipes (src/modules/recomp/lib/plandata.ts + src/i18n/pt-recomp.ts), as they are
//   → src/modules/meals/data/recipes.json and scripts/recipes/report.md,
//   and the ingredient table for the device (Discover, your own recipes) → src/modules/meals/data/foods.json.
// Usage: node --experimental-strip-types scripts/recipes/build.ts [--dump id,id…]

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FOOD, FOODS, foodFor, type Food, type Nutr } from './foods.ts';
import { parseMeasure, usdaWeights, type FoodWeights } from './measure.ts';
import { guessMinutes, judge, proteinOf, type Verdict } from './rules.ts';
import { CURATED } from './curation/index.ts';
import type { Curated, IngFix } from './curation/types.ts';
import { MENU, RECIPES } from '../../src/modules/recomp/lib/plandata.ts';
import { PT_RECIPES } from '../../src/i18n/pt-recomp.ts';
import type { FoodName, Ing, LibRecipe, Library, Macros, MealSlot, Protein } from '../../src/modules/meals/lib/types.ts';
import { breaksRules, gramsFor, kcalOf, macrosIn, makeLineIn, nameOf, proteinsIn, swapsIn, tableOf, type FoodsFile, type Line, type Table, type TFood } from '../../src/modules/meals/lib/foodtable.ts';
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

// ---------------------------------------------------------------- the table the app ships
/** One food as the app's table carries it (src/modules/meals/data/foods.json). */
export function tfood(fd: Food, src: Sources): TFood {
  const { from: _from, ...n } = per100(fd, src);
  const o: TFood = { key: fd.key, en: fd.en, pt: fd.pt, g: fd.g, n: { kcal: n.kcal, p: n.p, f: n.f, c: n.c, fib: n.fib, sat: n.sat ?? 0 }, w: weightsOf(fd, src), aliases: fd.aliases };
  if (fd.mass) o.mass = fd.mass;
  if (fd.ptMass) o.ptMass = fd.ptMass;
  if (fd.piece) o.piece = fd.piece;
  if (fd.yield != null) o.yield = fd.yield;
  if (fd.drainedCan != null) o.drainedCan = fd.drainedCan;
  if (fd.liquid) o.liquid = true;
  if (fd.alc != null) o.alc = fd.alc;
  if (fd.kind?.length) o.kind = fd.kind;
  if (fd.protein) o.protein = fd.protein;
  return o;
}
const tables = new WeakMap<Sources, Table>();
/** The build's table: foods.ts with the snapshot's nutrition (the same as the app's foods.json). */
export function tableFor(src: Sources): Table {
  let t = tables.get(src);
  if (!t) tables.set(src, (t = tableOf(FOODS.map((fd) => tfood(fd, src)))));
  return t;
}
/** src/modules/meals/data/foods.json: the whole table, for Discover and your own recipes on the device. */
export function foodsFile(src = loadSources()): FoodsFile {
  return { version: 1, sources: { usda: cache('usda-sr.json').fetched, off: cache('off.json').fetched }, foods: tableFor(src).list };
}

// ---------------------------------------------------------------- one ingredient line
/** TheMealDB name + measure (+ fix) → a structured line with its grams (foodtable.ts › makeLineIn on the build's table). */
export function makeLine(name: string, measure: string, verdict: Verdict | null, fix: IngFix | undefined, src: Sources): Line | { error: string } {
  return makeLineIn(tableFor(src), name, measure, verdict, fix);
}
export { gramsFor, kcalOf };
export type { Line };

// ---------------------------------------------------------------- nutrition of a recipe
export function macros(lines: Ing[], serves: number, src: Sources): Macros & { kcalCalc: number } {
  return macrosIn(tableFor(src), lines, serves);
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

const foodName = (fd: Food): FoodName => nameOf(fd);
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
    for (const l of lines) if (breaksRules(tableFor(src).food[l.f])) errors.push(`${c.id} ${m.name}: ${l.f} is against the rules (${(FOOD[l.f].kind || []).join(', ')})`);
    const mac = macros(lines, c.serves, src);
    if (Math.abs(mac.kcal - mac.kcalCalc) > Math.max(25, mac.kcal * 0.1)) kcalCheck.push(`${c.id} ${m.name}: ${mac.kcal} kcal vs 4/4/9 ${mac.kcalCalc}`);
    const protein = proteinsIn(tableFor(src), lines, c.serves);
    lines.forEach((l) => usedFoods.add(l.f));
    const swaps = swapsIn(tableFor(src), v, lines);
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
    writeFileSync(join(root, 'src/modules/meals/data/foods.json'), JSON.stringify(foodsFile()) + '\n');
    writeFileSync(join(here, 'report.md'), b.report);
    console.log(`library: ${b.lib.recipes.length} recipes (${b.lib.recipes.filter((r) => r.src === 'v7').length} Plan v7), ${Object.keys(b.lib.foods).length} foods; table for the device: ${FOODS.length} foods`);
    if (b.errors.length) {
      console.error(b.errors.join('\n'));
      process.exit(1);
    }
  }
}
export { FOODS };
