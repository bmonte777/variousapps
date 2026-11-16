// Meals module tests (run in CI before every build): the recipe library pipeline and the browser.
//  1. The food rules: named cases for every swap and every reason a recipe is left out.
//  2. The measure parser and the unit maths (cups, spoons, pieces, cans, "juice of 1"), and the
//     nutrition maths against USDA's own values (hand-worked examples).
//  3. recipes.json is exactly what build.ts makes from the committed snapshot and curation, every
//     recipe passes the rules, macros add up (4/4/9, 2 per g fibre, 7 per g alcohol), photos ≤ 25 KB.
//  4. The 19 Plan v7 recipes are identical to plandata.ts and pt-recomp.ts.
//  5. English and Portuguese: every recipe, every ingredient line and every phrase, numbers matching,
//     nothing left in English, nothing left over.
//  6. Search, filters, sorts, the servings scaler, favourites and ratings on the device only.
//  7. Themes: Circadian by default, the hub header, only theme colours; the workflows.

import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, kcalOf, loadMeals, loadSources, macros, makeLine, per100 } from './recipes/build.ts';
import { dairyKind, friesPotatoes, judge, meatKind, proteinOf, whiteCarb } from './recipes/rules.ts';
import { grams, parseMeasure } from './recipes/measure.ts';
import { FOOD, FOODS, foodFor } from './recipes/foods.ts';
import { CURATED } from './recipes/curation/index.ts';
import { RECIPES } from '../src/modules/recomp/lib/plandata.ts';
import { PT_RECIPES } from '../src/i18n/pt-recomp.ts';
import { PT_MEALS } from '../src/i18n/pt-meals.ts';
import { PT_PHRASES } from '../src/i18n/pt-phrases.ts';
import { PT_RECOMP } from '../src/i18n/pt-recomp.ts';
import { PT_TEA } from '../src/i18n/pt-tea.ts';
import { counts, fold, ingredientLines, NO_FILTERS, SORTS, visible, type Query } from '../src/modules/meals/lib/library.ts';
import { frac, ingText, metric, scaleLine } from '../src/modules/meals/lib/qty.ts';
import { loadPrefs, rate, toggleFav } from '../src/modules/meals/lib/prefs.ts';
import { CUISINES, MEALS, PREP, PROTEINS, RULES, TAGS } from '../src/modules/meals/lib/words.ts';
import type { Library, LibRecipe } from '../src/modules/meals/lib/types.ts';
import { contrast, solid, THEMES } from '../src/lib/themes.ts';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const LIB: Library = JSON.parse(read('src/modules/meals/data/recipes.json'));
const SRC = loadSources();
const MEALDB = new Map(loadMeals().map((m) => [m.id, m]));
const mdb = LIB.recipes.filter((r) => r.src === 'mealdb');
const v7 = LIB.recipes.filter((r) => r.src === 'v7');

let passed = 0;
const failures: string[] = [];
async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (e) {
    failures.push(name);
    console.log(`  FAIL ${name}\n       ${((e as Error).stack || String(e)).split('\n').slice(0, 6).join('\n       ')}`);
  }
}
const close = (a: number, b: number, tol = 0.01) => Math.abs(a - b) <= tol;
const swapOf = (name: string, measure = '1 cup', extra: { name: string; measure: string }[] = [{ name: 'Eggs', measure: '2' }]) => judge({ category: 'Chicken', instructions: 'Cook.', ingredients: [{ name, measure }, ...extra] });

// ---------------------------------------------------------------- 1. the food rules
console.log('Food rules');
await test('Dairy: milk, cream, sour cream, butter, ghee, yoghurt and cheeses are swapped', () => {
  const cases: [string, string, number][] = [
    ['Milk', 'soy-drink', 1], ['Semi-skimmed milk', 'soy-drink', 1], ['Double Cream', 'soy-cream', 1], ['Heavy Cream', 'soy-cream', 1],
    ['Sour Cream', 'fromage-frais', 1], ['Creme Fraiche', 'fromage-frais', 1], ['Butter', 'olive-oil', 0.8], ['Unsalted Butter', 'olive-oil', 0.8],
    ['Ghee', 'sunflower-oil', 1], ['Greek Yogurt', 'soy-yoghurt', 1], ['Feta', 'queijo-fresco-light', 1], ['Mozzarella', 'mozzarella-light', 1],
    ['Cream Cheese', 'cream-cheese-light', 1], ['Ricotta', 'queijo-fresco-light', 1], ['Parmesan', 'grated-light-cheese', 1], ['Cheddar Cheese', 'grated-light-cheese', 1],
    ['Gruyère', 'grated-light-cheese', 1], ['Paneer', 'tofu', 1],
  ];
  for (const [name, to, ratio] of cases) {
    const v = swapOf(name);
    assert.ok(v.ok, name);
    const s = v.swaps.find((x) => x.from === name);
    assert.ok(s, `${name} swapped`);
    assert.equal(s.to, to, name);
    assert.equal(s.ratio, ratio, name);
    assert.equal(s.rule, 'dairy');
  }
});
await test('Dairy: light cheeses and things that only sound like dairy are left alone', () => {
  for (const n of ['Fromage Frais', 'Cottage Cheese', 'Light Cream Cheese', 'Coconut Milk', 'Coconut Cream', 'Peanut Butter', 'Butter Beans', 'Butternut Squash', 'Soy Milk', 'Almond Milk', 'Cream of Tartar']) assert.equal(dairyKind(n), null, n);
});
await test('Dairy with no light version (pastry, sweet dairy) leaves the recipe out, with the reason', () => {
  for (const n of ['Puff Pastry', 'Shortcrust Pastry', 'Condensed Milk', 'Ice Cream', 'Naan Bread']) {
    const v = swapOf(n);
    assert.equal(v.ok, false, n);
    assert.ok(v.drop.some((d) => d.rule === 'dairy' && d.why.startsWith(n)), n);
  }
  assert.equal(dairyKind('Filo Pastry'), null, 'filo is made without butter');
});
await test('White rice and pasta: rice → brown rice, rice noodles → brown rice noodles, long pasta → courgette, short → brown rice', () => {
  const cases: [string, string, number][] = [['Rice', 'brown-rice', 1], ['Basmati Rice', 'brown-rice', 1], ['Jasmine Rice', 'brown-rice', 1], ['Arborio Rice', 'brown-rice', 1], ['Rice Noodles', 'brown-rice-noodles', 1], ['Spaghetti', 'courgette-noodles', 2.5], ['Linguine Pasta', 'courgette-noodles', 2.5], ['Egg Noodles', 'courgette-noodles', 2.5], ['Penne Rigate', 'brown-rice', 1], ['Couscous', 'brown-rice', 1], ['Macaroni', 'brown-rice', 1]];
  for (const [n, to, ratio] of cases) {
    const s = swapOf(n).swaps.find((x) => x.from === n);
    assert.ok(s, n);
    assert.equal(s.to, to, n);
    assert.equal(s.ratio, ratio, n);
    assert.equal(s.rule, 'white-carbs');
  }
  for (const n of ['Brown Rice', 'Wild Rice', 'Rice Vinegar', 'Rice Wine', 'Brown Rice Noodle', 'Rice Paper']) assert.equal(whiteCarb(n), null, n);
  const v = swapOf('Ravioli');
  assert.equal(v.ok, false);
  assert.match(v.drop[0].why, /filled pasta/);
});
await test('Meat: minced red meat → turkey mince, chorizo → chicken chorizo, bacon/ham → turkey ham, beef stock → chicken stock', () => {
  const cases: [string, string][] = [['Minced Beef', 'turkey-mince'], ['Lamb Mince', 'turkey-mince'], ['Chorizo', 'chicken-chorizo'], ['Pork Sausages', 'turkey-sausage'], ['Bacon', 'turkey-ham'], ['Pancetta', 'turkey-ham'], ['Beef Stock', 'chicken-stock']];
  for (const [n, to] of cases) {
    const s = swapOf(n, '200g', []).swaps.find((x) => x.from === n);
    assert.ok(s, n);
    assert.equal(s.to, to, n);
    assert.equal(s.rule, 'protein');
  }
  for (const n of ['Beef Brisket', 'Lamb Loin Chops', 'Pork Belly', 'Goat Meat', 'Veal']) {
    const v = swapOf(n);
    assert.equal(v.ok, false, n);
    assert.match(v.drop.find((d) => d.rule === 'protein')!.why, /red meat/);
  }
  for (const n of ['Chicken Liver', 'Kidney Beans', 'Beef Tomatoes', 'Chicken Stock']) assert.equal(meatKind(n), null, n);
});
await test('Desserts and recipes without a plan protein are left out; turkey from a swap counts', () => {
  assert.match(judge({ category: 'Dessert', instructions: '', ingredients: [{ name: 'Eggs', measure: '2' }] }).drop[0].why, /dessert/);
  const v = judge({ category: 'Side', instructions: '', ingredients: [{ name: 'Aubergine', measure: '1' }, { name: 'Olive Oil', measure: '1 tbs' }] });
  assert.equal(v.ok, false);
  assert.match(v.drop[0].why, /no protein/);
  assert.ok(judge({ category: 'Beef', instructions: '', ingredients: [{ name: 'Minced Beef', measure: '500g' }] }).ok, 'beef mince becomes turkey mince');
  for (const [n, p] of [['Salmon', 'fish'], ['King Prawns', 'seafood'], ['Chicken Thighs', 'poultry'], ['Eggs', 'eggs'], ['Chickpeas', 'pulses'], ['Red Lentils', 'pulses'], ['Tofu', 'tofu']] as const) assert.equal(proteinOf(n), p, n);
  for (const n of ['Green Beans', 'Fish Sauce', 'Chicken Stock', 'Bean Sprouts']) assert.equal(proteinOf(n), null, n);
});
await test('Potatoes: frying them is caught (chips, fries, "fry the potatoes"); boiling or roasting is fine', () => {
  assert.ok(friesPotatoes(['Potatoes'], 'Fry the potatoes in hot oil until golden.'));
  assert.ok(friesPotatoes(['Chips'], 'Serve with the fish.'));
  assert.ok(friesPotatoes(['Potatoes'], 'Sauté the potatoes until crisp.'));
  assert.equal(friesPotatoes(['Potatoes'], 'Boil the potatoes for 20 minutes.'), false);
  assert.equal(friesPotatoes(['Potatoes'], 'Roast the potatoes for 40 mins.'), false);
  const v = judge({ category: 'Chicken', instructions: 'Deep fry the potatoes.', ingredients: [{ name: 'Potatoes', measure: '500g' }, { name: 'Chicken', measure: '500g' }] });
  assert.ok(v.potatoMethod && v.swaps.some((s) => s.rule === 'potato'));
});

// ---------------------------------------------------------------- 2. measures and nutrition
console.log('Measures and nutrition');
await test('The measure parser reads TheMealDB’s free text', () => {
  const cases: [string, Partial<ReturnType<typeof parseMeasure>>][] = [
    ['1 1/2 cups', { qty: 1.5, unit: 'cup' }], ['2-1/2 cups', { qty: 2.5, unit: 'cup' }], ['½ tsp', { qty: 0.5, unit: 'tsp' }], ['1/2', { qty: 0.5, unit: null }],
    ['200g', { qty: 200, unit: 'g' }], ['1.5kg', { qty: 1.5, unit: 'kg' }], ['2 tbs', { qty: 2, unit: 'tbsp' }], ['2 tblsp', { qty: 2, unit: 'tbsp' }], ['1 tablespoon', { qty: 1, unit: 'tbsp' }],
    ['400ml', { qty: 400, unit: 'ml' }], ['1 L', { qty: 1, unit: 'l' }], ['1 lb', { qty: 1, unit: 'lb' }], ['8 oz', { qty: 8, unit: 'oz' }],
    ['3 cloves', { qty: 3, unit: 'clove' }], ['Pinch', { qty: 1, unit: 'pinch' }], ['Handful', { qty: 1, unit: 'handful' }], ['1 Handfull', { qty: 1, unit: 'handful' }],
    ['to taste', { qty: null, unit: 'taste' }], ['To serve', { qty: null, unit: 'taste' }], ['2-3', { qty: 2.5 }], ['3cm piece', { qty: 3, unit: 'cm' }],
    ['2 x 400g', { qty: 800, unit: 'g' }], ['1 (400g) tin', { qty: 1, unit: 'can', packG: 400 }], ['400g can', { qty: 1, unit: 'can', packG: 400 }], ['1 pot', { qty: 1, unit: 'pack' }],
    ['Juice of 1', { qty: 1, part: 'juice' }], ['Juice/zest of one', { qty: 1, part: 'juice' }], ['Grated Zest of 2', { qty: 2, part: 'zest' }], ['1 small', { qty: 1, size: 'small' }], ['3 Large', { qty: 3, size: 'large' }],
  ];
  for (const [s, want] of cases) {
    const m = parseMeasure(s);
    for (const [k, v] of Object.entries(want)) assert.deepEqual((m as unknown as Record<string, unknown>)[k], v, `${s}: ${k}`);
  }
  assert.deepEqual(parseMeasure('1 small finely diced').prep, ['finely chopped']);
  assert.deepEqual(parseMeasure('3 Cloves Crushed').prep, ['crushed']);
});
await test('Grams: cups, spoons and pieces use USDA’s household weights (hand-worked)', () => {
  const W = (k: string) => {
    const fd = FOOD[k];
    const r = SRC.usda[String((fd.src as { usda: number }).usda)];
    return { r, fd };
  };
  // onion: USDA "1 cup, chopped" = 160 g; a medium onion in the table = 150 g
  assert.equal(grams({ qty: 1, unit: 'cup' }, { cupG: 160 }), 160);
  const onion = W('onion');
  assert.ok(onion.r[9].some((p) => p[1] === 'cup, chopped' && p[2] === 160), 'USDA onion cup');
  const l1 = makeLine('Onion', '1 chopped', null, undefined, SRC);
  assert.ok(!('error' in l1) && l1.g === 150 && l1.u === 'piece' && l1.q === 1);
  // olive oil: USDA tablespoon = 13.5 g
  const l2 = makeLine('Olive Oil', '2 tbs', null, undefined, SRC);
  assert.ok(!('error' in l2) && l2.g === 27 && l2.u === 'tbsp');
  // egg: USDA large = 50 g; the table's large = 60 g (EU size L)
  const l3 = makeLine('Eggs', '4', null, undefined, SRC);
  assert.ok(!('error' in l3) && l3.g === 220);
  // a 400 g can of chickpeas is one drained can, 240 g
  const l4 = makeLine('Chickpeas', '400g', null, undefined, SRC);
  assert.ok(!('error' in l4) && l4.g === 240 && l4.cans === 1);
  // juice of 1 lemon = 45 g; garlic clove = 3 g; mussels in the shell: 30 % is meat
  const l5 = makeLine('Lemon', 'Juice of 1', null, undefined, SRC);
  assert.ok(!('error' in l5) && l5.g === 45 && l5.part === 'juice');
  const l6 = makeLine('Mussels', '500g', null, undefined, SRC);
  assert.ok(!('error' in l6) && l6.q === 500 && l6.g === 150);
  // swaps change food and amount: 300 ml milk → 300 ml soy drink; 25 g butter → 20 g olive oil; 280 g linguine → 700 g courgette
  const vb = judge({ category: 'Chicken', instructions: '', ingredients: [{ name: 'Milk', measure: '300ml' }, { name: 'Butter', measure: '25g' }, { name: 'Linguine Pasta', measure: '280g' }, { name: 'Eggs', measure: '2' }] });
  const m1 = makeLine('Milk', '300ml', vb, undefined, SRC);
  const m2 = makeLine('Butter', '25g', vb, undefined, SRC);
  const m3 = makeLine('Linguine Pasta', '280g', vb, undefined, SRC);
  assert.ok(!('error' in m1) && m1.f === 'soy-drink' && m1.u === 'ml' && m1.q === 300 && m1.swap?.from === 'milk');
  assert.ok(!('error' in m2) && m2.f === 'olive-oil' && m2.g === 20 && m2.u === 'tbsp');
  assert.ok(!('error' in m3) && m3.f === 'courgette-noodles' && m3.g === 700 && m3.prep?.includes('spiralised'));
});
await test('Nutrition per 100 g is USDA’s own (and Open Food Facts’ median), and the recipe maths adds up by hand', () => {
  const cb = per100(FOOD['chicken-breast'], SRC);
  assert.deepEqual([cb.kcal, cb.p, cb.f, cb.c], [120, 22.5, 2.62, 0]);
  const oil = per100(FOOD['olive-oil'], SRC);
  assert.deepEqual([oil.kcal, oil.f], [884, 100]);
  const lent = per100(FOOD['lentils-dry'], SRC);
  assert.deepEqual([lent.kcal, lent.p, lent.c, lent.fib], [352, 24.63, 63.35, 10.7]);
  // 200 g chicken breast + 15 g olive oil, 1 serving: 240 + 132.6 = 372.6 kcal; P 45; F 5.24 + 15 = 20.24
  const m = macros([{ f: 'chicken-breast', q: 200, u: 'g', g: 200 }, { f: 'olive-oil', q: 1, u: 'tbsp', g: 15 }], 1, SRC);
  assert.deepEqual([m.kcal, m.p, m.f, m.c], [373, 45, 20, 0]);
  // 100 g dry lentils, 2 servings: 176 kcal, P 12.3 → 12, carbs without fibre (63.35 − 10.7) / 2 = 26.3 → 26, fibre 5.35 → 5
  const m2 = macros([{ f: 'lentils-dry', q: 100, u: 'g', g: 100 }], 2, SRC);
  assert.deepEqual([m2.kcal, m2.p, m2.c, m2.fib], [176, 12, 26, 5]);
  // Open Food Facts: the median kept in the snapshot, with the fibre added back to the carbs
  const off = JSON.parse(read('scripts/recipes/cache/off.json')).results['queijo-fresco-light'];
  const q = per100(FOOD['queijo-fresco-light'], SRC);
  if (off.n) assert.deepEqual([q.kcal, q.p, q.f, q.c], [off.kcal, off.p, off.f, off.c + (off.fib ?? 0)]);
  // wine: 7 kcal a gram of alcohol on top of 4/4/9
  assert.equal(kcalOf({ kcal: 0, p: 10, c: 10, f: 10, fib: 5, sat: 0, alc: 2 }), 40 + 40 + 90 + 10 + 14);
});
await test('Every food in the table has its nutrition in the snapshot and its own Portuguese name', () => {
  const SAME = new Set(['courgette', 'courgettes', 'quinoa', 'pak choi', 'jalapeño', 'jalapeños', 'ghee', 'garam masala', 'tahini (pasta de sésamo)', 'mozzarella light', 'gruyère', 'Gruyère', 'banana', 'kiwi']);
  for (const fd of FOODS) {
    if ('usda' in fd.src) assert.ok(SRC.usda[String(fd.src.usda)], `${fd.key}: USDA ${fd.src.usda}`);
    assert.ok(fd.pt[0] && fd.pt[1] && fd.en[0] && fd.en[1], fd.key);
    if (!SAME.has(fd.pt[0])) assert.notEqual(fd.pt[0].toLowerCase(), fd.en[0].toLowerCase(), `${fd.key}: Portuguese name`);
  }
  assert.equal(new Set(FOODS.map((f) => f.key)).size, FOODS.length, 'unique keys');
  const aliases = FOODS.flatMap((f) => f.aliases);
  assert.equal(new Set(aliases).size, aliases.length, 'each TheMealDB name means one food');
  assert.equal(foodFor('Coriander', '1 tsp'), 'coriander-ground');
  assert.equal(foodFor('Coriander', 'Handful'), 'coriander');
  assert.equal(foodFor('Red Pepper', '1/2 tsp'), 'cayenne');
  assert.equal(foodFor('Red Pepper', '1 sliced'), 'red-pepper');
});

// ---------------------------------------------------------------- 3. the library
console.log('The library');
const built = build();
await test('recipes.json is exactly what build.ts makes from the snapshot and the curated texts (no build errors)', () => {
  assert.deepEqual(built.errors, []);
  assert.deepEqual({ ...built.lib, built: '' }, { ...LIB, built: '' });
  assert.equal(read('scripts/recipes/report.md'), built.report, 'the report is current');
});
await test('Every curated TheMealDB recipe is in the library; ids unique; 19 Plan v7 recipes first', () => {
  assert.equal(mdb.length, CURATED.length);
  assert.deepEqual(mdb.map((r) => r.ref).sort(), CURATED.map((c) => c.id).sort());
  assert.equal(new Set(LIB.recipes.map((r) => r.id)).size, LIB.recipes.length);
  assert.equal(v7.length, 19);
  assert.ok(LIB.recipes.slice(0, 19).every((r) => r.src === 'v7'));
  assert.ok(mdb.length >= 40, `${mdb.length} TheMealDB recipes`);
});
await test('Every TheMealDB recipe passes the food rules: no forbidden food left, a plan protein, 45 min or less', () => {
  const FORBIDDEN = new Set(['milk', 'cream', 'sour-cream', 'butter', 'ghee', 'yoghurt', 'hard-cheese', 'soft-cheese', 'feta', 'mozzarella', 'cream-cheese', 'white-rice', 'pasta', 'noodles', 'red-meat', 'mince', 'red-stock']);
  for (const r of mdb) {
    const meal = MEALDB.get(r.ref!)!;
    assert.ok(judge(meal).ok, `${r.ref} ${meal.name}`);
    for (const l of r.ing!) for (const k of FOOD[l.f].kind || []) assert.ok(!FORBIDDEN.has(k), `${r.ref}: ${l.f} (${k})`);
    assert.ok(!r.ing!.some((l) => l.f === 'chorizo'), `${r.ref}: pork chorizo`);
    assert.ok(r.time > 0 && r.time <= 45, `${r.ref}: ${r.time} min`);
    assert.ok(r.protein.length && r.protein.every((p) => p in PROTEINS), `${r.ref}: protein ${r.protein}`);
    // potatoes only boiled or baked: a recipe that fried them shows the swap, and its method never fries them
    if (judge(meal).potatoMethod) assert.ok(r.swaps.some((s) => s.rule === 'potato'), r.ref);
    if (r.ing!.some((l) => l.f === 'potato')) for (const s of r.steps.en) assert.ok(!/\bfr(y|ied|ying)\b[^.]*potato|potato[^.]*\bfr(y|ied|ying)\b/i.test(s), `${r.ref}: ${s}`);
  }
});
await test('Every swap the rules made shows in the recipe (badges) and in its lines', () => {
  for (const r of mdb) {
    const v = judge(MEALDB.get(r.ref!)!);
    const c = CURATED.find((x) => x.id === r.ref)!;
    for (const s of v.swaps.filter((x) => x.rule !== 'potato')) {
      const idx = MEALDB.get(r.ref!)!.ingredients.findIndex((i) => i.name === s.from);
      if (c.fix?.[idx]?.drop) continue;
      assert.ok(r.swaps.some((x) => x.to === s.to), `${r.ref}: ${s.from} → ${s.to} badge`);
      assert.ok(r.ing!.some((l) => l.f === s.to || l.swap), `${r.ref}: ${s.to} line`);
    }
  }
});
await test('Plan v7 recipes pass the dairy, white rice/pasta and potato rules (three batch recipes are longer than 45 min, as the plan writes them)', () => {
  for (const r of v7) {
    const text = r.ingText!.en.join(' ');
    assert.ok(!/\b(white rice|basmati|spaghetti|penne|butter(?! beans)|cream(?!y)|cheddar|parmesan|feta|fried potato|chips)\b/i.test(text.replace(/queijo fresco light|soy|peanut butter/gi, '')), r.id);
  }
  assert.deepEqual(v7.filter((r) => r.time > 45).map((r) => r.id), ['v7-r12', 'v7-r13', 'v7-r14']);
});
await test('Macros add up: kcal ≈ 4 × protein + 4 × carbs + 9 × fat (+ 2 per g fibre, 7 per g alcohol) within 10 %', () => {
  for (const r of LIB.recipes) {
    const calc = kcalOf(r.m);
    assert.ok(Math.abs(calc - r.m.kcal) <= Math.max(25, r.m.kcal * 0.1), `${r.id}: ${r.m.kcal} kcal vs ${calc}`);
    assert.ok(r.m.kcal > 100 && r.m.kcal < 1000 && r.m.p > 0, r.id);
  }
});
await test('Photos: each one is at most 25 KB; with the photos present, every TheMealDB recipe has one and credits TheMealDB', () => {
  const dir = join(root, 'public/meals/img');
  for (const r of LIB.recipes) {
    if (!r.img) continue;
    const p = join(root, 'public', r.img);
    assert.ok(existsSync(p), r.img);
    assert.ok(statSync(p).size <= 25 * 1024, `${r.img}: ${statSync(p).size} bytes`);
  }
  if (existsSync(dir) && readdirSync(dir).length) assert.deepEqual(mdb.filter((r) => !r.img).map((r) => r.ref), []);
  for (const r of mdb) assert.equal(r.photo?.url, `https://www.themealdb.com/meal/${r.ref}`);
});

// ---------------------------------------------------------------- 4. Plan v7
console.log('Plan v7');
await test('The 19 Plan v7 recipes are identical to plandata.ts and pt-recomp.ts', () => {
  assert.deepEqual(v7.map((r) => r.id), RECIPES.map((r) => `v7-${r.id}`));
  for (const r of RECIPES) {
    const x = v7.find((y) => y.id === `v7-${r.id}`)!;
    const p = PT_RECIPES[r.id];
    assert.deepEqual(x.name, { en: r.name, pt: p.name });
    assert.deepEqual(x.desc, { en: r.desc, pt: p.desc });
    assert.deepEqual(x.timeText, { en: r.time, pt: p.time });
    assert.equal(x.serves, r.serves);
    assert.deepEqual(x.m, { kcal: r.macros.kcal, p: r.macros.p, c: r.macros.c, f: r.macros.f, fib: r.macros.fib, sat: r.macros.sat });
    assert.deepEqual(x.ingText, { en: r.ingredients, pt: p.ingredients });
    assert.deepEqual(x.steps, { en: r.method, pt: p.method });
    assert.deepEqual(x.notes, { en: r.note, pt: p.note });
    assert.deepEqual(x.plan, { code: r.code, ptName: r.ptName, short: { en: r.short, pt: p.short } });
    assert.equal(x.swaps.length, 0);
  }
});

// ---------------------------------------------------------------- 5. English and Portuguese
console.log('English and Portuguese');
const nums = (s: string) => (s.match(/\d+(?:[.,]\d+)?|[½¼¾⅓⅔]/g) || []).map((n) => n.replace(',', '.')).sort().join(' ');
const ENGLISH = /\b(the|and|with|until|minutes|add|stir|heat|serve|into|onto|over|then|about|each|cook|leave|from|your)\b/i;
const SAME_NAME = new Set(['Shakshuka']);
await test('Every library recipe has English and Portuguese for its name, description, method and notes, with the same numbers', () => {
  for (const r of mdb) {
    for (const f of ['name', 'desc'] as const) {
      assert.ok(r[f]?.en && r[f]?.pt, `${r.id}.${f}`);
      if (!SAME_NAME.has(r.name.en)) assert.notEqual(r[f]!.pt, r[f]!.en, `${r.id}.${f}`);
      assert.equal(nums(r[f]!.pt), nums(r[f]!.en), `${r.id}.${f} numbers`);
    }
    assert.equal(r.steps.pt.length, r.steps.en.length, `${r.id} steps`);
    r.steps.en.forEach((s, i) => {
      assert.notEqual(r.steps.pt[i], s, `${r.id} step ${i + 1}`);
      assert.equal(nums(r.steps.pt[i]), nums(s), `${r.id} step ${i + 1} numbers`);
    });
    if (r.notes) assert.equal(nums(r.notes.pt), nums(r.notes.en), `${r.id} notes numbers`);
    if (r.timeText) assert.equal(nums(r.timeText.pt), nums(r.timeText.en), `${r.id} time`);
  }
});
await test('Nothing is left in English in the Portuguese (names, descriptions, methods, notes, ingredient lines)', () => {
  for (const r of mdb) {
    const pt = [r.name.pt, r.desc!.pt, ...r.steps.pt, r.notes?.pt ?? '', ...ingredientLines(LIB, r, 'pt')];
    for (const s of pt) assert.ok(!ENGLISH.test(s.replace(/themealdb\.com|Shift Recomp Plan/gi, '')), `${r.id}: "${s}"`);
  }
});
await test('Every ingredient line reads in both languages with the same numbers, for any number of servings', () => {
  for (const r of mdb) for (const factor of [1, 0.5, 2, 3]) {
    const servings = r.serves * factor;
    const en = ingredientLines(LIB, r, 'en', servings);
    const pt = ingredientLines(LIB, r, 'pt', servings);
    assert.equal(en.length, pt.length);
    en.forEach((l, i) => {
      assert.equal(nums(pt[i]), nums(l), `${r.id} ×${factor}: "${l}" / "${pt[i]}"`);
      assert.ok(!/undefined|NaN|null/.test(l + pt[i]), `${r.id}: ${l}`);
    });
  }
  for (const r of v7) {
    const en = ingredientLines(LIB, r, 'en', r.serves * 2);
    const pt = ingredientLines(LIB, r, 'pt', r.serves * 2);
    en.forEach((l, i) => assert.equal(nums(pt[i]), nums(l), `${r.id}: "${l}" / "${pt[i]}"`));
  }
});
await test('Portuguese ingredient lines agree in gender and number ("2 cebolas, picadas finamente", "sal q.b.")', () => {
  const fd = (k: string) => LIB.foods[k];
  assert.equal(ingText({ f: 'onion', q: 2, u: 'piece', prep: ['finely chopped'], g: 300 }, fd('onion'), 'pt'), '2 cebolas, picadas finamente');
  assert.equal(ingText({ f: 'onion', q: 1, u: 'piece', size: 'large', prep: ['diced'], g: 200 }, fd('onion'), 'pt'), '1 cebola grande, em cubos');
  assert.equal(ingText({ f: 'garlic', q: 3, u: 'piece', prep: ['crushed'], g: 9 }, fd('garlic'), 'pt'), '3 dentes de alho, esmagados');
  assert.equal(ingText({ f: 'garlic', q: 3, u: 'piece', prep: ['crushed'], g: 9 }, fd('garlic'), 'en'), '3 garlic cloves, crushed');
  assert.equal(ingText({ f: 'salt', q: null, u: 'taste', g: 0 }, fd('salt'), 'pt'), 'sal q.b.');
  assert.equal(ingText({ f: 'salt', q: null, u: 'taste', g: 0 }, fd('salt'), 'en'), 'salt, to taste');
  assert.equal(ingText({ f: 'lemon', q: 1, u: 'piece', part: 'juice', g: 45 }, fd('lemon'), 'pt'), 'sumo de 1 limão');
  assert.equal(ingText({ f: 'chickpeas', q: 480, u: 'g', cans: 2, g: 480 }, fd('chickpeas'), 'pt'), '480 g de grão-de-bico cozido (2 latas escorridas)');
  assert.equal(ingText({ f: 'olive-oil', q: 1.5, u: 'tbsp', g: 20 }, fd('olive-oil'), 'pt'), '1½ c. sopa de azeite');
  assert.equal(ingText({ f: 'olive-oil', q: 1500, u: 'ml', g: 1365 }, fd('olive-oil'), 'pt'), '1,5 L de azeite');
});
const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : [join(dir, n)]));
const mlFiles = files(join(root, 'src/modules/meals')).filter((p) => /\.(ts|svelte)$/.test(p));
const literals = new Set<string>();
// L('…') on the screens, and Ph('…') for phrases picked from a list and shown through L() later (reasons, messages)
for (const f of mlFiles) for (const m of readFileSync(f, 'utf8').matchAll(/\b(?:L|Ph)\(\s*'((?:\\.|[^'\\])*)'/g)) literals.add(m[1].replace(/\\'/g, "'"));
const sub = read('src/ui/SubNav.svelte');
for (const m of sub.matchAll(/\['(?:week|library|plan|favs|mine|discover|shop)', '([^']+)', '[\w-]+'\]/g)) literals.add(m[1]);
if (sub.includes("L('Meals screens')")) literals.add('Meals screens');
const lists = new Set<string>([...SORTS.map((s) => s[1]), ...[...read('src/modules/meals/ui/views/Library.svelte').matchAll(/\['[\w-]+', '([^']+)'\]/g)].map((m) => m[1])]);
await test('Every phrase on the Meals screens has Portuguese', () => {
  assert.ok(literals.size > 60, `only ${literals.size} phrases found`);
  const missing = [...literals, ...lists].filter((k) => !(k in PT_PHRASES) && !(k in PT_RECOMP) && !(k in PT_TEA) && !(k in PT_MEALS));
  assert.deepEqual(missing, []);
});
await test('No Portuguese Meals line is left over or hidden behind another module’s', () => {
  assert.deepEqual(Object.keys(PT_MEALS).filter((k) => !literals.has(k) && !lists.has(k)), []);
  assert.deepEqual(Object.keys(PT_MEALS).filter((k) => k in PT_PHRASES || k in PT_RECOMP || k in PT_TEA), []);
});
await test('Vocabularies: every cuisine, tag, prep word, protein and meal a recipe uses has both languages, and none is unused', () => {
  const used = { cuisine: new Set<string>(), tag: new Set<string>(), prep: new Set<string>() };
  for (const r of LIB.recipes) {
    used.cuisine.add(r.cuisine);
    r.tags.forEach((t) => used.tag.add(t));
    r.ing?.forEach((l) => l.prep?.forEach((p) => used.prep.add(p)));
    r.meal.forEach((m) => assert.ok(m in MEALS, m));
    r.protein.forEach((p) => assert.ok(p in PROTEINS, p));
  }
  for (const c of used.cuisine) assert.ok(CUISINES[c]?.en && CUISINES[c]?.pt, `cuisine ${c}`);
  for (const t of used.tag) assert.ok(TAGS[t]?.en && TAGS[t]?.pt, `tag ${t}`);
  for (const p of used.prep) assert.ok(PREP[p], `prep ${p}`);
  for (const d of [CUISINES, TAGS, RULES, MEALS, PROTEINS]) for (const [k, v] of Object.entries(d)) assert.ok(v.en && v.pt && (v.en !== v.pt || ['Tofu'].includes(v.en)), k);
  // 'world' ("Other") is for Discover and your own recipes, whose cuisine the library has no name for
  assert.deepEqual(Object.keys(CUISINES).filter((c) => !used.cuisine.has(c) && c !== 'world').length <= 3, true, 'at most a few cuisines waiting for Phase 4b');
});

// ---------------------------------------------------------------- 6. browsing
console.log('Browsing');
const Q = (o: Partial<Query> = {}): Query => ({ scope: 'library', query: '', filters: { ...NO_FILTERS }, sort: 'name', lang: 'en', favs: [], ...o });
await test('Search finds recipes by either language, ingredient, cuisine or plan code, without accents', () => {
  const ids = (q: string, lang: 'en' | 'pt' = 'en') => visible(LIB, Q({ query: q, lang })).map((r) => r.id);
  assert.ok(ids('camarao', 'pt').includes('mdb-53144'), 'camarão without the accent');
  assert.ok(ids('prawn').includes('mdb-53144'));
  assert.ok(ids('sardinhas').includes('mdb-53041'), 'Portuguese name while in English');
  assert.ok(ids('R5').includes('v7-r5'));
  assert.ok(ids('thai', 'en').length >= 8);
  assert.ok(ids('grão', 'pt').includes('mdb-52973'));
  assert.equal(fold('Pão Ácido'), 'pao acido');
  assert.equal(visible(LIB, Q({ query: 'zzzz' })).length, 0);
});
await test('Filters: protein, time, kcal and protein per serving, cuisine, meal and the rules’ swaps', () => {
  const all = LIB.recipes.length;
  assert.equal(visible(LIB, Q()).length, all);
  const fish = visible(LIB, Q({ filters: { ...NO_FILTERS, protein: 'fish' } }));
  assert.ok(fish.length >= 15 && fish.every((r) => r.protein.includes('fish')));
  assert.ok(visible(LIB, Q({ filters: { ...NO_FILTERS, time: 20 } })).every((r) => r.time <= 20));
  assert.ok(visible(LIB, Q({ filters: { ...NO_FILTERS, kcal: 400 } })).every((r) => r.m.kcal <= 400));
  assert.ok(visible(LIB, Q({ filters: { ...NO_FILTERS, prot: 35 } })).every((r) => r.m.p >= 35));
  assert.ok(visible(LIB, Q({ filters: { ...NO_FILTERS, cuisine: 'thai' } })).every((r) => r.cuisine === 'thai'));
  assert.ok(visible(LIB, Q({ filters: { ...NO_FILTERS, meal: 'breakfast' } })).every((r) => r.meal.includes('breakfast')));
  const swapped = visible(LIB, Q({ filters: { ...NO_FILTERS, swap: 'swapped' } }));
  const none = visible(LIB, Q({ filters: { ...NO_FILTERS, swap: 'none' } }));
  assert.equal(swapped.length + none.length, all);
  assert.ok(visible(LIB, Q({ filters: { ...NO_FILTERS, swap: 'dairy' } })).every((r) => r.swaps.some((s) => s.rule === 'dairy')));
  const c = counts(LIB, Q(), 'protein', ['all', 'fish', 'seafood', 'poultry', 'eggs', 'pulses']);
  assert.equal(c.get('all'), all);
  assert.equal(c.get('fish'), fish.length);
  assert.equal(visible(LIB, Q({ scope: 'plan' })).length, 19);
  assert.deepEqual(visible(LIB, Q({ scope: 'favs', favs: ['mdb-53041', 'v7-r1'] })).map((r) => r.id).sort(), ['mdb-53041', 'v7-r1']);
});
await test('Sorts: name (each language’s order), quickest, fewest kcal, most protein, protein per kcal, your rating', () => {
  const en = visible(LIB, Q()).map((r) => r.name.en);
  assert.deepEqual(en, [...en].sort((a, b) => a.localeCompare(b, 'en')));
  const pt = visible(LIB, Q({ lang: 'pt' })).map((r) => r.name.pt);
  assert.deepEqual(pt, [...pt].sort((a, b) => a.localeCompare(b, 'pt')));
  const t = visible(LIB, Q({ sort: 'quick' })).map((r) => r.time);
  assert.deepEqual(t, [...t].sort((a, b) => a - b));
  const k = visible(LIB, Q({ sort: 'kcal' })).map((r) => r.m.kcal);
  assert.deepEqual(k, [...k].sort((a, b) => a - b));
  const p = visible(LIB, Q({ sort: 'protein' })).map((r) => r.m.p);
  assert.deepEqual(p, [...p].sort((a, b) => b - a));
  const ratio = visible(LIB, Q({ sort: 'ratio' })).map((r) => r.m.p / r.m.kcal);
  assert.deepEqual(ratio, [...ratio].sort((a, b) => b - a));
  assert.equal(visible(LIB, Q({ sort: 'rating', ratings: { 'mdb-52872': 5, 'v7-r3': 4 } }))[0].id, 'mdb-52872');
});
await test('The servings scaler: exact for the library’s lines, by their numbers for the plan’s', () => {
  const r = LIB.recipes.find((x) => x.id === 'mdb-53045')!;
  assert.equal(ingredientLines(LIB, r, 'en', 8)[10], '1.2 kg cod fillets, in large chunks');
  assert.equal(ingredientLines(LIB, r, 'pt', 2)[10], '300 g de filetes de bacalhau fresco, em pedaços grandes');
  assert.equal(scaleLine('120 g tuna in water, drained (about 1½ cans)', 2, 'en'), '240 g tuna in water, drained (about 3 cans)');
  assert.equal(scaleLine('Cerca de 1,5 L de água, 2 c. chá de sal', 2, 'pt'), 'Cerca de 3 L de água, 4 c. chá de sal');
  assert.equal(scaleLine('Line a 20 × 30 cm tray', 3, 'en'), 'Line a 20 × 30 cm tray');
  assert.deepEqual([frac(0.5), frac(1.5), frac(0.33), frac(2.3), frac(7.6), metric(437), metric(12.4)], ['½', '1½', '⅓', '2½', '8', 440, 12]);
});
await test('Favourites, ratings and the sort stay on this device: no sync, no Gist files (D3)', () => {
  // nothing in Meals reaches a Gist; the week's shopping list ticks Plan v7's own items only through
  // the Recomp store, as Recomp › Shopping does (checked in generator.test.ts)
  for (const f of mlFiles) {
    const code = readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '');
    assert.ok(!/from '[^']*(?:gist|github|syncrun|guard|syncplan|sync\.svelte)[^']*'/i.test(code) && !/lucidfield-sync|api\.github/i.test(code), `${f} touches sync`);
  }
  assert.ok(read('src/modules/meals/lib/store.svelte.ts').includes('localStorage.setItem(MEALS_KEY'));
  const p = loadPrefs(null);
  assert.deepEqual(p, { favs: [], ratings: {}, sort: 'name' });
  assert.equal(toggleFav(p, 'mdb-1'), true);
  assert.equal(toggleFav(p, 'mdb-1'), false);
  rate(p, 'mdb-1', 4);
  assert.equal(p.ratings['mdb-1'], 4);
  rate(p, 'mdb-1', 4);
  assert.equal(p.ratings['mdb-1'], undefined, 'the same star again clears it');
  assert.deepEqual(loadPrefs('{"favs":["a",3],"ratings":{"a":9,"b":2},"sort":"kcal"}'), { favs: ['a'], ratings: { b: 2 }, sort: 'kcal' });
  assert.deepEqual(loadPrefs('not json'), { favs: [], ratings: {}, sort: 'name' });
});
await test('The recipe screen shows macros against today’s Recomp targets and links Plan v7 recipes back to the plan', () => {
  const v = read('src/modules/meals/ui/views/RecipeView.svelte');
  assert.ok(v.includes('targets.kcal') && v.includes('targets.out.protMeal'), 'today’s targets from the Recomp module');
  assert.ok(v.includes("rc.go('recipes'"), 'Open in Plan v7');
  assert.ok(v.includes('r.photo.url') && v.includes('openExternal'), 'photo credit link');
});

// ---------------------------------------------------------------- 7. themes and workflows
console.log('Themes and workflows');
await test('Circadian stays the default; Meals uses the hub header (sky band), chips in SubNav, and only theme colours', () => {
  assert.equal(THEMES[0].id, 'circadian');
  assert.ok(read('src/modules/meals/ui/PageHead.svelte').includes('HubPageHead'));
  assert.ok(read('src/App.svelte').includes("import('./modules/meals/Meals.svelte')") && read('src/ui/SubNav.svelte').includes("mod === 'meals'") && read('src/ui/PageHead.svelte').includes("'meals'"));
  assert.ok(read('src/main.ts').includes("./modules/meals/meals.css"));
  const css = read('src/modules/meals/meals.css').replace(/\.meals \.credit(?: a)? \{[^}]*\}/g, '');
  assert.deepEqual(css.match(/#[0-9a-f]{3,8}\b|rgba?\(/gi) ?? [], [], 'colours come from the theme (the photo credit overlay aside)');
  assert.ok(/html\[data-deco='circadian'\] \.meals \.rcard/.test(read('src/modules/meals/meals.css')), 'frosted cards in Circadian');
});
await test('Every theme (Day and Night) has a Meals colour, and the accent used for stars is readable', () => {
  for (const t of THEMES) for (const p of [t.day, t.night]) {
    assert.ok(/^#[0-9a-f]{6}$/i.test(p.mod.meals), `${t.id} meals colour`);
    assert.ok(contrast(p.accent, solid(p.surface, p.bg)) >= 3, `${t.id} accent`);
    assert.ok(contrast(p.text, solid(p.surface, p.bg)) >= 4.5, `${t.id} text`);
  }
});
await test('The refresh workflow is manual, commits its output and starts the app build; the app build never calls the sources', () => {
  const wf = readFileSync(join(root, '../.github/workflows/recomp-hub-recipes.yml'), 'utf8');
  const on = wf.slice(wf.indexOf('\non:'), wf.indexOf('\npermissions:'));
  assert.ok(on.includes('workflow_dispatch') && !/\bpush:|schedule:/.test(on), 'manual only');
  assert.ok(wf.includes('scripts/recipes/fetch.ts') && wf.includes('scripts/recipes/build.ts') && wf.includes('scripts/recipes/photos.ts') && wf.includes('npm test') && wf.includes('git push') && wf.includes('gh workflow run recomp-hub.yml'));
  const app = readFileSync(join(root, '../.github/workflows/recomp-hub.yml'), 'utf8');
  assert.ok(!/fetch\.ts|themealdb|openfoodfacts|fdc\.nal/i.test(app), 'the app build stays offline for recipes');
  for (const f of [wf, app]) for (const m of f.matchAll(/uses:\s*actions\/upload-artifact[\s\S]*?(?=\n\s*- |\n\S|$)/g)) assert.match(m[0], /retention-days:\s*1\b/);
  assert.ok(read('package.json').includes('scripts/meals.test.ts'));
});

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
