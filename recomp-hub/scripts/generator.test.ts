// Meal generator tests (Phase 5), run in CI before every build:
//  1. Plan v7's building blocks: every number is the plan's (the menu's meals, section 02's late-box
//     table, a meal minus its recipe), every food passes the food rules, the 19 recipes' lines.
//  2. Seeded weeks over random targets (the plan's own calculator) and random rosters (ShiftClock's
//     own engine) and random ratings, favourites and themes: every day within ±5 % of the kcal
//     target and on its protein, soup before every lunch, no dish twice a week (batches aside),
//     batches never make more than they serve, shift rules (inside a shift: dishes that travel;
//     before a day shift: quick or made ahead; nights: the light box and the small plate), never a
//     1-star dish, portions in ¼ steps, one mystery meal, the same seed gives the same week.
//  3. What counts: ratings, favourites, the variety memory, training days, themes.
//  4. Reroll, lock, swap, update: only what was asked changes, locks always stay.
//  5. The shopping list: hand-worked examples, the plan's 58 items, the rest on the device.
//  6. Ticks in recomp7-shop: accepted by LucidField's own sync.js and recomp-plan.html, every other
//     key byte-identical, every write through the guard (D9's clear included).
//  7. Tea pairing respects the caffeine cut-off; streaks, unlocks and the device-only storage (D3);
//     the screens, English and Portuguese, the workflows.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { device, MockGitHub, page } from './lucidfield.ts';
import { FOOD } from './recipes/foods.ts';
import { checkWrite, type LucidContext } from '../src/lib/guard.ts';
import { summarize } from '../src/lib/daysum.ts';
import { FILE, planRound, runRound, type RoundIO } from '../src/modules/recomp/lib/syncplan.ts';
import { calc, mealDayFrom, mealTimes } from '../src/modules/recomp/lib/plan.ts';
import { MENU, RECIPES, SHOP, SHOP_COUNT } from '../src/modules/recomp/lib/plandata.ts';
import { buildPlan, type EngineInput } from '../src/modules/shiftclock/lib/engine.ts';
import { defaultTypes, DEFAULT_PLAN, type RosterDay } from '../src/modules/shiftclock/lib/models.ts';
import { addDays, at } from '../src/modules/shiftclock/lib/time.ts';
import { BATCH_SERVES, BLOCKS, PLAN_FOODS, SIDES, SOUP_ID, V7_LINES } from '../src/modules/meals/lib/blocks.ts';
import { dayIn, trainOf, type Session } from '../src/modules/meals/lib/dayin.ts';
import { allowed, autoTheme, BAND, candidates, FACTORS, fitsTheme, generateWeek, NIGHT_BOX_MAX, PROT_MIN, signature, slotRole, SMALL_PLATE_MAX, THEMES, weekIds, type DayIn, type GenIn, type HistoryWeek, type Prefs, type WeekOut } from '../src/modules/meals/lib/generator.ts';
import { pairTea } from '../src/modules/meals/lib/pairing.ts';
import { FOOD_ITEM, foodLine, GROUP_STARTS, productNames, SAME_FOOD, sumFood, tickedCount, tickShop, weekShopping } from '../src/modules/meals/lib/shopping.ts';
import { emptyWeeks, loadWeeks, markEaten, newWeek, onPlan, picksOf, prune, rerollDay, rerollSlot, rerollWeek, streak, swapIn, toggleLock, WEEK_KEY } from '../src/modules/meals/lib/weekdata.ts';
import { fitsCaffeine, NIGHT_TEAS, CRAVING_TEAS, type Moment } from '../src/modules/tea/lib/suggest.ts';
import { caffeineFree, teaById } from '../src/modules/tea/lib/teas.ts';
import type { Library } from '../src/modules/meals/lib/types.ts';
import { extraRecipes } from './discover-fixtures.ts';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const LIB: Library = JSON.parse(read('src/modules/meals/data/recipes.json'));
const byId = new Map(LIB.recipes.map((r) => [r.id, r]));
const CANDS = new Map(candidates(LIB.recipes).map((c) => [c.id, c]));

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
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
const m4 = (x: { kcal: number; p: number; c: number; f: number }) => [x.kcal, x.p, x.c, x.f];
const meal = (day: string, slot: string) => MENU.find((d) => d.id === day)!.meals.find((m) => m.slot === slot)!;
const rec = (id: string) => byId.get(id)!.m;
const minus = (a: { kcal: number; p: number; c: number; f: number }, ...bs: { kcal: number; p: number; c: number; f: number }[]) => bs.reduce((x, b) => ({ kcal: x.kcal - b.kcal, p: x.p - b.p, c: x.c - b.c, f: x.f - b.f }), { ...a });
const block = (id: string) => BLOCKS.find((b) => b.id === id)!;

// ================================================================ 1. the plan's building blocks
console.log('Plan v7’s building blocks');
await test('Every snack, late box, extra, side and plate carries the plan’s own numbers', () => {
  const eq = (id: string, want: { kcal: number; p: number; c: number; f: number }, tol = 0) => assert.ok(m4(block(id).m).every((v, i) => near(v, m4(want)[i], tol)), `${id}: ${m4(block(id).m)} vs ${m4(want)}`);
  // the menu's own plates
  eq('b-scramble', meal('thu', 'Breakfast'));
  eq('d-omelette', meal('sun', 'Dinner'));
  eq('sn-cottage-apple', meal('mon', 'Snack'));
  eq('sn-yog-seeds', meal('tue', 'Snack'));
  eq('sn-hummus-orange', meal('wed', 'Snack'));
  eq('sn-yog-walnuts', meal('thu', 'Snack'));
  eq('sn-cottage-kiwi', meal('fri', 'Snack'));
  eq('sn-yog-almonds', meal('sat', 'Snack'));
  eq('sn-hummus-apple', meal('sun', 'Snack'));
  eq('lb-chicken-hummus', meal('mon', 'Late box'));
  eq('lb-turkey-almonds', meal('tue', 'Late box'));
  eq('lb-cheese-tomato', meal('wed', 'Late box'));
  eq('lb-edamame', meal('thu', 'Late box'));
  eq('lb-turkey-peppers', meal('fri', 'Late box'));
  eq('lb-cheese-cucumber', meal('sat', 'Late box'));
  eq('lb-tuna', meal('sun', 'Late box'));
  // a meal minus its recipe
  eq('x-whites', minus(meal('mon', 'Breakfast'), rec('v7-r2')), 0.5);
  eq('x-rye-kiwi', minus(meal('tue', 'Breakfast'), rec('v7-r4'), rec('v7-r4')), 1);
  eq('x-rye-orange', minus(meal('sat', 'Breakfast'), rec('v7-r4'), rec('v7-r4')), 1);
  eq('x-berries', minus(meal('sun', 'Breakfast'), rec('v7-r3')), 1);
  eq('x-orange', minus(meal('mon', 'Lunch'), rec('v7-r5'), rec(SOUP_ID)), 1);
  eq('x-apple', minus(meal('fri', 'Lunch'), rec('v7-r16'), rec(SOUP_ID)), 1);
  eq('sd-rice', minus(meal('wed', 'Lunch'), rec('v7-r7'), rec(SOUP_ID)), 1);
  eq('sd-burger', minus(meal('sat', 'Dinner'), rec('v7-r15')), 1);
  assert.deepEqual(SIDES, { 'v7-r7': 'sd-rice', 'v7-r8': 'sd-rice', 'v7-r15': 'sd-burger' }, 'the recipes the menu serves with a side');
});
await test('The late boxes match section 02’s table (150–250 kcal, protein-first; the frittata slice and soup thermos built from R4 and R1)', () => {
  const html = read('src/modules/recomp/content/en/shifts.html').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const table: Record<string, [number, number]> = {};
  for (const [name, id] of [['Chicken + hummus', 'lb-chicken-hummus'], ['Frittata slice', 'lb-frittata'], ['Turkey + almonds', 'lb-turkey-almonds'], ['Edamame', 'lb-edamame'], ['Tuna + veg', 'lb-tuna'], ['Soup thermos', 'lb-soup-egg']] as const) {
    const m = new RegExp(`${name.replace(/[+]/g, '\\+')} .*? ~(\\d+) · (\\d+) g`).exec(html);
    assert.ok(m, `${name} in the table`);
    table[id] = [Number(m[1]), Number(m[2])];
  }
  for (const [id, [k, p]] of Object.entries(table)) {
    assert.ok(near(block(id).m.kcal, k, 12) && near(block(id).m.p, p, 1.5), `${id} ${block(id).m.kcal}/${block(id).m.p} vs ~${k}/${p}`);
  }
  assert.equal(block('lb-frittata').needs, 'v7-r4');
  assert.equal(block('lb-soup-egg').needs, SOUP_ID);
  for (const b of BLOCKS.filter((x) => x.role === 'late')) assert.ok(b.m.kcal >= 120 && b.m.kcal <= 260, b.id);
});
await test('Every food in the blocks and the 19 Plan v7 recipes’ lines passes the food rules and has English and Portuguese names', () => {
  const FORBIDDEN = new Set(['milk', 'cream', 'sour-cream', 'butter', 'ghee', 'yoghurt', 'hard-cheese', 'soft-cheese', 'feta', 'mozzarella', 'cream-cheese', 'white-rice', 'pasta', 'noodles', 'red-meat', 'mince', 'processed-meat', 'red-stock', 'deep-fry-oil']);
  const foods = new Set<string>();
  for (const b of BLOCKS) for (const it of b.items) if ('f' in it) foods.add(it.f);
  for (const lines of Object.values(V7_LINES)) for (const l of lines) foods.add(l.f);
  for (const f of foods) {
    const name = LIB.foods[f] ?? PLAN_FOODS[f];
    assert.ok(name && name.en[0] && name.pt[0], `${f} has names`);
    const kinds = FOOD[f]?.kind ?? [];
    assert.ok(!kinds.some((k) => FORBIDDEN.has(k)), `${f} breaks a food rule`);
  }
  // the plan's own foods are allowed by the rules: light cheeses (cottage counts, as in Phase 4), soy, fish, poultry, eggs, pulses, veg
  assert.ok(!Object.keys(PLAN_FOODS).some((f) => /milk|butter|cream|feta|white-rice|pasta|beef|pork|lamb/.test(f)));
  assert.deepEqual(Object.keys(V7_LINES).sort(), RECIPES.map((r) => `v7-${r.id}`).sort(), 'every Plan v7 recipe has its lines');
});
await test('The Plan v7 lines say what the recipe book says (spot checks, every recipe)', () => {
  const q = (id: string, f: string) => V7_LINES[id].filter((l) => l.f === f).reduce((a, l) => a + (l.q ?? 0), 0);
  const text = (id: string) => RECIPES.find((r) => `v7-${r.id}` === id)!.ingredients.join(' | ');
  const checks: [string, string, number, string][] = [
    ['v7-r1', 'courgette', 800, '800 g courgette'], ['v7-r1', 'cauliflower', 400, '400 g cauliflower'], ['v7-r2', 'oats', 60, '60 g rolled oats'], ['v7-r3', 'egg-whites', 150, '150 g liquid egg whites'],
    ['v7-r4', 'egg', 8, '8 large eggs'], ['v7-r5', 'tuna-canned', 120, '120 g tuna'], ['v7-r16', 'black-eyed-beans', 200, '200 g cooked black-eyed'], ['v7-r6', 'salt-cod', 450, '450 g soaked salt cod'],
    ['v7-r7', 'turkey-breast', 700, '700 g turkey breast'], ['v7-r8', 'turkey-mince', 700, '700 g lean turkey mince'], ['v7-r9', 'potato', 450, '450 g small potatoes'], ['v7-r10', 'mackerel', 450, '450 g fillet'],
    ['v7-r11', 'green-beans', 400, '400 g green beans'], ['v7-r12', 'chicken-thigh', 900, '900 g skinless, boneless chicken thighs'], ['v7-r13', 'brown-rice', 120, '120 g brown rice'], ['v7-r14', 'octopus', 1000, '1 kg frozen octopus'],
    ['v7-r15', 'turkey-mince', 900, '900 g lean turkey mince'], ['v7-s1', 'chickpeas', 480, '480 g cooked chickpeas'], ['v7-s2', 'chickpeas', 400, '400 g cooked chickpeas'], ['v7-s3', 'chia', 45, '45 g chia seeds'],
  ];
  for (const [id, f, n, words] of checks) {
    assert.equal(q(id, f), n, `${id} ${f}`);
    assert.ok(text(id).includes(words), `${id}: “${words}”`);
  }
});

// ================================================================ 2. seeded weeks
console.log('Seeded weeks over random targets and rosters');
const TYPES = defaultTypes(1);
type R = () => number;
const rngOf = (seed: number): R => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const pickOf = (r: R) => <T,>(a: readonly T[]): T => a[Math.floor(r() * a.length)];

/** A random roster around the week (day shifts, nights, afternoons, long days, days off), planned by ShiftClock's own engine. */
function rosterWeek(r: R, ws: string): DayIn[] {
  const pick = pickOf(r);
  const days: Record<string, RosterDay> = {};
  let d = addDays(ws, -4);
  while (d <= addDays(ws, 10)) {
    const blk = pick(['D', 'D', 'N', 'N', 'F', 'F', 'T', 'L'] as const);
    const len = 1 + Math.floor(r() * 4);
    for (let i = 0; i < len; i++) {
      if (blk === 'D') days[d] = { date: d, typeId: 'm', start: pick(['06:00', '07:00', '08:00']), end: pick(['14:00', '15:00', '16:00']), updatedAt: 1 };
      else if (blk === 'N') days[d] = { date: d, typeId: 'n', start: pick(['22:00', '23:00', '00:00']), end: pick(['06:00', '07:00', '08:00']), updatedAt: 1 };
      else if (blk === 'T') days[d] = { date: d, typeId: 't', updatedAt: 1 };
      else if (blk === 'L') days[d] = { date: d, typeId: 'm', start: '08:00', end: '20:00', updatedAt: 1 };
      else days[d] = { date: d, typeId: 'f', updatedAt: 1 };
      d = addDays(d, 1);
    }
  }
  const input: EngineInput = { days, types: Object.fromEntries(TYPES.map((t) => [t.id, t])), plan: { ...DEFAULT_PLAN } };
  const plans = buildPlan(input, addDays(ws, -2), addDays(ws, 9));
  const sum = (date: string) => summarize(date, plans.filter((p) => p.date >= addDays(date, -1) && p.date <= addDays(date, 1)));
  const out: DayIn[] = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(ws, i);
    const sess: Session[] = r() < 0.45 ? [{ what: 'session', goal: pick(['strength', 'circuit', 'intervals', 'mobility'] as const), minutes: pick([20, 30, 40, 45]), at: at(date, pick([10, 16, 17, 18]) * 60) }] : [];
    out.push(dayIn(date, mealDayFrom(date, sum), sum(date), sess));
  }
  return out;
}
/** Targets from the plan's own calculator, for people like the plan's (85–130 kg, 10–30 kg to lose), ± the scale's 150 kcal. */
function targetsOf(r: R) {
  const pick = pickOf(r);
  const weight = 85 + r() * 45;
  const c = calc({ weight, height: 170 + r() * 25, age: 35 + Math.floor(r() * 25), goal: weight - 10 - r() * 20, walk: 300 + Math.floor(r() * 300), lift: 2 + Math.floor(r() * 3), job: pick([1.15, 1.25, 1.35]), pace: pick([0.25, 0.5, 0.75]) });
  return { kcal: c.target + pick([0, 0, 150, -150]), prot: c.prot, protMeal: c.protMeal };
}
function prefsOf(r: R): Prefs {
  const ratings: Record<string, number> = {};
  for (const x of LIB.recipes) if (r() < 0.15) ratings[x.id] = 1 + Math.floor(r() * 5);
  return { ratings, favs: LIB.recipes.filter(() => r() < 0.06).map((x) => x.id), tried: LIB.recipes.filter(() => r() < 0.2).map((x) => x.id) };
}
function weekCase(seed: number) {
  const r = rngOf(7000 + seed);
  const ws = addDays('2026-11-16', 7 * Math.floor(r() * 30));
  const days = rosterWeek(r, ws);
  const targets = targetsOf(r);
  const prefs = prefsOf(r);
  const theme = pickOf(r)([null, ...THEMES.map((t) => t.id)]);
  const history: HistoryWeek[] = r() < 0.5 ? [{ week: addDays(ws, -7), ids: LIB.recipes.filter(() => r() < 0.15).map((x) => x.id) }] : [];
  const inp: GenIn = { weekStart: ws, seed, days, targets, recipes: LIB.recipes, prefs, history, theme };
  return { inp, out: generateWeek(inp) };
}

/** Every hard rule, for one week. Returns counters for the softer ones. */
function check(inp: GenIn, w: WeekOut) {
  const T = inp.targets;
  const stat = { days: 0, full: 0, pairs: 0, samePair: 0, blockOver: 0, notOk: 0 };
  assert.equal(w.days.length, 7);
  const uses = new Map<string, { key: string; date: string; batch?: string; servings: number }[]>();
  const blockUses = new Map<string, string[]>();
  for (const [i, d] of w.days.entries()) {
    const din = inp.days[i];
    assert.equal(d.date, din.date);
    stat.days++;
    // kcal within ±5 % and protein on target (the full target, or at least 95 % as Plan v7's own menu
    // has some days). A day the week's dishes cannot fit is never passed off as on target: it is
    // flagged (the Week screen offers Reroll day) and still lands close.
    const info = `${d.date} ${d.kind} kcal ${d.m.kcal.toFixed(0)} vs ${T.kcal}, protein ${d.m.p.toFixed(0)} vs ${T.prot}: ${d.slots.map((s) => `${s.slot}=${s.main?.id ?? '-'}×${s.main?.f ?? 0}${s.extras.map((x) => '+' + x.id).join('')}${s.onShift ? '(shift)' : ''}${s.flags.includes('leftover') ? '(left)' : ''}`).join(' ')}`;
    if (d.ok) assert.ok(Math.abs(d.m.kcal - T.kcal) <= T.kcal * 0.05 && d.m.p >= T.prot * PROT_MIN, `ok means on target: ${info}`);
    else assert.ok(!(Math.abs(d.m.kcal - T.kcal) <= T.kcal * BAND && d.m.p >= T.prot * PROT_MIN), `a day on target is marked ok: ${info}`);
    if (!d.ok) {
      stat.notOk++;
      assert.ok(Math.abs(d.m.kcal - T.kcal) <= T.kcal * 0.1 && d.m.p >= T.prot * 0.9, `even a flagged day lands close: ${info}`);
      console.log(`       (flagged, not on target: ${info})`);
    }
    if (d.m.p >= T.prot) stat.full++;
    // the day adds up
    const sum = d.slots.reduce((a, s) => a + s.m.kcal, 0);
    assert.ok(near(sum, d.m.kcal, 0.01));
    for (const s of d.slots) {
      const sin = din.slots.find((x) => x.slot === s.slot)!;
      assert.equal(s.at, sin.at, 'the slot sits at Shifts’ time');
      const role = slotRole(din, sin);
      if (sin.at == null) {
        assert.equal(s.main, null, `${s.key}: no food without a time`);
        continue;
      }
      if (!s.main) {
        assert.ok(s.flags.includes('optional') && s.slot === 'Late box' && (d.kind === 'day' || d.kind === 'off'), `${s.key}: only the late box may be skipped, on a day shift or a day off`);
        continue;
      }
      const c = CANDS.get(s.main.id)!;
      assert.ok(c, `${s.main.id} is a library recipe or a plan plate`);
      // soup before every lunch, 450 ml (1 serving of R1)
      if (s.slot === 'Lunch') assert.ok(s.soup && s.soup.id === SOUP_ID && s.soup.servings === 1, `${s.key}: soup first`);
      else assert.equal(s.soup, null);
      // portions in ¼ steps, ½–2×
      assert.ok(FACTORS.includes(s.main.f), `${s.key} portion ${s.main.f}`);
      // a recipe's side comes with it
      if (SIDES[s.main.id]) assert.equal(s.side?.id, SIDES[s.main.id]);
      // never a 1-star dish
      assert.notEqual(inp.prefs.ratings[s.main.id], 1, `${s.key}: a 1-star dish`);
      const leftover = s.flags.includes('leftover');
      // shift rules
      if (sin.onShift) assert.ok(c.portable || leftover, `${s.key}: ${s.main.id} does not travel`);
      if (role.early) assert.ok(c.quick || leftover, `${s.key}: ${s.main.id} is not quick before a day shift`);
      if (role.light) assert.ok(s.main.m.kcal <= NIGHT_BOX_MAX && (s.main.m.p * 4) / s.main.m.kcal >= 0.3, `${s.key}: the night box is light and protein-first`);
      if (role.small) assert.ok(c.nostarch && s.main.m.kcal <= SMALL_PLATE_MAX, `${s.key}: a small plate, no starch`);
      assert.ok(allowed(c, din, sin, role, leftover), `${s.key}: allowed`);
      assert.equal(s.flags.includes('mainMeal'), role.main);
      assert.equal(s.flags.includes('onShift'), sin.onShift);
      // extras only at breakfast and lunch, and the plan's own
      for (const x of s.extras) assert.ok(block(x.id).role === 'extra' && block(x.id).slots.includes(s.slot));
      if (c.role === 'main' && (s.slot === 'Breakfast' || s.slot === 'Lunch' || s.slot === 'Dinner')) {
        const list = uses.get(c.id) ?? [];
        list.push({ key: s.key, date: d.date, batch: s.batch ? `${s.batch.id}@${s.batch.cook}` : undefined, servings: s.main.servings });
        uses.set(c.id, list);
      } else {
        const list = blockUses.get(c.id) ?? [];
        assert.ok(!list.includes(d.date), `${c.id} twice on ${d.date}`);
        list.push(d.date);
        blockUses.set(c.id, list);
      }
    }
    const L = d.slots.find((s) => s.slot === 'Lunch')?.main;
    const D = d.slots.find((s) => s.slot === 'Dinner')?.main;
    if (L && D) {
      stat.pairs++;
      if (CANDS.get(L.id)!.protein && CANDS.get(L.id)!.protein === CANDS.get(D.id)!.protein) stat.samePair++;
    }
  }
  // snacks and boxes: at most twice a week, three times only when a week of nights leaves no other plate (Plan v7's own menu has soy yoghurt three times)
  for (const [id, v] of blockUses) {
    assert.ok(v.length <= 3, `${id} ${v.length} times in a week`);
    if (v.length > 2) stat.blockOver++;
  }
  // no dish twice a week, except the portions of one batch
  for (const [id, list] of uses) {
    if (list.length === 1) continue;
    const batches = new Set(list.map((x) => x.batch));
    assert.ok(batches.size === 1 && !batches.has(undefined), `${id} twice in the week outside a batch: ${list.map((x) => x.key)}`);
    const r = byId.get(id)!;
    const cand = CANDS.get(id)!;
    assert.ok(list.length <= 3, `${id}: a batch covers 2–3 slots`);
    assert.equal(new Set(list.map((x) => x.date)).size, list.length, `${id}: one portion a day`);
    assert.ok(list.reduce((a, x) => a + x.servings, 0) <= (BATCH_SERVES[id] ?? r.serves) + 1e-9, `${id}: never more portions than the batch makes`);
    const span = (Date.parse(list[list.length - 1].date) - Date.parse(list[0].date)) / 86_400_000;
    assert.ok(cand.freezes || span <= 3, `${id}: leftovers within 3 days (fridge) unless it freezes`);
  }
  // the batches the week lists are its batch slots
  for (const b of w.batches) assert.ok(b.slots.length >= 2 && b.slots.length <= 3);
  // the frittata: breakfasts and a late-box slice never more than its 6 slices
  const slices = w.days.flatMap((d) => d.slots).reduce((a, s) => a + (s.main?.id === 'v7-r4' ? s.main.servings : 0) + (s.main?.id === 'lb-frittata' ? 1 : 0), 0);
  if (slices) assert.ok(slices <= 6 || w.days.flatMap((d) => d.slots).filter((s) => s.main?.id === 'v7-r4').length === 1, `frittata slices ${slices}`);
  // the soup: 7 lunches and at most one thermos (8 bowls)
  const bowls = w.days.flatMap((d) => d.slots).filter((s) => s.soup || s.main?.id === 'lb-soup-egg').length;
  assert.ok(bowls <= 8, `${bowls} bowls of soup`);
  // one mystery meal: a lunch or dinner, a dish never had, rated or eaten in the last weeks
  const myst = w.days.flatMap((d) => d.slots).filter((s) => s.flags.includes('mystery'));
  assert.ok(myst.length <= 1);
  for (const s of myst) {
    assert.ok(s.slot === 'Lunch' || s.slot === 'Dinner');
    assert.ok(!inp.prefs.tried.includes(s.main!.id) && !inp.prefs.ratings[s.main!.id] && !inp.history.some((h) => h.ids.includes(s.main!.id)));
    assert.equal(w.mystery, s.key);
  }
  // themes and flags
  for (const d of w.days) for (const s of d.slots) if (s.flags.includes('theme')) assert.ok(fitsTheme(CANDS.get(s.main!.id)!, w.theme));
  assert.equal(w.sig, signature(inp.days, inp.targets));
  return stat;
}

const N = 240;
const cases: { inp: GenIn; out: WeekOut }[] = [];
const t0 = Date.now();
for (let i = 0; i < N; i++) cases.push(weekCase(i));
const ms = Date.now() - t0;
await test(`${N} seeded weeks (${N * 7} days): every rule holds on every day; kcal ±5 % and protein on target on all but the rarest day`, () => {
  const tot = { days: 0, full: 0, pairs: 0, samePair: 0, blockOver: 0, notOk: 0 };
  for (const c of cases) {
    try {
      const s = check(c.inp, c.out);
      for (const k of Object.keys(tot) as (keyof typeof tot)[]) tot[k] += s[k];
    } catch (e) {
      throw new Error(`week seed ${c.inp.seed} (${c.inp.weekStart}): ${(e as Error).message}`);
    }
  }
  assert.ok(tot.notOk <= tot.days * 0.0025, `${tot.notOk} of ${tot.days} days could not be fitted`);
  assert.ok(tot.full / tot.days >= 0.99, `full protein on ${tot.full} of ${tot.days} days`);
  assert.ok(tot.samePair / tot.pairs <= 0.01, `lunch and dinner shared a protein on ${tot.samePair} of ${tot.pairs} days`);
  assert.ok(tot.blockOver <= N * 0.05, `a snack or box three times in ${tot.blockOver} weeks`);
  console.log(`       (${tot.days - tot.notOk}/${tot.days} days on target, ${tot.full} at the full protein target; ${Math.round(ms / N)} ms a week)`);
});
// ---------------------------------------------------------------- with your own and saved Discover recipes (Phase 6)
// Recipes made the app's way (scripts/discover-fixtures.ts: Spoonacular answers and recipe pages
// saved in tests/fixtures, and your own typed in Portuguese and English, through lib/draft.ts).
const EXTRA = extraRecipes();
const ALL = [...LIB.recipes, ...EXTRA.recipes];
const MERGED: Library = { ...LIB, foods: { ...EXTRA.foods, ...LIB.foods }, recipes: ALL };
for (const r of EXTRA.recipes) byId.set(r.id, r);
for (const c of candidates(EXTRA.recipes)) if (c.kind === 'recipe') CANDS.set(c.id, c);
const isExtra = (id: string) => /^(?:own|sp)-/.test(id);
function weekCaseAll(seed: number) {
  const r = rngOf(9000 + seed);
  const ws = addDays('2026-11-16', 7 * Math.floor(r() * 30));
  const days = rosterWeek(r, ws);
  const targets = targetsOf(r);
  const ratings: Record<string, number> = {};
  for (const x of ALL) if (r() < 0.15) ratings[x.id] = 1 + Math.floor(r() * 5);
  const prefs: Prefs = { ratings, favs: ALL.filter(() => r() < 0.06).map((x) => x.id), tried: ALL.filter(() => r() < 0.2).map((x) => x.id) };
  const theme = pickOf(r)([null, ...THEMES.map((t) => t.id)]);
  const history: HistoryWeek[] = r() < 0.5 ? [{ week: addDays(ws, -7), ids: ALL.filter(() => r() < 0.15).map((x) => x.id) }] : [];
  const inp: GenIn = { weekStart: ws, seed, days, targets, recipes: ALL, prefs, history, theme };
  return { inp, out: generateWeek(inp) };
}
const N6 = 120;
await test(`${N6} seeded weeks with your own and saved Discover recipes (${EXTRA.recipes.length} more): every rule still holds, they are planned, shopped and paired with tea`, () => {
  assert.ok(EXTRA.recipes.length >= 12, `${EXTRA.recipes.length} extra recipes`);
  const tot = { days: 0, notOk: 0, full: 0 };
  const used = new Set<string>();
  for (let i = 0; i < N6; i++) {
    const c = weekCaseAll(i);
    try {
      const st = check(c.inp, c.out);
      tot.days += st.days;
      tot.notOk += st.notOk;
      tot.full += st.full;
    } catch (e) {
      throw new Error(`week seed ${i} with extras (${c.inp.weekStart}): ${(e as Error).message}`);
    }
    const rows = weekShopping(c.out, MERGED);
    const listed = new Set(rows.flatMap((r) => r.foods.map((f) => f.f)));
    for (const d of c.out.days) for (const s of d.slots) {
      if (!s.main || !isExtra(s.main.id)) continue;
      used.add(s.main.id);
      const r = byId.get(s.main.id)!;
      // every food of theirs is on the week's list (a line the table lacks, as written), and plan foods tick the plan's item
      for (const l of r.ing!) if (l.f !== 'water') assert.ok(listed.has(SAME_FOOD[l.f] ?? l.f), `${r.id}: ${l.f} not on the list`);
      for (const l of r.ing!) if (FOOD_ITEM[l.f] != null) assert.ok(rows.some((x) => x.item === FOOD_ITEM[l.f]), `${r.id}: ${l.f} → item ${FOOD_ITEM[l.f]}`);
      // their tea respects the caffeine cut-off like any other dish
      const at = s.at!;
      const p = pairTea({ now: at, cutoff: at - 3600_000, dinner: null, bed: null, nightShift: false, favs: [] }, r.cuisine, r.tags, []);
      assert.ok(caffeineFree(teaById(p.id)!), `${r.id}: a caffeine-free tea after the cut-off`);
    }
    for (const r of rows) for (const f of r.foods) assert.ok(!/^x-|undefined/.test(foodLine(MERGED, f, 'pt')) && !/^x-|undefined/.test(foodLine(MERGED, f, 'en')), foodLine(MERGED, f, 'en'));
  }
  assert.ok(tot.notOk <= tot.days * 0.0025, `${tot.notOk} of ${tot.days} days could not be fitted`);
  assert.ok(tot.full / tot.days >= 0.99, `full protein on ${tot.full} of ${tot.days} days`);
  assert.ok(used.size >= Math.ceil(EXTRA.recipes.length / 2), `only ${used.size} of ${EXTRA.recipes.length} extra recipes were ever planned`);
  console.log(`       (${tot.days - tot.notOk}/${tot.days} days on target; ${used.size} of ${EXTRA.recipes.length} of your recipes planned)`);
});
await test('The same seed and inputs give the same week; another seed gives another week', () => {
  for (const c of cases.slice(0, 12)) assert.equal(JSON.stringify(generateWeek(c.inp)), JSON.stringify(c.out));
  const a = cases[0];
  const b = generateWeek({ ...a.inp, seed: a.inp.seed + 99 });
  assert.notDeepEqual(weekIds(b), weekIds(a.out));
});
await test('Every week has a mystery meal when there is a dish you have never had, and a theme flag on its theme’s dishes', () => {
  let withMystery = 0;
  let themed = 0;
  let themeWeeks = 0;
  for (const c of cases) {
    if (c.out.mystery) withMystery++;
    if (c.out.theme && c.out.theme !== 'world' && c.out.theme !== 'batch') {
      themeWeeks++;
      const mains = c.out.days.flatMap((d) => d.slots).filter((s) => s.main && (s.slot === 'Lunch' || s.slot === 'Dinner'));
      if (mains.filter((s) => s.flags.includes('theme')).length >= 4) themed++;
    }
  }
  assert.ok(withMystery >= N * 0.95, `${withMystery} weeks with a mystery meal`);
  assert.ok(themed >= themeWeeks * 0.8, `theme in ≥ 4 lunches and dinners in ${themed} of ${themeWeeks} theme weeks`);
  // "around the world": a different cuisine at (almost) every main meal
  const world = generateWeek({ ...cases[3].inp, theme: 'world' });
  const cuis = world.days.flatMap((d) => d.slots).filter((s) => s.main && (s.slot === 'Lunch' || s.slot === 'Dinner') && !s.flags.includes('leftover')).map((s) => CANDS.get(s.main!.id)!.cuisine).filter((x) => x !== 'plan');
  assert.ok(new Set(cuis).size >= cuis.length - 3, `${new Set(cuis).size} cuisines in ${cuis.length} meals`);
  // auto: not a theme of the last 3 weeks
  const h: HistoryWeek[] = [{ week: '2026-11-09', ids: [], theme: 'ocean' }, { week: '2026-11-02', ids: [], theme: 'med' }, { week: '2026-10-26', ids: [], theme: 'spice' }];
  for (let i = 0; i < 20; i++) assert.ok(!['ocean', 'med', 'spice'].includes(autoTheme(addDays('2026-11-16', 7 * i), h)));
});
await test('Shift-aware on ShiftClock’s own v7 roster: day shifts 06–14 and nights 22–06 (times, flags, the light box, the small plate, the main meal)', () => {
  const days: Record<string, RosterDay> = {};
  const ws = '2026-11-16';
  const plan = ['D', 'D', 'N', 'N', 'N', 'F', 'F'];
  for (let i = -3; i < 10; i++) {
    const d = addDays(ws, i);
    const k = plan[((i % 7) + 7) % 7];
    days[d] = k === 'D' ? { date: d, typeId: 'm', start: '06:00', end: '14:00', updatedAt: 1 } : k === 'N' ? { date: d, typeId: 'n', start: '22:00', end: '06:00', updatedAt: 1 } : { date: d, typeId: 'f', updatedAt: 1 };
  }
  const input: EngineInput = { days, types: Object.fromEntries(TYPES.map((t) => [t.id, t])), plan: { ...DEFAULT_PLAN } };
  const plans = buildPlan(input, addDays(ws, -2), addDays(ws, 9));
  const sum = (date: string) => summarize(date, plans.filter((p) => p.date >= addDays(date, -1) && p.date <= addDays(date, 1)));
  const din = [...Array(7).keys()].map((i) => dayIn(addDays(ws, i), mealDayFrom(addDays(ws, i), sum), sum(addDays(ws, i)), []));
  assert.deepEqual(din.map((d) => d.kind), ['day', 'day', 'night', 'night', 'night', 'switch', 'off']);
  for (const seed of [1, 2, 3, 4, 6, 7, 8, 9]) assert.ok(generateWeek({ weekStart: ws, seed, days: din, targets: { kcal: 2500, prot: 185, protMeal: 45 }, recipes: LIB.recipes, prefs: { ratings: {}, favs: [], tried: [] }, history: [], theme: THEMES[seed % THEMES.length].id }).days.every((d) => d.ok), `the plan's own week, seed ${seed}`);
  const out = generateWeek({ weekStart: ws, seed: 5, days: din, targets: { kcal: 2500, prot: 185, protMeal: 45 }, recipes: LIB.recipes, prefs: { ratings: {}, favs: [], tried: [] }, history: [], theme: null });
  const st5 = check({ weekStart: ws, seed: 5, days: din, targets: { kcal: 2500, prot: 185, protMeal: 45 }, recipes: LIB.recipes, prefs: { ratings: {}, favs: [], tried: [] }, history: [], theme: null }, out);
  assert.equal(st5.notOk, 0, 'every day on target');
  const slot = (i: number, s: string) => out.days[i].slots.find((x) => x.slot === s)!;
  assert.ok(slot(0, 'Breakfast').flags.includes('early'), 'the breakfast before a day shift');
  assert.ok(slot(0, 'Snack').flags.includes('onShift'), 'the day-shift snack is on the break');
  for (const i of [2, 3, 4]) {
    assert.ok(slot(i, 'Lunch').flags.includes('mainMeal'), 'the night’s lunch is the main meal');
    assert.ok(slot(i, 'Late box').flags.includes('light') && slot(i, 'Late box').onShift, 'the late box is the light box on shift');
    assert.ok(slot(i, 'Snack').flags.includes('smallPlate'), 'the small plate after the night');
    const lunchShare = slot(i, 'Lunch').m.kcal / out.days[i].m.kcal;
    assert.ok(lunchShare >= Math.max(...out.days[i].slots.filter((s) => s.slot !== 'Lunch').map((s) => s.m.kcal / out.days[i].m.kcal)) - 0.02, 'the lunch is the biggest meal');
  }
  // the times are Shifts' (with v7's clock where Shifts has none)
  const d0 = new Date(`${ws}T00:00`).getTime();
  const v7 = mealTimes('day', [], null, d0);
  assert.equal(din[0].slots.length, 5);
  assert.ok(['Breakfast', 'Snack', 'Lunch', 'Dinner'].every((sl) => din[0].slots.find((s) => s.slot === sl)!.at != null) && v7.length === 5);
  assert.deepEqual(din[0].slots.map((s) => s.at), mealDayFrom(ws, sum).slots.map((s) => s.at));
});

// ================================================================ 3. what counts
console.log('Ratings, favourites, the variety memory, training');
await test('Ratings count (more 4–5 ★, fewer 2 ★, never 1 ★) and favourites come first', () => {
  const ids = LIB.recipes.filter((r) => r.meal.includes('lunch') || r.meal.includes('dinner')).map((r) => r.id).filter((id) => id !== SOUP_ID);
  const r = rngOf(42);
  const ratings: Record<string, number> = {};
  const group: Record<number, string[]> = { 1: [], 2: [], 0: [], 5: [] };
  for (const id of ids) {
    const g = [1, 2, 0, 5][Math.floor(r() * 4)];
    if (g) ratings[id] = g;
    group[g].push(id);
  }
  const favs = group[0].slice(0, 4);
  const count: Record<string, number> = {};
  for (let i = 0; i < 80; i++) {
    const c = cases[i];
    const w = generateWeek({ ...c.inp, prefs: { ratings, favs, tried: [] }, theme: null, mystery: false });
    for (const d of w.days) for (const s of d.slots) if (s.main) count[s.main.id] = (count[s.main.id] ?? 0) + 1;
  }
  const rate = (list: string[]) => list.reduce((a, id) => a + (count[id] ?? 0), 0) / Math.max(1, list.length);
  assert.equal(rate(group[1]), 0, 'never a 1-star dish');
  assert.ok(rate(group[5]) > rate(group[0].filter((x) => !favs.includes(x))) * 1.2, `5 ★ ${rate(group[5])} vs unrated ${rate(group[0])}`);
  assert.ok(rate(group[0].filter((x) => !favs.includes(x))) > rate(group[2]) * 1.2, `unrated vs 2 ★ ${rate(group[2])}`);
  assert.ok(rate(favs) > rate(group[0].filter((x) => !favs.includes(x))) * 1.3, `favourites ${rate(favs)} vs unrated ${rate(group[0].filter((x) => !favs.includes(x)))}`);
});
await test('The variety memory: last week’s dishes come back far less often; the soup and batches are the only repeats', () => {
  let overlapWith = 0;
  let overlapWithout = 0;
  for (let i = 0; i < 40; i++) {
    const c = cases[i];
    const base = generateWeek({ ...c.inp, history: [] });
    const prevIds = weekIds(base);
    const next = generateWeek({ ...c.inp, seed: c.inp.seed + 1, history: [{ week: addDays(c.inp.weekStart, -7), ids: prevIds }] });
    const free = generateWeek({ ...c.inp, seed: c.inp.seed + 1, history: [] });
    const lunchDinner = (w: WeekOut) => new Set(w.days.flatMap((d) => d.slots).filter((s) => s.main && (s.slot === 'Lunch' || s.slot === 'Dinner')).map((s) => s.main!.id));
    const prevLD = new Set([...lunchDinner(base)]);
    overlapWith += [...lunchDinner(next)].filter((x) => prevLD.has(x)).length;
    overlapWithout += [...lunchDinner(free)].filter((x) => prevLD.has(x)).length;
  }
  assert.ok(overlapWith * 2 < overlapWithout, `${overlapWith} repeats with the memory vs ${overlapWithout} without`);
});
await test('Training days aim at the top of the range and the meal after the session leans to carbs; rest days lower', () => {
  let tk = 0;
  let tn = 0;
  let rk = 0;
  let rn = 0;
  let postCarb = 0;
  let postN = 0;
  let otherCarb = 0;
  let otherN = 0;
  for (const c of cases) for (const [i, d] of c.out.days.entries()) {
    const heavy = c.inp.days[i].train && c.inp.days[i].train!.goal !== 'mobility' && c.inp.days[i].train!.minutes >= 15;
    if (heavy) {
      tk += d.m.kcal / c.inp.targets.kcal;
      tn++;
    } else {
      rk += d.m.kcal / c.inp.targets.kcal;
      rn++;
    }
    for (const s of d.slots) if (s.main && CANDS.get(s.main.id)?.role === 'main' && !s.flags.includes('leftover')) {
      const cs = (s.main.m.c * 4) / s.main.m.kcal;
      if (s.flags.includes('postWorkout')) {
        postCarb += cs;
        postN++;
      } else if (s.slot !== 'Breakfast') {
        otherCarb += cs;
        otherN++;
      }
    }
  }
  assert.ok(tk / tn > rk / rn + 0.02, `session days ${(tk / tn).toFixed(3)} vs rest ${(rk / rn).toFixed(3)} of the target`);
  assert.ok(postCarb / postN > otherCarb / otherN, `carbs after a session ${(postCarb / postN).toFixed(3)} vs ${(otherCarb / otherN).toFixed(3)}`);
  assert.deepEqual(trainOf([{ what: 'walk', minutes: 60, at: 1 }, { what: 'session', goal: 'mobility', minutes: 50, at: 2 }, { what: 'session', goal: 'strength', minutes: 30, at: 3 }]), { goal: 'strength', minutes: 30, at: 3 });
  assert.equal(trainOf([{ what: 'session', goal: 'strength', minutes: 30, at: 3, skipped: true }]), null);
});

// ================================================================ 4. reroll, lock, swap
console.log('Reroll, lock, swap, update');
await test('Reroll a slot: only that slot gets a new dish (and its day’s portions); the rest of the week stays', () => {
  const c = cases[1];
  let st = { ...newWeek(c.inp.weekStart), plan: c.out, seed: c.inp.seed };
  const di = c.out.days.findIndex((d) => d.slots.some((s) => s.slot === 'Dinner' && s.main && !s.batch && !s.flags.includes('mystery')));
  const target = c.out.days[di].slots.find((s) => s.slot === 'Dinner' && s.main && !s.batch && !s.flags.includes('mystery'))!;
  const r = rerollSlot(st, target.key);
  const w2 = generateWeek({ ...c.inp, seed: r.st.seed, locks: r.st.locks, avoid: r.st.avoid, rerolls: r.st.rerolls, keep: r.keep });
  const after = w2.days[di].slots.find((s) => s.key === target.key)!;
  assert.notEqual(after.main!.id, target.main!.id, 'a new dish');
  const before = picksOf(c.out, (k) => k === target.key);
  const now = picksOf(w2, (k) => k === target.key);
  const changed = Object.keys(before).filter((k) => now[k]?.id !== before[k].id);
  assert.ok(changed.length <= 2, `only the rerolled slot changes (${changed})`);
  st = { ...r.st, plan: w2 };
  // reroll a day: the other days stay
  const rd = rerollDay(st, c.inp.days[4].date);
  const w3 = generateWeek({ ...c.inp, seed: rd.st.seed, locks: rd.st.locks, avoid: rd.st.avoid, rerolls: rd.st.rerolls, keep: rd.keep });
  const other = (w: WeekOut) => picksOf(w, (_k, d) => d === c.inp.days[4].date);
  const diff = Object.keys(other(w2)).filter((k) => other(w3)[k]?.id !== other(w2)[k].id);
  assert.ok(diff.length <= 2, `other days unchanged (${diff})`);
  assert.ok(w3.days[4].slots.some((s, i) => s.main && s.main.id !== w2.days[4].slots[i].main?.id), 'that day changed');
});
await test('Locks always stay (a reroll, a new week, a new theme), and a swap locks your pick in', () => {
  const c = cases[2];
  let st = { ...newWeek(c.inp.weekStart), plan: c.out, seed: c.inp.seed };
  const lk = c.out.days[1].slots.find((s) => s.slot === 'Lunch')!;
  st = toggleLock(st, lk.key);
  assert.ok(st.locks[lk.key]);
  for (const s2 of [rerollWeek(st), { ...rerollWeek(st), theme: 'ocean' as const }, rerollDay(st, lk.key.split('|')[0]).st]) {
    const w = generateWeek({ ...c.inp, seed: s2.seed, locks: s2.locks, avoid: s2.avoid, rerolls: s2.rerolls, theme: s2.theme === 'ocean' ? 'ocean' : c.inp.theme });
    const s = w.days[1].slots.find((x) => x.key === lk.key)!;
    assert.equal(s.main!.id, lk.main!.id);
    assert.ok(s.flags.includes('locked'));
  }
  const pick = { kind: 'recipe' as const, id: 'mdb-53045' };
  const sw = swapIn(st, c.out.days[3].slots.find((s) => s.slot === 'Dinner')!.key, pick);
  const w = generateWeek({ ...c.inp, locks: sw.locks, keep: picksOf(c.out) });
  assert.equal(w.days[3].slots.find((s) => s.slot === 'Dinner')!.main!.id, 'mdb-53045');
  // the swapped day is fitted again: still on target
  assert.ok(Math.abs(w.days[3].m.kcal - c.inp.targets.kcal) <= c.inp.targets.kcal * 0.05 || !w.days[3].ok);
  assert.ok(!toggleLock(st, lk.key).locks[lk.key], 'tap again to unlock');
});
await test('Update the week after a roster change keeps the meals that still fit', () => {
  const c = cases[5];
  const days2 = c.inp.days.map((d, i) => (i === 6 ? { ...d, kind: 'off' as const, slots: d.slots.map((s) => ({ ...s, onShift: false })) } : d));
  assert.notEqual(signature(days2, c.inp.targets), c.out.sig, 'the week sees the change');
  const w = generateWeek({ ...c.inp, days: days2, keep: picksOf(c.out) });
  const same = c.out.days.slice(0, 5).flatMap((d) => d.slots).filter((s, i) => s.main && w.days.slice(0, 5).flatMap((x) => x.slots)[i].main?.id === s.main.id).length;
  const all = c.out.days.slice(0, 5).flatMap((d) => d.slots).filter((s) => s.main).length;
  assert.ok(same >= all * 0.85, `${same} of ${all} meals kept`);
});

// ================================================================ 5. the shopping list
console.log('The shopping list');
const hand: WeekOut = {
  v: 1, weekStart: '2026-11-16', seed: 1, theme: null, mystery: null, batches: [], sig: '',
  days: [{
    date: '2026-11-16', kind: 'off', train: null, aim: 2500, lo: 2378, hi: 2623, prot: 185, ok: true, m: { kcal: 0, p: 0, c: 0, f: 0 },
    slots: [
      { key: 'a', slot: 'Lunch', at: 1, onShift: false, main: { kind: 'recipe', id: 'v7-r5', servings: 1, f: 1, m: { kcal: 0, p: 0, c: 0, f: 0 } }, soup: { kind: 'recipe', id: SOUP_ID, servings: 1, f: 1, m: { kcal: 0, p: 0, c: 0, f: 0 } }, side: null, extras: [{ kind: 'block', id: 'x-orange', servings: 1, f: 1, m: { kcal: 0, p: 0, c: 0, f: 0 } }], m: { kcal: 0, p: 0, c: 0, f: 0 }, flags: [] },
      { key: 'b', slot: 'Dinner', at: 2, onShift: false, main: { kind: 'recipe', id: 'v7-r6', servings: 1, f: 1, m: { kcal: 0, p: 0, c: 0, f: 0 } }, soup: null, side: null, extras: [], m: { kcal: 0, p: 0, c: 0, f: 0 }, flags: [] },
      { key: 'c', slot: 'Snack', at: 3, onShift: false, main: { kind: 'block', id: 'sn-hummus-orange', servings: 1, f: 1, m: { kcal: 0, p: 0, c: 0, f: 0 } }, soup: null, side: null, extras: [], m: { kcal: 0, p: 0, c: 0, f: 0 }, flags: [] },
      { key: 'd', slot: 'Breakfast', at: 0, onShift: false, main: { kind: 'recipe', id: 'mdb-53045', servings: 2, f: 2, m: { kcal: 0, p: 0, c: 0, f: 0 } }, soup: null, side: null, extras: [], m: { kcal: 0, p: 0, c: 0, f: 0 }, flags: [] },
    ],
  }],
};
await test('Hand-worked totals: chickpeas, eggs, oranges, the soup, a library recipe at 2 of its 4 servings', () => {
  const rows = weekShopping(hand, LIB);
  const food = (f: string) => rows.flatMap((r) => r.foods).find((x) => x.f === f)!;
  // chickpeas: R5 150 g + R6 300 g × ½ + hummus 480 g ÷ 8 = 360 g
  assert.deepEqual([food('chickpeas').q, food('chickpeas').u], [360, 'g']);
  // eggs: R5 1 + R6 2 × ½ = 2
  assert.deepEqual([food('egg').q, food('egg').u], [2, 'piece']);
  // oranges: the fruit after lunch + the snack's
  assert.equal(food('orange').q, 2);
  // the soup bowl: ⅛ of R1's 800 g courgette (plus none from elsewhere)
  assert.equal(food('courgette').q, 100);
  // caldeirada (serves 4) at 2 servings: half of each structured line
  const cal = byId.get('mdb-53045')!;
  for (const l of cal.ing!.filter((x) => x.q != null && x.u === 'g' && !['chickpeas', 'egg', 'courgette', 'orange'].includes(x.f))) {
    const f = food(l.f);
    if (f.u === 'g') assert.ok(near(f.q!, l.q! / 2 + (f.q! - l.q! / 2 > 0.01 ? f.q! - l.q! / 2 : 0), 0.01), l.f);
  }
  // the lines read as a cook writes them, in both languages
  assert.equal(foodLine(LIB, food('chickpeas'), 'pt'), '360 g de grão-de-bico cozido');
  assert.equal(foodLine(LIB, food('egg'), 'en'), '2 eggs');
  assert.equal(foodLine(LIB, food('orange'), 'pt'), '2 laranjas');
  // different units for one food are added in grams
  assert.deepEqual(sumFood('onion', [{ f: 'onion', q: 1, u: 'piece', g: 150 }, { f: 'onion', q: 100, u: 'g', g: 100 }]), { f: 'onion', q: 250, u: 'g', g: 250 });
  assert.deepEqual(sumFood('salt', [{ f: 'salt', q: null, u: 'taste', g: 0 }]), { f: 'salt', q: null, u: 'taste', g: 0 });
});
await test('Foods that are one of the plan’s 58 items tick that item (same groups and numbers as recomp-plan.html); the rest stay on the device', () => {
  const flat = SHOP.flatMap((g) => g.items);
  assert.equal(flat.length, SHOP_COUNT);
  assert.deepEqual(GROUP_STARTS, SHOP.reduce<number[]>((a, g, i) => (a.push(i ? a[i - 1] + SHOP[i - 1].items.length : 0), a), []));
  const words: Record<string, RegExp> = {
    sardines: /Sardinhas frescas/, mackerel: /^\{Cavala\}/, salmon: /Salmão/, 'salt-cod': /Bacalhau/, 'horse-mackerel': /Carapau/, octopus: /Polvo/, 'tuna-canned': /Atum/, 'mackerel-canned': /Cavala em azeite/,
    'chicken-thigh': /Perna de frango/, 'chicken-breast': /Peito de frango/, 'turkey-breast': /Peito de peru\} 700 g cubed/, 'turkey-mince': /peru picado/, egg: /Ovos/, 'egg-whites': /Claras/,
    'cottage-cheese': /cottage/, 'queijo-fresco-light': /Queijo fresco/, 'soy-drink': /Bebida de soja/, 'soy-yoghurt': /Iogurte de soja/, edamame: /Edamame/,
    chickpeas: /Grão-de-bico/, 'kidney-beans': /Feijão encarnado/, 'black-eyed-beans': /Feijão-frade/, 'red-lentils': /Lentilhas vermelhas/, potato: /^\{Batata\}/, 'sweet-potato': /Batata-doce/, oats: /Flocos de aveia/, 'brown-rice': /Arroz integral/, 'rye-bread': /Pão de centeio/,
    courgette: /Courgette/, squash: /Abóbora/, cauliflower: /couve-flor/, carrot: /Cenoura/, leek: /alho-francês/, onion: /^\{Cebola\}/, garlic: /\{alho\}/, spinach: /Espinafres/, 'red-pepper': /Pimentos/, tomato: /^\{Tomate\}/, cucumber: /Pepino/, broccoli: /Brócolos/, 'green-beans': /feijão-verde/, mushrooms: /Cogumelos/, parsley: /Salsa/, lemon: /limões/, ginger: /gengibre/,
    apple: /Maçãs/, orange: /Laranjas/, kiwi: /Kiwis/, berries: /Frutos vermelhos/, walnuts: /Nozes/, 'pumpkin-seeds': /Sementes de abóbora/, chia: /chia/, tahini: /Tahini/,
    'olive-oil': /Azeite/, passata: /Polpa de tomate/, 'coconut-milk': /leite de coco/, 'curry-powder': /caril/, dijon: /Mostarda Dijon/, cocoa: /cacau/,
  };
  for (const [f, re] of Object.entries(words)) assert.match(flat[FOOD_ITEM[f]], re, `${f} → item ${FOOD_ITEM[f]}`);
  for (const n of Object.values(FOOD_ITEM)) assert.ok(n >= 0 && n < SHOP_COUNT && n !== 47 && n < 53, `${n} is a food item`);
  assert.equal(productNames(flat[31]), 'Cebola · cebola roxa · alho');
  const rows = weekShopping(cases[0].out, LIB);
  assert.ok(rows.some((r) => r.item == null) && rows.some((r) => r.item != null));
  for (const r of rows) assert.equal(r.key, r.item == null ? r.foods[0].f : `p${r.item}`);
  // ticks: plan items from recomp7-shop, the rest from the device
  const shop = { [String(rows.find((r) => r.item != null)!.item)]: 1 };
  const dev = { [rows.find((r) => r.item == null)!.key]: 1 };
  assert.equal(tickedCount(rows, shop, dev), 2);
});
await test('Every week’s list adds up every food the week’s dishes use (no food lost, water left out)', () => {
  for (const c of cases.slice(0, 30)) {
    const rows = weekShopping(c.out, LIB);
    const listed = new Set(rows.flatMap((r) => r.foods.map((f) => f.f)));
    for (const d of c.out.days) for (const s of d.slots) {
      const r = s.main?.kind === 'recipe' ? byId.get(s.main.id) : undefined;
      for (const l of r?.ing ?? V7_LINES[r?.id ?? ''] ?? []) if (l.f !== 'water') assert.ok(listed.has(l.f === 'courgette-noodles' ? 'courgette' : l.f), `${l.f} of ${r!.id}`);
    }
    assert.ok(!listed.has('water'));
  }
});

// ================================================================ 6. recomp7-shop and LucidField
console.log('Shopping ticks in recomp7-shop, through LucidField’s own code');
const FIX = read('tests/fixtures/lucidfield-sync.json');
const VALUES = JSON.parse(read('tests/fixtures/lucidfield-values.json')) as Record<string, string>;
const OTHER = Object.keys(JSON.parse(FIX).keys).filter((k) => k !== 'recomp-log-v1' && k !== 'recomp7-shop');
const LOG = 'recomp-log-v1';
const SHOPK = 'recomp7-shop';
function hubIO(gh: MockGitHub, id: string, local: Record<string, string | null>, shopCleared = false): RoundIO {
  let lastText: string | undefined;
  return {
    async read(sha) {
      const res = await gh.fetch(`https://api.github.com/gists/${id}${sha ? '/' + sha : ''}`);
      const g = (await res.json()) as { files: Record<string, { content: string }>; history: { version: string }[] };
      lastText = g.files[FILE]?.content;
      return { text: lastText, version: g.history[0]?.version ?? null };
    },
    async write(text, ctx) {
      const why = checkWrite('lucidfield', FILE, lastText, text, Date.now(), { ...ctx, shopCleared } as LucidContext);
      if (why) throw new Error('guard: ' + why);
      const res = await gh.fetch(`https://api.github.com/gists/${id}`, { method: 'PATCH', body: JSON.stringify({ files: { [FILE]: { content: text } } }) });
      const g = (await res.json()) as { history: { version: string }[] };
      lastText = text;
      return g.history;
    },
    local: () => ({ ...local }),
    apply(next) {
      Object.assign(local, next);
    },
  };
}
const entry = (fileText: string, k: string) => JSON.stringify(JSON.parse(fileText).keys[k]);
await test('Ticking the week’s plan items: LucidField’s sync.js takes it, recomp-plan.html shows it, Notebook and Navios stay byte-for-byte', async () => {
  const rows = weekShopping(cases[7].out, LIB).filter((r) => r.item != null);
  let shop = JSON.parse(VALUES[SHOPK]) as Record<string, number>;
  for (const r of rows.slice(0, 6)) shop = tickShop(shop, r.item!, true);
  shop = tickShop(shop, Number(Object.keys(JSON.parse(VALUES[SHOPK]))[0]), false); // and one unticked
  const local = { [LOG]: VALUES[LOG], [SHOPK]: JSON.stringify(shop) };
  const r = planRound(FIX, { ...VALUES }, local, { device: 'Recomp Hub', now: 1_800_000_000_000 });
  assert.ok(r.write);
  assert.equal(checkWrite('lucidfield', FILE, FIX, r.write!, Date.now(), { base: VALUES, local }), null, 'the guard accepts it');
  for (const k of OTHER) assert.equal(entry(r.write!, k), entry(FIX, k), `${k} unchanged`);
  for (const k of OTHER) assert.ok(r.write!.includes(JSON.stringify(k) + ':' + entry(FIX, k)), `${k} same bytes, same place`);
  assert.deepEqual(Object.keys(JSON.parse(r.write!).keys), Object.keys(JSON.parse(FIX).keys));
  const gh = new MockGitHub();
  const id = gh.create('LucidField sync', { [FILE]: r.write! });
  const lf = device(gh, VALUES);
  lf.storage.setItem('lucidfield-sync:meta', JSON.stringify({ token: 'ghp_x', gistId: id, device: 'POCO', base: VALUES }));
  const res = await lf.sync();
  assert.equal(res.error, undefined);
  assert.equal(lf.storage.getItem(SHOPK), JSON.stringify(shop));
  for (const k of OTHER) assert.equal(lf.storage.getItem(k), VALUES[k]);
  const p = await page('recomp-plan.html', lf.storage.dump());
  const boxes = [...p.window.document.querySelectorAll<HTMLInputElement>('#shopList input[type=checkbox]')];
  assert.equal(boxes.length, SHOP_COUNT);
  assert.deepEqual(boxes.map((b, i) => (b.checked ? i : -1)).filter((i) => i >= 0), Object.keys(shop).map(Number).sort((a, b) => a - b));
  p.close();
});
await test('Random tick changes (tick, untick, both devices) all merge through sync.js with every other key byte-identical', async () => {
  const r = rngOf(9);
  const items = [...new Set(Object.values(FOOD_ITEM))];
  for (let n = 0; n < 40; n++) {
    let shop = JSON.parse(VALUES[SHOPK]) as Record<string, number>;
    for (let k = 0; k < 1 + Math.floor(r() * 6); k++) shop = tickShop(shop, items[Math.floor(r() * items.length)], r() < 0.7);
    if (!Object.keys(shop).length) shop = tickShop(shop, items[0], true);
    const gh = new MockGitHub();
    const id = gh.create('LucidField sync', { [FILE]: FIX });
    const local: Record<string, string | null> = { [LOG]: VALUES[LOG], [SHOPK]: JSON.stringify(shop) };
    await runRound(hubIO(gh, id, local), { ...VALUES }, { device: 'Recomp Hub' });
    const after = gh.current(id)[FILE];
    for (const k of OTHER) assert.equal(entry(after, k), entry(FIX, k));
    assert.equal(JSON.parse(after).keys[SHOPK].value, JSON.stringify(shop));
    const lf = device(gh, VALUES);
    lf.storage.setItem('lucidfield-sync:meta', JSON.stringify({ token: 'ghp_x', gistId: id, device: 'POCO', base: VALUES }));
    await lf.sync();
    assert.equal(lf.storage.getItem(SHOPK), JSON.stringify(shop));
  }
});
await test('Clear all ticks in the week’s list empties recomp7-shop only with the clear mark (D9), as in Recomp › Shopping', async () => {
  const gh = new MockGitHub();
  const id = gh.create('LucidField sync', { [FILE]: FIX });
  await runRound(hubIO(gh, id, { [LOG]: VALUES[LOG], [SHOPK]: '{}' }, true), { ...VALUES });
  assert.equal(JSON.parse(gh.current(id)[FILE]).keys[SHOPK].value, '{}');
  const gh2 = new MockGitHub();
  const id2 = gh2.create('LucidField sync', { [FILE]: FIX });
  await assert.rejects(runRound(hubIO(gh2, id2, { [LOG]: VALUES[LOG], [SHOPK]: '{}' }), { ...VALUES }), /guard/);
  const shop = read('src/modules/meals/ui/views/Shop.svelte');
  assert.ok(shop.includes('recomp.toggleShop(r.item, on)') && shop.includes('recomp.clearShop()'), 'ticks go through the Recomp store (recomp7-shop, synced with the guard)');
  assert.ok(!/localStorage|recomp7-shop|writeGist|gistio/.test(shop.replace(/\/\/.*$/gm, '')), 'nothing else writes it');
  assert.ok(read('src/modules/meals/lib/week.svelte.ts').includes('localStorage.setItem(WEEK_KEY'), 'the other ticks stay on the device');
});

// ================================================================ 7. tea, fun, storage, screens
console.log('Tea pairing, streaks, storage, screens');
await test('Every meal’s tea respects the caffeine cut-off (caffeine-free after it and on night shifts) and is one of Steep’s teas', () => {
  const r = rngOf(3);
  const cuisines = [null, ...new Set(LIB.recipes.map((x) => x.cuisine))];
  const day0 = new Date('2026-11-16T00:00').getTime();
  for (let i = 0; i < 2000; i++) {
    const now = day0 + Math.floor(r() * 48) * 1_800_000;
    const cutoff = r() < 0.8 ? day0 + (10 + Math.floor(r() * 12)) * 3_600_000 : null;
    const m: Moment = { now, cutoff, dinner: r() < 0.7 ? day0 + 19 * 3_600_000 : null, bed: r() < 0.5 ? day0 + 23 * 3_600_000 : null, nightShift: r() < 0.15, favs: r() < 0.3 ? ['assam', 'chamomile'] : [] };
    const c = cuisines[Math.floor(r() * cuisines.length)];
    const p = pairTea(m, c, c ? ['spicy'] : []);
    assert.ok(teaById(p.id), p.id);
    assert.ok(fitsCaffeine(p.why, p.id), `${p.id} at ${new Date(now).toISOString()} (${p.why})`);
    if (p.why !== 'day') assert.ok(caffeineFree(teaById(p.id)!));
    if (p.why === 'night') assert.ok([...NIGHT_TEAS, 'chamomile'].includes(p.id));
    if (p.why === 'evening') assert.ok(CRAVING_TEAS.includes(p.id));
  }
  // a dish's tea: Azores green with Portuguese food before the cut-off, lemon verbena after it
  const base: Moment = { now: day0 + 13 * 3_600_000, cutoff: day0 + 15 * 3_600_000, dinner: day0 + 20 * 3_600_000, bed: null, nightShift: false, favs: [] };
  assert.equal(pairTea(base, 'portuguese').id, 'azoresgreen');
  assert.equal(pairTea({ ...base, now: day0 + 16 * 3_600_000 }, 'portuguese').id, 'lemonverbena');
  assert.notEqual(pairTea(base, 'portuguese', [], ['azoresgreen']).id, 'azoresgreen', 'another tea for the day’s next meal');
  assert.ok(read('src/modules/meals/lib/pairing.ts').includes("from '../../tea/lib/suggest.ts'"));
});
await test('Streaks, unlocks and "on plan" days', () => {
  let s = emptyWeeks();
  for (const d of ['2026-11-14', '2026-11-15']) for (const sl of ['Breakfast', 'Lunch', 'Dinner'] as const) s = markEaten(s, d, sl, null, true).s;
  assert.equal(streak(s.eaten, '2026-11-16'), 2, 'today not done yet: the run ends yesterday');
  const r1 = markEaten(s, '2026-11-16', 'Breakfast', 'mdb-53045', true);
  assert.equal(r1.unlocked, 'mdb-53045', 'the first time unlocks the dish');
  assert.equal(markEaten(r1.s, '2026-11-16', 'Lunch', 'mdb-53045', true).unlocked, null, 'only once');
  s = r1.s;
  for (const sl of ['Lunch', 'Dinner'] as const) s = markEaten(s, '2026-11-16', sl, null, true).s;
  assert.equal(streak(s.eaten, '2026-11-16'), 3);
  assert.ok(onPlan(['Breakfast', 'Dinner'], ['Breakfast', 'Dinner', 'Snack']), 'a day without a lunch slot needs only what it had');
  assert.ok(!onPlan(['Breakfast']));
  s = markEaten(s, '2026-11-15', 'Lunch', null, false).s;
  assert.equal(streak(s.eaten, '2026-11-16'), 1, 'unticking breaks the run');
});
await test('Weeks, history (3 weeks), ticks and streaks stay on this device: no sync, no Gist files (D3)', () => {
  assert.equal(WEEK_KEY, 'recomphub.meals.week');
  const s = emptyWeeks();
  for (const w of ['2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16']) s.weeks[w] = { ...newWeek(w), plan: { ...cases[0].out, weekStart: w, theme: 'ocean' } };
  s.ticks['2026-11-09'] = { fennel: 1 };
  s.eaten['2026-08-01'] = ['Lunch'];
  const p = prune(s, '2026-11-16');
  assert.deepEqual(Object.keys(p.weeks), ['2026-11-16']);
  assert.deepEqual(p.history.map((h) => h.week), ['2026-11-09', '2026-11-02', '2026-10-26'], 'the last 3 weeks are kept');
  assert.deepEqual(p.history[0].ids, weekIds(cases[0].out));
  assert.deepEqual(p.ticks, {});
  assert.deepEqual(p.eaten, {});
  assert.deepEqual(loadWeeks('nonsense'), emptyWeeks());
  assert.deepEqual(loadWeeks(JSON.stringify(p)).history.length, 3);
  for (const f of ['lib/week.svelte.ts', 'lib/weekdata.ts', 'lib/generator.ts', 'lib/shopping.ts', 'ui/views/Week.svelte', 'ui/views/Shop.svelte', 'ui/views/Swap.svelte', 'ui/WeekSlot.svelte']) {
    const code = read('src/modules/meals/' + f).replace(/\/\/.*$/gm, '');
    assert.ok(!/from '[^']*(?:gistio|github|syncrun|guard|syncplan)[^']*'/.test(code), `${f} reaches a Gist`);
  }
});
await test('Screens: Week first in Meals, the shopping list in Meals, today’s meals on Today with a tea each; themes in both languages', () => {
  const sub = read('src/ui/SubNav.svelte');
  assert.ok(sub.indexOf("['week', 'Week'") < sub.indexOf("['library', 'Library'") && sub.includes("['shop', 'Shopping'"));
  assert.ok(read('src/modules/meals/lib/ui.svelte.ts').includes("view: View = $state('week')"));
  // since Phase 7 Today's meals are the dashboard's meal card (the active day: the night that began
  // yesterday until its last meal)
  const today = read('src/ui/views/Today.svelte');
  assert.ok(today.includes('<MealCard ') && !today.includes('<TodayMeals'));
  const tp = read('src/ui/today/MealCard.svelte');
  assert.ok(tp.includes('dayTeas(day, times)') && read('src/lib/todaydata.svelte.ts').includes('week.days(weekStart(date))'), 'Shifts’ times and a tea each');
  assert.ok(read('src/modules/meals/lib/dish.ts').includes('pairTea('));
  const ws = read('src/modules/meals/ui/WeekSlot.svelte');
  for (const f of ['onShift', 'nightBox', 'early', 'batchCook', 'leftover', 'postWorkout', 'mainMeal', 'light', 'smallPlate', 'fav', 'fresh', 'theme']) assert.ok(ws.includes(`case '${f}':`), `a label for ${f}`);
  assert.ok(read('src/modules/meals/ui/views/Week.svelte').includes('<SunPath'), 'a day on the Circadian sun-path');
  for (const t of THEMES) assert.ok(t.name.en && t.name.pt && t.desc.en && t.desc.pt && t.name.en !== t.name.pt, t.id);
  for (const b of BLOCKS) assert.ok(b.name.en && b.name.pt && b.name.en !== b.name.pt && b.from.pt, b.id);
  const css = read('src/modules/meals/meals.css').replace(/\.meals \.credit(?: a)? \{[^}]*\}/g, '');
  assert.deepEqual(css.match(/#[0-9a-f]{3,8}\b|rgba?\(/gi) ?? [], [], 'theme colours only');
});
await test('The workflows: the generator tests run in CI, no upload-artifact without retention-days: 1', () => {
  assert.ok(read('package.json').includes('scripts/generator.test.ts'));
  for (const f of ['recomp-hub.yml', 'recomp-hub-recipes.yml']) {
    const wf = readFileSync(join(root, '../.github/workflows', f), 'utf8');
    for (const m of wf.matchAll(/uses:\s*actions\/upload-artifact[\s\S]*?(?=\n\s*- |\n\S|$)/g)) assert.match(m[0], /retention-days:\s*1\b/);
  }
  assert.ok(BAND <= 0.05);
});

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
