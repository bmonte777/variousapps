// Phase 6 tests (run in CI before every build): Discover (Spoonacular) and your own recipes.
//  1. The food rules, the measure parser and the ingredient table on the device give exactly what
//     the library build gives: foods.json is what build.ts writes, and every library recipe comes
//     out the same through the device's code (lines, grams, nutrition, proteins, swaps).
//  2. Lines typed in English or Portuguese are read into the table's foods and measures.
//  3. Your own recipes: the live rules check (swaps, every reason it can't fit, hand-picked foods,
//     lines the table doesn't know), names in the other language.
//  4. Spoonacular from saved answers (no network): the search carries your rules as filters and the
//     key only in a header, the quota meter, the cache (nothing fetched twice), errors, the rules and
//     our nutrition on every answer (Spoonacular's shown alongside), the full recipe when needed.
//  5. Paste a recipe link: schema.org Recipe data from saved pages.
//  6. On this device only: save, edit, delete, export and import; the key never leaves the device.
//  7. In the library everywhere: search, the source filter, ingredient lines in both languages.
//  8. Screens, Settings › Meals, chips, English and Portuguese, workflows.
// The Week with these recipes is checked in generator.test.ts (seeded weeks, every rule).

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { foodsFile, loadMeals, loadSources } from './recipes/build.ts';
import { CURATED } from './recipes/curation/index.ts';
import * as buildRules from './recipes/rules.ts';
import * as buildMeasure from './recipes/measure.ts';
import { extraRecipes, FOODS_FILE, OWN, page, readRoot, root, SPOON_INFO, spoonFile, spoonRecipes, TABLE } from './discover-fixtures.ts';
import * as appRules from '../src/modules/meals/lib/rules.ts';
import * as appMeasure from '../src/modules/meals/lib/measure.ts';
import { checkDraft, COOKED, emptyDraft, type Draft } from '../src/modules/meals/lib/draft.ts';
import { macrosIn, makeLineIn, nameOf, proteinsIn, swapsIn, type Line } from '../src/modules/meals/lib/foodtable.ts';
import { ingredientLines, NO_FILTERS, visible, type Query } from '../src/modules/meals/lib/library.ts';
import { emptyMine, exportText, importText, loadMine, MINE_KEY, removeMine, upsertMine, validMine, type MyRecipe } from '../src/modules/meals/lib/mine.ts';
import { looksPt, matchFood, parseLine } from '../src/modules/meals/lib/parse.ts';
import { enName, ptName } from '../src/modules/meals/lib/ptname.ts';
import { ingText } from '../src/modules/meals/lib/qty.ts';
import { decode, findRecipe, minutes, pageDraft, servingsOf } from '../src/modules/meals/lib/schema.ts';
import { EXCLUDE, fetchInfo, FREE_POINTS, hasIngredients, infoUrl, loadCache, NO_QUERY, nextQuota, putCache, quotaLimit, quotaToday, search, searchCost, searchUrl, spoonDraft, SPOON_CACHE_KEY, SPOON_KEY, utcDay, type Http } from '../src/modules/meals/lib/spoon.ts';
import { PT_MEALS } from '../src/i18n/pt-meals.ts';
import type { Library } from '../src/modules/meals/lib/types.ts';

const read = readRoot;
const LIB: Library = JSON.parse(read('src/modules/meals/data/recipes.json'));
const SRC = loadSources();

let passed = 0;
const failures: string[] = [];
async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (e) {
    failures.push(name);
    console.log(`  FAIL ${name}\n       ${((e as Error).stack || String(e)).split('\n').slice(0, 7).join('\n       ')}`);
  }
}
const one = (text: string, extra: Partial<Draft> = {}) => {
  const { items, ...rest } = extra;
  return checkDraft(TABLE, { ...emptyDraft('en'), name: { en: 'Test', pt: '' }, ...rest, items: [{ text }, ...(items ?? [])] });
};
const lineOf = (text: string) => one(text, { items: [{ text: '2 eggs' }] }).lines[0];
const strip = ({ name: _n, measure: _m, ...l }: Line) => l;

// ================================================================ 1. the device = the build
console.log('The rules, the parser and the table on the device');
await test('The rules and the measure parser are the app’s own code; the build uses them (one copy)', () => {
  for (const k of ['judge', 'dairyKind', 'whiteCarb', 'meatKind', 'proteinOf', 'friesPotatoes'] as const) assert.equal(buildRules[k], appRules[k], k);
  for (const k of ['parseMeasure', 'grams', 'usdaWeights'] as const) assert.equal(buildMeasure[k], appMeasure[k], k);
  assert.ok(read('scripts/recipes/build.ts').includes('makeLineIn(tableFor(src)'), 'build.ts runs the shared line maths');
  assert.ok(read('scripts/recipes/foods.ts').includes('foodForIn(FOODS'), 'foods.ts runs the shared matcher');
});
await test('data/foods.json is exactly what build.ts writes from the committed snapshot (no outside calls at app build time)', () => {
  assert.deepEqual(FOODS_FILE, foodsFile(SRC));
  assert.ok(FOODS_FILE.foods.length >= 210, `${FOODS_FILE.foods.length} foods`);
  for (const k of Object.keys(LIB.foods)) assert.deepEqual(nameOf(TABLE.food[k]), LIB.foods[k], `${k}: the same names as the library`);
  assert.ok(read('src/modules/meals/lib/foodsload.ts').includes("import('../data/foods.json')"), 'the app loads the table from data/');
  const app = readFileSync(join(root, '../.github/workflows/recomp-hub.yml'), 'utf8');
  assert.ok(!/fetch\.ts|themealdb|openfoodfacts|fdc\.nal|spoonacular/i.test(app), 'the app build calls no recipe or nutrition source');
});
await test('Every library recipe comes out the same through the device’s code and table: lines, grams, nutrition, proteins, swaps', () => {
  const meals = new Map(loadMeals().map((m) => [m.id, m]));
  let n = 0;
  for (const c of CURATED) {
    const m = meals.get(c.id)!;
    const v = appRules.judge(m);
    const lines: Line[] = [];
    m.ingredients.forEach((i, idx) => {
      const fix = c.fix?.[idx];
      if (fix?.drop) return;
      const l = makeLineIn(TABLE, i.name, i.measure, v, fix);
      assert.ok(!('error' in l), `${c.id}: ${'error' in l ? l.error : ''}`);
      lines.push(l as Line);
    });
    for (const a of c.add || []) {
      const { food, q, u, ...rest } = a;
      const l = makeLineIn(TABLE, TABLE.food[food]?.aliases[0] || food, '', null, { food, q, u, ...rest });
      assert.ok(!('error' in l));
      lines.push({ ...(l as Line), name: '' });
    }
    const r = LIB.recipes.find((x) => x.id === `mdb-${c.id}`)!;
    assert.deepEqual(lines.map(strip), r.ing, `${c.id} lines`);
    const { kcalCalc: _k, ...mac } = macrosIn(TABLE, lines, c.serves);
    assert.deepEqual(mac, r.m, `${c.id} nutrition`);
    assert.deepEqual(proteinsIn(TABLE, lines, c.serves), r.protein, `${c.id} proteins`);
    const swaps = swapsIn(TABLE, v, lines);
    for (const s of c.swaps || []) if (!swaps.some((x) => x.rule === s.rule && x.to === s.to)) swaps.push(s);
    assert.deepEqual(swaps, r.swaps, `${c.id} swaps`);
    n++;
  }
  assert.equal(n, LIB.recipes.filter((r) => r.src === 'mealdb').length);
});

// ================================================================ 2. typed lines
console.log('Lines typed in English or Portuguese');
await test('Portuguese lines: food, amount, unit, prep and grams ("2 cebolas picadas", "sal q.b.", "sumo de 1 limão", "1 molho de salsa"…)', () => {
  const cases: [string, string, string, number | null, number, string[]?][] = [
    ['2 cebolas picadas', 'onion', 'piece', 2, 300, ['chopped']],
    ['1 colher de sopa de azeite', 'olive-oil', 'tbsp', 1, 13.5],
    ['sal q.b.', 'salt', 'taste', null, 0],
    ['400 g de grão-de-bico cozido', 'chickpeas', 'g', 400, 400],
    ['2 dentes de alho picados', 'garlic', 'piece', 2, 6, ['chopped']],
    ['1 molho de salsa', 'parsley', 'bunch', 1, 30],
    ['2 colheres de sopa de molho de soja', 'soy-sauce', 'tbsp', 2, 32],
    ['4 ovos', 'egg', 'piece', 4, 220],
    ['1,5 kg de batatas', 'potato', 'g', 1500, 1500],
    ['meia cebola', 'onion', 'piece', 0.5, 75],
    ['150 g de queijo fresco magro', 'queijo-fresco-light', 'g', 150, 150],
    ['80 g de cogumelos laminados', 'mushrooms', 'g', 80, 80, ['sliced']],
  ];
  for (const [text, f, u, q, g, prep] of cases) {
    const l = lineOf(text);
    assert.ok(l.line, `${text}: not read`);
    assert.equal(l.line!.f, f, text);
    assert.equal(l.line!.u, u, text);
    assert.equal(l.line!.q, q, text);
    assert.ok(Math.abs(l.line!.g - g) < 1.5, `${text}: ${l.line!.g} g`);
    if (prep) assert.deepEqual(l.line!.prep, prep, text);
  }
  const lemon = lineOf('sumo de 1 limão').line!;
  assert.equal(lemon.part, 'juice');
  assert.equal(ingText(lemon, nameOf(TABLE.food.lemon), 'pt'), 'sumo de 1 limão');
  assert.equal(ingText(lineOf('2 cebolas picadas').line!, nameOf(TABLE.food.onion), 'pt'), '2 cebolas, picadas');
  assert.equal(ingText(lineOf('2 cebolas picadas').line!, nameOf(TABLE.food.onion), 'en'), '2 onions, chopped');
});
await test('English lines, including Spoonacular’s ("1 ½ cups milk", "400g can chickpeas, drained", "1 tsp coriander", "8 oz spaghetti"…)', () => {
  const cases: [string, string, string, number | null, number][] = [
    ['1 large onion, finely chopped', 'onion', 'piece', 1, 200],
    ['3 garlic cloves, crushed', 'garlic', 'piece', 3, 9],
    ['400g can chickpeas, drained', 'chickpeas', 'g', 240, 240],
    ['juice of 1 lemon', 'lemon', 'piece', 1, 45],
    ['2 tbsp extra virgin olive oil', 'olive-oil', 'tbsp', 2, 27],
    ['1 tsp coriander', 'coriander-ground', 'tsp', 1, 1.8],
    ['1 tsp ground coriander', 'coriander-ground', 'tsp', 1, 1.8],
    ['Salt and pepper to taste', 'salt', 'taste', null, 0],
    ['1 lb ground turkey', 'turkey-mince', 'g', 453.6, 453.6],
  ];
  for (const [text, f, u, q, g] of cases) {
    const l = lineOf(text).line!;
    assert.ok(l, `${text}: not read`);
    assert.equal(l.f, f, text);
    assert.equal(l.u, u, text);
    assert.equal(l.q, q, text);
    assert.ok(Math.abs(l.g - g) < 1.5, `${text}: ${l.g} g`);
  }
  assert.equal(lineOf('400g can chickpeas, drained').line!.cans, 1, 'a can is one drained can');
  assert.equal(lineOf('400 g de grão-de-bico cozido').line!.cans, undefined, 'typed grams mean grams');
  // the rules swap them as in the library
  const milk = lineOf('1 ½ cups milk').line!;
  assert.deepEqual([milk.f, milk.u, milk.swap?.rule], ['soy-drink', 'ml', 'dairy']);
  assert.ok(milk.q! > 350 && milk.q! < 370, `${milk.q} ml for 1½ cups`);
  const spag = lineOf('8 oz spaghetti').line!;
  assert.deepEqual([spag.f, spag.swap?.rule, spag.prep], ['courgette-noodles', 'white-carbs', ['spiralised']]);
  const natas = lineOf('200 ml de natas').line!;
  assert.deepEqual([natas.f, natas.u, natas.q], ['soy-cream', 'ml', 200]);
  // cooked grains are counted as the dry weight the table holds
  const rice = lineOf('2 cups cooked basmati rice').line!;
  assert.equal(rice.f, 'brown-rice');
  assert.ok(Math.abs(rice.g - Math.round((370 / COOKED['brown-rice']) * 10) / 10) < 1, `${rice.g}`);
});
await test('The matcher: the line’s language decides a tie (salsa is parsley in Portuguese, a tomato salsa in English); longest name wins', () => {
  assert.equal(matchFood(TABLE, '1 molho de salsa')?.key, 'parsley');
  assert.equal(matchFood(TABLE, '2 tbsp salsa')?.key, 'salsa');
  assert.equal(matchFood(TABLE, '1 red onion')?.key, 'red-onion');
  assert.equal(matchFood(TABLE, '1 lata de atum')?.key, 'tuna-canned');
  assert.equal(matchFood(TABLE, '1 red lentil soup')?.key, 'red-lentils', 'singular of the table’s plural');
  assert.ok(looksPt('2 cebolas picadas') && !looksPt('2 onions, chopped'));
  const p = parseLine(TABLE, '500 g de carne de vaca');
  assert.deepEqual([p.food, p.name], [null, 'beef'], 'no food, glossed to English for the rules');
});

// ================================================================ 3. your own recipes
console.log('Your own recipes: the live rules check');
await test('A recipe typed in Portuguese: fits, the cream is swapped, every line reads in both languages, a fish the table lacks is listed as not counted', () => {
  const d: Draft = { ...emptyDraft('pt'), name: { en: '', pt: 'Caril de grão com espinafres' }, serves: 4, time: 35, cuisine: 'indian', items: ['2 cebolas picadas', '3 dentes de alho', '800 g de grão-de-bico cozido', '200 g de espinafres', '200 ml de natas', 'sal q.b.', '300 g de dourada'].map((text) => ({ text })), steps: ['Refogar.', 'Juntar o resto.'], stepsLang: 'pt' };
  const c = checkDraft(TABLE, d);
  assert.ok(c.ok, JSON.stringify(c.reasons));
  assert.deepEqual(c.swaps, [{ from: 'double-cream', to: 'soy-cream', rule: 'dairy' }]);
  assert.deepEqual(c.recipe.uncounted, ['300 g de dourada']);
  assert.equal(c.recipe.name.pt, 'Caril de grão com espinafres');
  assert.ok(/curry/i.test(c.recipe.name.en) && /chickpea/i.test(c.recipe.name.en), c.recipe.name.en);
  assert.ok(c.recipe.tags.includes('curry'));
  assert.deepEqual(c.recipe.protein, ['pulses']);
  const en = ingredientLines({ foods: c.foods }, c.recipe, 'en');
  const pt = ingredientLines({ foods: c.foods }, c.recipe, 'pt');
  assert.equal(en[4], '200 ml light soy cooking cream');
  assert.equal(pt[4], '200 ml de natas de soja light');
  assert.equal(en[6], '300 g de dourada', 'a line the table doesn’t know is shown as written');
  // pick the food by hand: now it counts
  const picked = checkDraft(TABLE, { ...d, items: d.items.map((i) => (i.text === '300 g de dourada' ? { ...i, food: 'sea-bass' } : i)) });
  assert.equal(picked.recipe.uncounted, undefined);
  assert.ok(picked.m.p > c.m.p);
  assert.ok(picked.recipe.protein.includes('fish'));
});
await test('Every reason a recipe can’t fit: red meat, no plan protein, too long, a dessert, a filled pasta; the form needs a name and a known ingredient', () => {
  const keys = (c: ReturnType<typeof one>) => c.reasons.map((r) => r.key);
  assert.ok(keys(one('500 g de carne de vaca')).includes('{0}: red meat is outside your plan'));
  assert.ok(keys(one('500 g pork shoulder')).includes('{0}: red meat is outside your plan'));
  assert.ok(keys(one('200 g lettuce')).includes('No protein from your plan (fish, seafood, chicken or turkey, eggs, pulses)'));
  assert.ok(keys(one('4 eggs', { time: 60 })).includes('Takes {0} min: your rules say {1} min or less'));
  assert.ok(keys(one('4 eggs', { notMeal: true })).includes('A dessert, drink or sauce: the library holds meals'));
  assert.ok(keys(one('250 g ravioli')).includes('{0}: filled pasta can’t be swapped'));
  assert.ok(keys(one('1 sheet puff pastry', { items: [{ text: '4 eggs' }] })).includes('{0}: pastry made with butter has no light swap'));
  const blank = checkDraft(TABLE, emptyDraft('en'));
  assert.ok(!blank.ok && blank.reasons.some((r) => r.key === 'Give it a name') && blank.reasons.some((r) => r.key === 'Add at least one ingredient the table knows'));
  // the reason names the line as you wrote it
  assert.deepEqual(one('500 g de carne de vaca').reasons.find((r) => r.rule === 'protein')!.vars, ['500 g de carne de vaca']);
  // fried potatoes in the method become boiled or baked (the rule, in Portuguese too)
  const fries = one('500 g batatas', { items: [{ text: '2 ovos' }], steps: ['Fritar as batatas em óleo.'], stepsLang: 'pt' });
  assert.ok(fries.ok && fries.swaps.some((s) => s.rule === 'potato'));
  assert.ok(one('500 g de batatas fritas', { items: [{ text: '2 ovos' }] }).swaps.some((s) => s.rule === 'potato'), 'chips in the list');
});
await test('Light cheeses, soy cream and the swaps’ own foods are never swapped into themselves', () => {
  for (const t of ['150 g cottage cheese', '100 g light mozzarella', '2 tbsp grated light cheese', '200 ml light soy cooking cream', '150 g de queijo fresco magro']) {
    const c = one(t, { items: [{ text: '2 eggs' }] });
    assert.ok(c.ok, `${t}: ${JSON.stringify(c.reasons)}`);
    assert.deepEqual(c.swaps, [], t);
  }
});
await test('Names in the other language, worked out on the device (dish first in Portuguese)', () => {
  const cases: [string, string][] = [
    ['Chicken Curry', 'Caril de frango'],
    ['Red Lentil Soup', 'Sopa de lentilhas vermelhas'],
    ['Grilled Salmon with Lemon', 'Salmão grelhado com limão'],
    ['Turkey Chili', 'Chili de peru'],
    ['Chickpea & spinach curry', 'Caril de grão-de-bico e espinafres'],
    ['Creamy Garlic Shrimp Pasta', 'Massa de camarão e alho cremosa'],
  ];
  for (const [en, pt] of cases) assert.equal(ptName(TABLE, en), pt, en);
  assert.equal(enName(TABLE, 'Caril de grão com espinafres'), 'Chickpea Curry with Spinach');
  assert.equal(ptName(TABLE, ''), '');
});

// ================================================================ 4. Spoonacular
console.log('Discover (Spoonacular), from saved answers');
interface Call {
  url: string;
  headers: Record<string, string>;
}
function mockHttp(answers: Record<string, { status?: number; headers?: Record<string, string>; text: string } | 'throw'>): Http & { calls: Call[] } {
  const calls: Call[] = [];
  const f = (async (url: string, opts: { headers: Record<string, string> }) => {
    calls.push({ url, headers: opts.headers });
    const key = Object.keys(answers).find((k) => url.includes(k));
    const a = key ? answers[key] : undefined;
    if (!a) return { status: 404, headers: {}, text: '' };
    if (a === 'throw') throw new Error('offline');
    return { status: a.status ?? 200, headers: a.headers ?? {}, text: a.text };
  }) as Http & { calls: Call[] };
  f.calls = calls;
  return f;
}
const MAIN = JSON.stringify(spoonFile('search-main'));
await test('The search carries your rules as filters (≤ 45 min, no red meat or unswappable foods, the meal) and the key only in a header', async () => {
  const url = searchUrl({ ...NO_QUERY, protein: 'fish', query: 'grill' });
  const p = new URL(url).searchParams;
  assert.equal(p.get('maxReadyTime'), '45');
  assert.equal(p.get('type'), 'main course');
  assert.equal(p.get('query'), 'grill fish');
  assert.deepEqual(p.get('excludeIngredients')!.split(','), EXCLUDE);
  for (const x of ['beef', 'pork', 'lamb', 'puff pastry', 'ravioli']) assert.ok(EXCLUDE.includes(x), x);
  assert.equal(p.get('addRecipeNutrition'), 'true');
  assert.equal(p.get('fillIngredients'), 'true');
  assert.equal(p.get('instructionsRequired'), 'true');
  assert.ok(!/apikey|api_key/i.test(url), 'no key in the address');
  assert.equal(new URL(searchUrl({ ...NO_QUERY, meal: 'breakfast' })).searchParams.get('type'), 'breakfast');
  const http = mockHttp({ complexSearch: { headers: { 'x-api-quota-used': '3.4', 'x-api-quota-left': '46.6', 'x-api-quota-request': '1.85' }, text: MAIN } });
  const out = await search(http, ' my-key ', { ...NO_QUERY, protein: 'fish' }, {}, null);
  assert.ok(out.ok && !out.cached && out.results.length === 5 && out.total === 12);
  assert.equal(http.calls[0].headers['x-api-key'], 'my-key');
  assert.deepEqual([out.quota.used, out.quota.left, out.quota.est], [3.4, 46.6, undefined]);
  assert.equal(quotaLimit(out.quota), 50);
});
await test('The cache: the same search never costs twice (no request at all), and only the newest 30 searches are kept, trimmed', async () => {
  const http = mockHttp({ complexSearch: { headers: { 'x-api-quota-used': '1.9', 'x-api-quota-left': '48.1' }, text: MAIN } });
  const q = { ...NO_QUERY, protein: 'fish' as const };
  const first = await search(http, 'k', q, {}, null);
  const again = await search(http, 'k', q, first.cache, first.quota);
  assert.equal(http.calls.length, 1, 'answered from the cache');
  assert.ok(again.cached && again.results.length === first.results.length);
  assert.deepEqual(again.results.map((r) => r.id), first.results.map((r) => r.id));
  // offline, a saved search still opens; without a key too
  const off = await search(mockHttp({ complexSearch: 'throw' }), '', q, first.cache, null);
  assert.ok(off.ok && off.cached);
  // trimmed to what Discover uses, and at most 30 searches
  const r = first.cache[searchUrl(q)].results[0];
  assert.equal((r as unknown as Record<string, unknown>).summary, undefined);
  assert.ok(r.missedIngredients?.length && r.nutrition?.nutrients?.length);
  let c = first.cache;
  for (let i = 0; i < 40; i++) c = putCache(c, `u${i}`, { results: [] }, 1000 + i);
  assert.equal(Object.keys(c).length, 30);
  assert.ok(c.u39 && !c.u0);
  assert.deepEqual(loadCache('not json'), {});
});
await test('The quota meter: Spoonacular’s own count, an estimate when no headers come, a fresh day at 00:00 UTC; errors (no key, bad key, used up, offline)', async () => {
  const t0 = Date.parse('2026-11-16T22:00:00Z');
  const est = nextQuota(null, {}, searchCost(10), t0);
  assert.deepEqual([est.used, est.left, est.est, est.day], [1.85, null, true, '2026-11-16']);
  assert.equal(quotaLimit(est), FREE_POINTS);
  assert.equal(nextQuota(est, {}, 1.85, t0).used, 3.7);
  assert.equal(quotaToday(est, Date.parse('2026-11-17T00:01:00Z')).used, 0, 'a new UTC day');
  assert.equal(utcDay(t0), '2026-11-16');
  const q = { ...NO_QUERY, query: 'cod' };
  const nokey = mockHttp({});
  assert.equal((await search(nokey, '', q, {}, null)).error, 'no-key');
  assert.equal(nokey.calls.length, 0, 'nothing is sent without a key');
  assert.equal((await search(mockHttp({ complexSearch: { status: 401, text: '{}' } }), 'k', q, {}, null)).error, 'bad-key');
  const used = await search(mockHttp({ complexSearch: { status: 402, headers: { 'x-api-quota-used': '50.2' }, text: '{}' } }), 'k', q, {}, null);
  assert.deepEqual([used.error, used.quota.left], ['quota', 0]);
  assert.equal((await search(mockHttp({ complexSearch: 'throw' }), 'k', q, {}, null)).error, 'offline');
  assert.equal((await search(mockHttp({ complexSearch: { text: 'not json' } }), 'k', q, {}, null)).error, 'failed');
});
await test('Every saved answer through your rules and our nutrition (Spoonacular’s numbers kept alongside)', () => {
  const by = new Map(spoonRecipes().map((r) => [r.id, checkDraft(TABLE, spoonDraft(r))]));
  const c = (id: number) => by.get(id)!;
  // fits as written; the dill the table lacks is counted with Spoonacular's own numbers
  assert.ok(c(640001).ok && !c(640001).swaps.length);
  assert.ok(c(640001).lines.find((l) => /dill/.test(l.text))!.fromSrc);
  assert.equal(c(640001).recipe.uncounted, undefined);
  assert.deepEqual(c(640001).recipe.srcM, { kcal: 455, p: 38, c: 24, f: 20, fib: 6, sat: 3.4 });
  assert.deepEqual(c(640001).recipe.protein, ['fish']);
  // the rules' swaps, as in the library
  assert.deepEqual(c(640002).swaps.map((s) => `${s.from}→${s.to}`).sort(), ['butter→olive-oil', 'double-cream→soy-cream', 'parmesan→grated-light-cheese', 'pasta→courgette-noodles']);
  assert.ok(c(640002).m.kcal < c(640002).recipe.srcM!.kcal!, 'lighter after the swaps');
  assert.deepEqual(c(640101).swaps.map((s) => s.to).sort(), ['queijo-fresco-light', 'soy-drink']);
  assert.deepEqual(c(640202).swaps.map((s) => s.to).sort(), ['brown-rice', 'soy-cream', 'soy-yoghurt']);
  // can't fit, each with its reason
  assert.equal(c(640003).reasons[0].key, '{0}: red meat is outside your plan');
  assert.equal(c(640004).reasons[0].key, 'Takes {0} min: your rules say {1} min or less');
  assert.equal(c(640005).reasons[0].key, 'A dessert, drink or sauce: the library holds meals');
  assert.equal(c(640102).reasons[0].key, 'No protein from your plan (fish, seafood, chicken or turkey, eggs, pulses)');
  // meals, cuisines, batches, method language, Portuguese name, photo credit
  assert.deepEqual(c(640101).recipe.meal, ['breakfast']);
  assert.equal(c(640202).recipe.cuisine, 'indian');
  assert.equal(c(640001).recipe.cuisine, 'world', '“Mediterranean, European” have no library name');
  assert.ok(c(640201).recipe.tags.includes('batch') && c(640201).recipe.tags.includes('freezes') && c(640203).recipe.tags.includes('batch'));
  assert.equal(c(640201).recipe.stepsLang, 'en');
  assert.equal(c(640201).recipe.name.pt, 'Sopa de lentilhas vermelhas');
  assert.equal(c(640202).recipe.photo?.by, 'Spoonacular · Foodista');
  assert.equal(c(640001).recipe.id, 'sp-640001');
  for (const x of by.values()) for (const k of ['kcal', 'p', 'c', 'f'] as const) assert.ok(Number.isFinite(x.m[k]), `${x.recipe.id} ${k}`);
});
await test('A search answer without its ingredients is fetched in full once (1.1 points), then saved like the others', async () => {
  const bare = spoonFile('search-breakfast').results.find((r) => r.id === 640103)!;
  assert.ok(!hasIngredients(bare));
  const http = mockHttp({ '/recipes/640103/information': { headers: { 'x-api-quota-used': '5', 'x-api-quota-left': '45' }, text: JSON.stringify(SPOON_INFO) } });
  const out = await fetchInfo(http, 'k', 640103, null);
  assert.ok(out.ok && out.recipe && hasIngredients(out.recipe));
  assert.equal(http.calls[0].url, infoUrl(640103));
  assert.equal(http.calls[0].headers['x-api-key'], 'k');
  const c = checkDraft(TABLE, spoonDraft(out.recipe!));
  assert.ok(c.ok);
  assert.deepEqual(c.swaps.map((s) => s.to), ['olive-oil']);
  assert.ok(c.recipe.meal.includes('breakfast'));
});

// ================================================================ 5. a recipe link
console.log('Paste a recipe link (schema.org)');
await test('A Portuguese page (@graph, HowToStep, yield list, ISO times, nutrition): every field, then fits your rules', () => {
  const r = findRecipe(page('receita-bacalhau-com-grao'))!;
  assert.equal(r.name, 'Bacalhau com grão e espinafres');
  assert.deepEqual([r.serves, r.time, r.ingredients.length, r.steps.length, r.cuisine, r.by], [4, 40, 9, 4, 'Portuguesa', 'Cozinha do Dia']);
  assert.equal(r.image, 'https://www.cozinha-do-dia.pt/img/bacalhau-grao-1x1.jpg');
  assert.deepEqual(r.nutrition, { kcal: 420, p: 38, c: 30, f: 16, fib: 9, sat: undefined });
  const d = pageDraft(r, 'https://www.cozinha-do-dia.pt/bacalhau');
  assert.deepEqual([d.name.pt, d.name.en, d.stepsLang, d.cuisine, d.credit], ['Bacalhau com grão e espinafres', '', 'pt', 'portuguese', 'Cozinha do Dia']);
  assert.deepEqual(d.srcM, { kcal: 420, p: 38, c: 21, f: 16, fib: 9 });
  const c = checkDraft(TABLE, d);
  assert.ok(c.ok, JSON.stringify(c.reasons));
  assert.ok(c.lines.every((l) => l.counted), c.lines.filter((l) => !l.counted).map((l) => l.text).join());
  assert.deepEqual(c.recipe.protein.sort(), ['fish', 'pulses']);
  assert.ok(/salt cod/i.test(c.recipe.name.en), c.recipe.name.en);
});
await test('An English page (Recipe as a list type, HowToSection, prep + cook times, entities): read and checked (yogurt swapped)', () => {
  const r = findRecipe(page('chickpea-spinach-curry'))!;
  assert.deepEqual([r.name, r.serves, r.time, r.ingredients.length, r.steps.length], ['Chickpea & spinach curry', 4, 35, 12, 4]);
  assert.equal(r.image, 'https://goodfoodtoday.example/img/chickpea-curry.jpg');
  const c = checkDraft(TABLE, pageDraft(r, 'https://goodfoodtoday.example/c'));
  assert.ok(c.ok);
  assert.deepEqual(c.swaps.map((s) => s.to), ['soy-yoghurt']);
  assert.equal(c.recipe.cuisine, 'indian');
  assert.equal(c.recipe.link, 'https://goodfoodtoday.example/c');
  assert.equal(findRecipe(page('no-recipe')), null);
  assert.equal(findRecipe('<html></html>'), null);
  assert.deepEqual([minutes('PT1H10M'), minutes('PT45M'), minutes('P0DT0H30M'), minutes('soon')], [70, 45, 30, null]);
  assert.deepEqual([servingsOf('Serves 4-6'), servingsOf(['6', '6 servings']), servingsOf(2), servingsOf('a few')], [4, 6, 2, null]);
  assert.equal(decode('Fish &amp; chips &#8211; &frac12; portion'), 'Fish & chips – ½ portion');
});

// ================================================================ 6. on this device only
console.log('On this device only');
const EX = extraRecipes();
const asMine = (i: number): MyRecipe => ({ r: EX.checked[i].recipe, foods: EX.checked[i].foods, draft: { ...emptyDraft('en'), items: [] }, added: 1000 + i, updated: 1000 + i });
await test('Save, edit and delete; Export writes only your recipes; Import adds new ones and the newer copy wins', () => {
  let d = emptyMine();
  d = upsertMine(d, asMine(0));
  d = upsertMine(d, asMine(1));
  assert.equal(d.recipes.length, 2);
  const edited = { ...asMine(0), r: { ...asMine(0).r, name: { en: 'Edited', pt: 'Editada' } }, updated: 5000, added: 9999 };
  d = upsertMine(d, edited);
  assert.equal(d.recipes.length, 2);
  assert.equal(d.recipes[0].r.name.en, 'Edited');
  assert.equal(d.recipes[0].added, 1000, 'an edit keeps when it was added');
  const file = exportText(d, Date.parse('2026-11-16T12:00:00Z'));
  assert.ok(file.includes('"kind": "recomp-hub-recipes"'));
  assert.ok(!/x-api-key|spoon\.cache|recomphub\.meals\.spoon/.test(file), 'no key, no settings in the file');
  const other = upsertMine(emptyMine(), { ...asMine(0), updated: 100 });
  const imp = importText(other, file);
  assert.deepEqual([imp.bad, imp.added, imp.updated, imp.kept], [false, 1, 1, 0]);
  assert.equal(imp.data.recipes.find((x) => x.r.id === asMine(0).r.id)!.r.name.en, 'Edited');
  assert.deepEqual([importText(imp.data, file).added, importText(imp.data, file).updated, importText(imp.data, file).kept], [0, 0, 2], 'importing twice changes nothing');
  assert.ok(importText(d, '{"kind":"something-else","recipes":[]}').bad && importText(d, 'nope').bad);
  d = removeMine(d, asMine(1).r.id);
  assert.deepEqual(d.recipes.map((x) => x.r.id), [asMine(0).r.id]);
  assert.deepEqual(loadMine(JSON.stringify(d)), d);
  assert.deepEqual(loadMine('garbage'), emptyMine());
  assert.ok(!validMine({ r: { ...asMine(0).r, id: 'mdb-1' }, foods: {}, draft: { items: [] }, added: 1, updated: 1 }), 'only own- and sp- recipes');
});
await test('The key and your recipes stay on the device: their own storage keys, never in a Gist, a sync or an export', () => {
  assert.equal(MINE_KEY, 'recomphub.meals.mine');
  assert.equal(SPOON_KEY, 'recomphub.meals.spoon');
  assert.equal(SPOON_CACHE_KEY, 'recomphub.meals.spoon.cache');
  const files = ['src/modules/meals/lib/discover.svelte.ts', 'src/modules/meals/lib/mine.svelte.ts', 'src/modules/meals/lib/spoon.ts', 'src/modules/meals/lib/mine.ts', 'src/modules/meals/ui/MealsSettings.svelte', 'src/modules/meals/ui/views/Discover.svelte', 'src/modules/meals/ui/views/Mine.svelte', 'src/modules/meals/ui/views/Edit.svelte', 'src/modules/meals/ui/views/Link.svelte'];
  for (const f of files) {
    const code = read(f).replace(/\/\/.*$/gm, '');
    assert.ok(!/from '[^']*(?:gist|github|syncrun|guard|syncplan|sync\.svelte)[^']*'/i.test(code) && !/api\.github|lucidfield-sync/i.test(code), `${f} reaches sync`);
  }
  const disc = read('src/modules/meals/lib/discover.svelte.ts');
  assert.ok(disc.includes('localStorage.setItem(SPOON_KEY'), 'the key is kept in the app’s own storage');
  assert.ok(!read('src/modules/meals/lib/mine.ts').includes('SPOON_KEY'), 'exports never read the key');
  assert.ok(read('src/modules/meals/lib/spoon.ts').includes("'x-api-key': key.trim()"), 'sent to Spoonacular in a header');
  assert.ok(!read('src/lib/syncrun.ts').includes('meals'), 'nothing of Meals syncs');
});

// ================================================================ 7. in the library everywhere
console.log('In the library everywhere');
const MERGED: Library = { ...LIB, foods: { ...EX.foods, ...LIB.foods }, recipes: [...LIB.recipes, ...EX.recipes] };
const Q = (o: Partial<Query> = {}): Query => ({ scope: 'library', query: '', filters: { ...NO_FILTERS }, sort: 'name', lang: 'en', favs: [], ...o });
await test('Saved recipes join the library: found by either language, the source filter and Your recipes list them, favourites work', () => {
  assert.ok(EX.recipes.length >= 12, `${EX.recipes.length} fitted`);
  const ids = (q: Partial<Query>) => visible(MERGED, Q(q)).map((r) => r.id);
  assert.ok(ids({ query: 'bacalhau grao', lang: 'pt' }).includes('own-test-bacalhau'));
  assert.ok(ids({ query: 'lentilhas vermelhas', lang: 'pt' }).includes('sp-640201'), 'a Discover recipe by its Portuguese name');
  assert.ok(ids({ query: 'omelete claras' }).includes('own-test-omelete'));
  assert.deepEqual(new Set(visible(MERGED, Q({ filters: { ...NO_FILTERS, src: 'spoon' } })).map((r) => r.src)), new Set(['spoon']));
  assert.deepEqual(new Set(visible(MERGED, Q({ filters: { ...NO_FILTERS, src: 'own' } })).map((r) => r.src)), new Set(['own']));
  assert.equal(visible(MERGED, Q({ scope: 'mine' })).length, EX.recipes.length);
  assert.equal(visible(MERGED, Q()).length, MERGED.recipes.length);
  assert.deepEqual(visible(MERGED, Q({ scope: 'favs', favs: ['sp-640201'] })).map((r) => r.id), ['sp-640201']);
  assert.equal(visible(LIB, Q({ filters: { ...NO_FILTERS, src: 'mealdb' } })).length, LIB.recipes.filter((r) => r.src === 'mealdb').length);
});
await test('Their ingredient lines read in both languages with the same numbers, at any servings; lines the table lacks are shown as written', () => {
  const nums = (s: string) => (s.match(/\d+(?:[.,]\d+)?|[¼½¾⅓⅔]/g) || []).map((x) => x.replace(',', '.')).join(' ');
  for (const r of EX.recipes) for (const k of [1, 0.5, 2]) {
    const en = ingredientLines(MERGED, r, 'en', r.serves * k);
    const pt = ingredientLines(MERGED, r, 'pt', r.serves * k);
    assert.equal(en.length, pt.length);
    en.forEach((l, i) => {
      assert.ok(!/undefined|NaN|null/.test(l + pt[i]), `${r.id}: ${l}`);
      if (!r.ing![i].raw) assert.equal(nums(pt[i]), nums(l), `${r.id} ×${k}: "${l}" / "${pt[i]}"`);
    });
  }
  const salmon = EX.recipes.find((r) => r.id === 'sp-640001')!;
  assert.equal(ingredientLines(MERGED, salmon, 'pt').find((l) => /dill/.test(l)), '2 tablespoons fresh dill, chopped');
});
await test('Your own recipes from the form go straight into the plan’s shapes: portable boxes, quick breakfasts, batches', () => {
  const o = (id: string) => EX.recipes.find((r) => r.id === id)!;
  assert.ok(o('own-test-omelete').tags.includes('portable') && o('own-test-omelete').tags.includes('quick') && o('own-test-omelete').meal.includes('breakfast'));
  assert.ok(o('own-test-salada').tags.includes('night-shift'));
  assert.ok(o('own-test-frango').tags.includes('batch') && o('own-test-frango').tags.includes('oven'));
  assert.deepEqual(o('own-test-omelete').protein, ['eggs']);
  assert.equal(OWN.length, 3);
});

// ================================================================ 8. screens, languages, workflows
console.log('Screens, languages and workflows');
await test('Meals has the Your recipes and Discover chips; Settings › Meals holds the one setup (the key) with a one-line how-to', () => {
  const sub = read('src/ui/SubNav.svelte');
  assert.ok(sub.includes("['mine', 'Your recipes'") && sub.includes("['discover', 'Discover'"));
  const m = read('src/modules/meals/Meals.svelte');
  for (const v of ['<Mine />', '<Discover />', '<Edit />', '<Link />']) assert.ok(m.includes(v), v);
  assert.ok(read('src/ui/views/Settings.svelte').includes('<MealsSettings />'));
  const ms = read('src/modules/meals/ui/MealsSettings.svelte');
  assert.ok(ms.includes('SPOON_CONSOLE') && ms.includes("type={show ? 'text' : 'password'}"));
  for (const v of ['Discover', 'Mine', 'Edit', 'Link']) assert.ok(read(`src/modules/meals/ui/views/${v}.svelte`).includes("import PageHead from '../PageHead.svelte'"), `${v} uses the hub's header`);
  const rv = read('src/modules/meals/ui/views/RecipeView.svelte');
  assert.ok(rv.includes('r.srcM') && rv.includes('sourceName(r.src') && rv.includes('week.recipeChanged(id, true)'), 'the source, its numbers, delete fits the weeks again');
  assert.ok(read('src/modules/meals/lib/data.ts').includes("from './lib.svelte'"), 'the library everywhere includes yours');
});
await test('English and Portuguese: every new phrase has its Portuguese (and the reasons the check gives)', () => {
  const draft = read('src/modules/meals/lib/draft.ts');
  const keys = [...draft.matchAll(/\bPh\('((?:\\.|[^'\\])*)'\)/g)].map((m) => m[1]);
  assert.ok(keys.length >= 10);
  for (const k of keys) assert.ok(PT_MEALS[k] && PT_MEALS[k] !== k, k);
  for (const x of [...spoonRecipes().map((r) => checkDraft(TABLE, spoonDraft(r))), one('500 g de carne de vaca'), one('4 eggs', { time: 90 })]) for (const r of x.reasons) assert.ok(PT_MEALS[r.key], r.key);
  // the placeholders match between the languages
  for (const [en, pt] of Object.entries(PT_MEALS)) assert.deepEqual((pt.match(/\{\d\}/g) || []).sort(), (en.match(/\{\d\}/g) || []).sort(), en);
});
await test('The workflows: the Phase 6 tests run in CI, the refresh workflow commits foods.json, no upload-artifact without retention-days: 1', () => {
  assert.ok(read('package.json').includes('scripts/discover.test.ts'));
  const wf = readFileSync(join(root, '../.github/workflows/recomp-hub-recipes.yml'), 'utf8');
  assert.ok(wf.includes('src/modules/meals/data'), 'data/ (recipes.json and foods.json) is committed by the refresh');
  const dir = join(root, '../.github/workflows');
  for (const f of readdirSync(dir).filter((n) => /^recomp-hub/.test(n) && statSync(join(dir, n)).isFile())) {
    const t = readFileSync(join(dir, f), 'utf8');
    for (const m of t.matchAll(/uses:\s*actions\/upload-artifact[\s\S]*?(?=\n\s*- |\n\S|$)/g)) assert.match(m[0], /retention-days:\s*1\b/, f);
  }
});

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
