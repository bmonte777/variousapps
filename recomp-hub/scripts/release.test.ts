// Phase 7 (Today dashboard, notifications, first run, release) — run in CI before every build:
//   node --experimental-strip-types --no-warnings scripts/release.test.ts
//
//  1. The Today dashboard's pure code (src/lib/todaydash.ts) on rosters planned by ShiftClock's own
//     engine and weeks made by the generator: the active day on night shifts (22–06 and 00–08),
//     now / next / later, what's eaten and what's left, the week strip, which card comes first.
//  2. Every alarm and notification (src/lib/notices.ts): ids never collide (Shifts, Workouts, Tea,
//     Tests — on random rosters, and with hash collisions forced), labels follow the language, and
//     "who rings" (D7) holds with and without the standalone apps; the Test buttons and the native
//     sides (Android plugin, Windows notify_at).
//  3. The screens: both layouts, every card links to its module, EN/PT, theme colours only; first
//     run; lazy loading; the version in Settings › About; the user guide; the release workflow.

import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { summarize } from '../src/lib/daysum.ts';
import { activeDay, cardScores, fuel, left, nowNext, phoneOrder, until, weekStrip, wideOrder, MEAL_DUE, type CardId, type DashItem, type MealPoint, type Urgency } from '../src/lib/todaydash.ts';
import { assignIds, fnv, hubNotices, hubRings, ID, shiftIdOf, shiftNotices, teaNotice, TEST_DELAY, TEST_KINDS, testNotice, whoRings, workoutIdOf, workoutNotices, workoutText, type Notice, type Tr } from '../src/lib/notices.ts';
import { makeTx } from '../src/lib/txcore.ts';
import { PT_ENGINE } from '../src/i18n/pt-engine.ts';
import { PT_HUB } from '../src/i18n/pt-hub.ts';
import { PT_TRACK } from '../src/i18n/pt-track.ts';
import { PT_MEALS } from '../src/i18n/pt-meals.ts';
import { PT_PHRASES } from '../src/i18n/pt-phrases.ts';
import { PT_RECOMP } from '../src/i18n/pt-recomp.ts';
import { PT_TEA } from '../src/i18n/pt-tea.ts';
import { mealDayFrom } from '../src/modules/recomp/lib/plan.ts';
import { buildPlan, type EngineInput } from '../src/modules/shiftclock/lib/engine.ts';
import { defaultTypes, DEFAULT_PLAN, type DayPlan, type RosterDay } from '../src/modules/shiftclock/lib/models.ts';
import { DEFAULT_ALERTS } from '../src/modules/shiftclock/lib/syncedsettings.ts';
import { addDays, at } from '../src/modules/shiftclock/lib/time.ts';
import type { PlanEntry } from '../src/modules/kettle/lib/models.ts';
import { dayIn } from '../src/modules/meals/lib/dayin.ts';
import { generateWeek, type WeekOut } from '../src/modules/meals/lib/generator.ts';
import { onPlan } from '../src/modules/meals/lib/weekdata.ts';
import type { Library } from '../src/modules/meals/lib/types.ts';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const readRepo = (p: string) => readFileSync(join(root, '..', p), 'utf8');
const LIB: Library = JSON.parse(read('src/modules/meals/data/recipes.json'));
const TYPES = defaultTypes(1);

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

// translators as the app builds them (tr.svelte.ts › L, tx), for either language
function fill(s: string, vars: (string | number)[]): string {
  return s.replace(/\{(\d+)\}/g, (m, i) => (Number(i) >= vars.length ? m : String(vars[Number(i)])));
}
const Len: Tr = (en, ...v) => fill(en, v);
const Lpt: Tr = (en, ...v) => fill(PT_PHRASES[en] ?? PT_RECOMP[en] ?? PT_TEA[en] ?? PT_MEALS[en] ?? PT_HUB[en] ?? en, v);
const txPt = makeTx(PT_PHRASES, PT_ENGINE);
const txEn = (s: string) => s;

// ---------------------------------------------------------------- rosters (ShiftClock's own engine)
type K = 'D' | 'N' | 'Z' | 'F';
/** D = day 06–14, N = night 22–06, Z = night 00–08 (the shape of Bruno's own roster), F = off. */
function roster(ws: string, pattern: K[]) {
  const days: Record<string, RosterDay> = {};
  for (let i = -4; i < 12; i++) {
    const d = addDays(ws, i);
    const k = pattern[((i % pattern.length) + pattern.length) % pattern.length];
    days[d] = k === 'D' ? { date: d, typeId: 'm', start: '06:00', end: '14:00', updatedAt: 1 } : k === 'N' ? { date: d, typeId: 'n', start: '22:00', end: '06:00', updatedAt: 1 } : k === 'Z' ? { date: d, typeId: 'n', start: '00:00', end: '08:00', updatedAt: 1 } : { date: d, typeId: 'f', updatedAt: 1 };
  }
  const input: EngineInput = { days, types: Object.fromEntries(TYPES.map((t) => [t.id, t])), plan: { ...DEFAULT_PLAN } };
  const plans = buildPlan(input, addDays(ws, -3), addDays(ws, 10));
  const sum = (date: string) => summarize(date, plans.filter((p) => p.date >= addDays(date, -1) && p.date <= addDays(date, 1)));
  const din = [...Array(7).keys()].map((i) => dayIn(addDays(ws, i), mealDayFrom(addDays(ws, i), sum), sum(addDays(ws, i)), []));
  const week = generateWeek({ weekStart: ws, seed: 11, days: din, targets: { kcal: 2500, prot: 185, protMeal: 45 }, recipes: LIB.recipes, prefs: { ratings: {}, favs: [], tried: [] }, history: [], theme: null });
  return { plans, sum, din, week };
}
/** The dashboard's meal points for a planned day (as todaydata.svelte.ts › mealPoints builds them). */
function points(week: WeekOut, date: string, eaten: string[] = []): MealPoint[] {
  const day = week.days.find((d) => d.date === date)!;
  return day.slots.map((s) => ({ date, slot: s.slot, key: s.key, at: s.at, main: !!s.main, eaten: eaten.includes(s.slot), kcal: s.m.kcal, p: s.m.p, c: s.m.c, f: s.m.f }));
}
function mealItems(week: WeekOut, dates: string[], eaten: Record<string, string[]> = {}): DashItem[] {
  const out: DashItem[] = [];
  const seen = new Set<string>();
  for (const date of dates) {
    const day = week.days.find((d) => d.date === date);
    for (const s of day?.slots ?? []) {
      if (!s.main || s.at == null || seen.has(`${s.slot}|${s.at}`)) continue;
      seen.add(`${s.slot}|${s.at}`);
      if (eaten[date]?.includes(s.slot)) continue;
      out.push({ kind: 'meal', key: s.key, start: s.at, title: s.slot, slot: s.slot, date });
    }
  }
  return out;
}
function shiftItems(plans: DayPlan[]): DashItem[] {
  return plans.flatMap((p) => p.items.filter((i) => ['sleep', 'nap', 'shift', 'caffeine'].includes(i.kind)).map((i) => ({ kind: i.kind as DashItem['kind'], key: i.id, start: i.start, end: i.kind === 'caffeine' ? undefined : i.end, title: i.title })));
}

const WS = '2026-11-16'; // a Monday
console.log('Today dashboard');

await test('Night 22–06: the night that began on Wednesday stays the active day after midnight, until an hour after its last meal', () => {
  const { week, plans } = roster(WS, ['D', 'D', 'N', 'N', 'N', 'F', 'F']);
  const wed = addDays(WS, 2);
  const thu = addDays(WS, 3);
  assert.equal(week.days[2].kind, 'night');
  const wedPts = points(week, wed);
  const late = wedPts.filter((m) => m.main && m.at! >= at(thu, 0)).sort((a, b) => a.at! - b.at!);
  assert.ok(late.length >= 1, 'a night has meals after midnight (the light box, the small plate)');
  const last = late[late.length - 1].at!;
  assert.equal(activeDay(at(wed, 23 * 60), wed, addDays(wed, -1), points(week, addDays(wed, -1))), wed, 'before midnight: today');
  assert.equal(activeDay(at(thu, 60), thu, wed, wedPts), wed, '01:00 on Thursday: still Wednesday’s night');
  assert.equal(activeDay(last + 30 * 60_000, thu, wed, wedPts), wed, 'half an hour after the last meal');
  assert.equal(activeDay(last + 61 * 60_000, thu, wed, wedPts), thu, 'an hour after the last meal: Thursday');
  // on the active night the on-shift box is next (or due) and the small plate after it
  const now = at(thu, 60);
  const nn = nowNext(now, [...shiftItems(plans), ...mealItems(week, [wed, thu])]);
  assert.ok(nn.current.some((i) => i.kind === 'shift'), 'on shift at 01:00');
  const meals = [...nn.current, ...(nn.next ? [nn.next] : []), ...nn.upcoming].filter((i) => i.kind === 'meal');
  assert.ok(meals.length && meals[0].date === wed, 'the next meal is the night’s own (light box / small plate)');
  const lb = week.days[2].slots.find((s) => s.slot === 'Late box')!;
  assert.ok(lb.flags.includes('light') && lb.onShift, 'Wednesday’s late box is the light box on shift');
  assert.ok(week.days[2].slots.find((s) => s.slot === 'Lunch')!.flags.includes('mainMeal'), 'and its lunch the main meal');
});

await test('Night 00–08 (Bruno’s roster shape): the shift’s meals belong to its own date, so the active day is simply today', () => {
  const { week, plans } = roster(WS, ['D', 'D', 'Z', 'Z', 'Z', 'F', 'F']);
  for (const i of [3, 4]) {
    const d = addDays(WS, i);
    for (const t of [30, 3 * 60, 9 * 60, 15 * 60, 23 * 60]) assert.equal(activeDay(at(d, t), d, addDays(d, -1), points(week, addDays(d, -1))), d, `${d} ${t}`);
  }
  // no meal sits on two planned days at the same moment, and the dashboard lists each once
  const items = mealItems(week, [addDays(WS, 3), addDays(WS, 4)]);
  const keys = items.map((i) => `${i.slot}|${i.start}`);
  assert.equal(new Set(keys).size, keys.length);
  const nn = nowNext(at(addDays(WS, 3), 2 * 60), [...shiftItems(plans), ...items]);
  assert.ok(nn.current.some((i) => i.kind === 'shift'), 'on shift at 02:00');
});

await test('Now / next / later: windows, meals due for an hour, the caffeine cut-off as a moment, duplicates once', () => {
  const t0 = at(WS, 12 * 60);
  const items: DashItem[] = [
    { kind: 'sleep', key: 's', start: t0 - 3_600_000, end: t0 + 3_600_000, title: 'Nap' },
    { kind: 'meal', key: 'm1', start: t0 - 30 * 60_000, title: 'Lunch' },
    { kind: 'meal', key: 'm0', start: t0 - MEAL_DUE - 60_000, title: 'Breakfast' },
    { kind: 'caffeine', key: 'c', start: t0 + 2 * 3_600_000, title: 'Cut-off' },
    { kind: 'workout', key: 'w', start: t0 + 3_600_000, end: t0 + 2 * 3_600_000, title: 'Strength' },
    { kind: 'workout', key: 'w', start: t0 + 3_600_000, end: t0 + 2 * 3_600_000, title: 'Strength' },
    { kind: 'shift', key: 'sh', start: t0 + 5 * 3_600_000, end: t0 + 13 * 3_600_000, title: 'Night' },
  ];
  const nn = nowNext(t0, items);
  assert.deepEqual(nn.current.map((i) => i.key), ['s', 'm1'], 'inside the window, and lunch due 30 min ago (breakfast 61 min ago is not "now")');
  assert.equal(nn.next?.key, 'w');
  assert.deepEqual(nn.upcoming.map((i) => i.key), ['c', 'sh']);
  assert.deepEqual(until(t0, t0 + 80 * 60_000), { h: 1, m: 20 });
  assert.deepEqual(until(t0, t0 - 5), { h: 0, m: 0 });
});

await test('Eaten so far and what’s left: only ticked meals count, empty slots never', () => {
  const { week } = roster(WS, ['D', 'D', 'N', 'N', 'N', 'F', 'F']);
  const pts = points(week, WS, ['Breakfast', 'Lunch']);
  const f = fuel(pts);
  const day = week.days[0];
  const main = day.slots.filter((s) => s.main);
  assert.equal(f.meals, main.length);
  assert.equal(f.ticked, 2);
  const want = main.filter((s) => s.slot === 'Breakfast' || s.slot === 'Lunch').reduce((a, s) => a + s.m.kcal, 0);
  assert.ok(Math.abs(f.eaten.kcal - want) < 1e-6);
  assert.ok(Math.abs(f.planned.kcal - main.reduce((a, s) => a + s.m.kcal, 0)) < 1e-6);
  assert.deepEqual(left(2500, 1800), { left: 700, share: 0.72, over: 0 });
  assert.deepEqual(left(2500, 2700), { left: 0, share: 1.08, over: 200 });
  assert.equal(left(2500, 9999).share, 1.2, 'the bar is capped');
  assert.deepEqual(fuel([]).eaten, { kcal: 0, p: 0, c: 0, f: 0 });
});

await test('This week: days on plan, workouts done against planned, walks', () => {
  const days = [...Array(7).keys()].map((i) => ({ date: addDays(WS, i), kind: i < 2 ? 'day' : 'off', onPlan: i === 0 || i === 2, sessionsPlanned: i % 2 ? 1 : 0, sessionsDone: i === 1 ? 1 : 0, walkMin: i < 3 ? 45 : 0 }));
  const st = weekStrip(addDays(WS, 2), days);
  assert.equal(st.onPlanDays, 2);
  assert.equal(st.daysSoFar, 3);
  assert.equal(st.sessionsPlanned, 3);
  assert.equal(st.sessionsDone, 1);
  assert.equal(st.walkMin, 135);
  assert.deepEqual(st.days.map((d) => d.today), [false, false, true, false, false, false, false]);
  assert.deepEqual(st.days.map((d) => d.future), [false, false, false, true, true, true, true]);
  // "on plan" is the generator's own rule (breakfast, lunch and dinner ticked)
  assert.ok(onPlan(['Breakfast', 'Lunch', 'Dinner']) && !onPlan(['Breakfast', 'Lunch']));
});

await test('Which card first: "now" on top; a meal due, a workout about to start or a brewing tea jump up; two columns cover every card once', () => {
  const t0 = at(WS, 12 * 60);
  const base: Urgency = { now: t0, mealAt: t0 + 5 * 3_600_000, workoutAt: null, brewing: false, weighed: true, asleep: false, wokeAt: null };
  const all: CardId[] = ['now', 'clock', 'meal', 'fuel', 'workout', 'tea', 'log', 'streak', 'week', 'sync'];
  for (const u of [base, { ...base, mealAt: t0 - 60_000 }, { ...base, workoutAt: t0 + 20 * 60_000 }, { ...base, brewing: true }, { ...base, weighed: false, wokeAt: t0 - 30 * 60_000 }, { ...base, asleep: true }]) {
    const p = phoneOrder(u);
    assert.equal(p[0], 'now');
    assert.deepEqual([...p].sort(), [...all].sort(), 'every card, once');
    const w = wideOrder(u);
    assert.deepEqual([...w.left, ...w.right].sort(), [...all].sort());
    assert.equal(w.left[0], 'now');
  }
  assert.equal(phoneOrder({ ...base, mealAt: t0 - 60_000 })[1], 'meal', 'a meal due now');
  assert.equal(phoneOrder({ ...base, workoutAt: t0 + 20 * 60_000 })[1], 'workout', 'a workout in 20 min');
  assert.equal(phoneOrder({ ...base, brewing: true })[1], 'tea', 'a tea brewing');
  assert.equal(phoneOrder({ ...base, weighed: false, wokeAt: t0 - 30 * 60_000, mealAt: t0 + 5 * 3_600_000 })[1], 'log', 'weigh in after you wake');
  assert.equal(phoneOrder(base).at(-1), 'sync');
  assert.ok(cardScores({ ...base, mealAt: t0 + 30 * 60_000 }).meal > cardScores(base).meal);
});

await test('Today’s screen: one column on the phone, two on tablet/PC, every card, every card links to its module', () => {
  const today = read('src/ui/views/Today.svelte');
  assert.ok(today.includes('phoneOrder(u)') && today.includes('wideOrder(u)') && today.includes('dash-cols'));
  for (const c of ['NowCard', 'ClockCard', 'MealCard', 'FuelCard', 'WorkoutCard', 'TodayTea', 'QuickLog', 'StreakCard', 'WeekCard', 'SyncCard']) assert.ok(today.includes(`<${c} `) || today.includes(`<${c} />`), c);
  const links: Record<string, string[]> = {
    NowCard: ["ui.go('meals')", "ui.go('workouts')", "ui.go('shifts')"],
    ClockCard: ["ui.go('shifts')"],
    MealCard: ["hub.go('meals')", "hub.go('recomp')"],
    FuelCard: ["hub.go('recomp')"],
    WorkoutCard: ["ui.go('workouts')"],
    StreakCard: ["hub.go('meals')"],
    WeekCard: ["hub.go('meals')", "hub.go('workouts')", "hub.go('recomp')"],
    SyncCard: ["ui.go('settings')"],
  };
  for (const [c, need] of Object.entries(links)) for (const n of need) assert.ok(read(`src/ui/today/${c}.svelte`).includes(n), `${c}: ${n}`);
  assert.ok(read('src/modules/tea/ui/TodayTea.svelte').includes("hub.go('tea')"));
  assert.ok(read('src/modules/recomp/ui/QuickLog.svelte').includes("hub.go('recomp')"));
  // the night that began yesterday: meals, the caffeine cut-off and the tea follow the active day
  assert.ok(today.includes('<TodayTea date={d.active} />') && today.includes('active={d.active}'));
  assert.ok(read('src/ui/today/NowCard.svelte').includes("night meals") || read('src/ui/today/MealCard.svelte').includes("{0}'s night meals"));
  // theme colours only (Day/Night and every theme come from the tokens)
  for (const f of readdirSync(join(root, 'src/ui/today'))) assert.deepEqual(read(`src/ui/today/${f}`).match(/#[0-9a-f]{3,8}\b|rgba?\(/gi) ?? [], [], f);
});

await test('Last week is kept until Monday is over (a Sunday night still shows), and still counts as the variety memory', () => {
  const ws = read('src/modules/meals/lib/week.svelte.ts');
  assert.ok(ws.includes('weekStart(addDays(today(), -1))') && ws.includes('historyBefore(ws)'));
  assert.ok(!ws.includes('this.s.history.filter((h) => h.week < ws);\n'), 'the generator gets the same history as before');
});

// ================================================================ notifications
console.log('Alarms and notifications');
function kettlePlans(ws: string, n: number, seed: number): PlanEntry[] {
  const out: PlanEntry[] = [];
  let s = seed;
  const r = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  for (let i = 0; i < n; i++) {
    const d = addDays(ws, Math.floor(r() * 14));
    out.push({ id: `p${seed}-${i}-${Math.floor(r() * 1e9).toString(36)}`, kind: 'plan', createdAt: 1, updatedAt: 1, date: d, time: `${String(6 + Math.floor(r() * 14)).padStart(2, '0')}:${r() < 0.5 ? '00' : '30'}`, what: r() < 0.3 ? 'walk' : 'session', goal: 'strength', minutes: 30, remind: true });
  }
  return out;
}
const bandOf = (id: number) => (id >= ID.test.alarm && id <= ID.test.tea ? 'test' : id === ID.tea ? 'tea' : id >= ID.workout.base && id <= ID.workout.now ? 'workouts' : 'shifts');

await test('Ids never collide: Shifts, Workouts, Tea and the Tests each keep to their own band (40 random rosters, 14 days of alerts)', () => {
  const kinds: K[] = ['D', 'N', 'Z', 'F'];
  let total = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const pat = [...Array(7)].map((_, i) => kinds[(seed * 7 + i * (seed % 5 + 1)) % 4]);
    const { plans } = roster(WS, pat);
    const now = at(addDays(WS, -3), 0);
    const all: Notice[] = [...shiftNotices(plans, DEFAULT_ALERTS, now, Len, txEn), ...workoutNotices(kettlePlans(WS, 60, seed), { remind: true, remindLead: 30 }, now, Len), teaNotice(now + 180_000, 'Sencha', Len), ...TEST_KINDS.map((k) => testNotice(k, now, Len))];
    const ids = all.map((n) => n.id);
    assert.equal(new Set(ids).size, ids.length, `seed ${seed}: no two share an id`);
    for (const n of all) {
      assert.equal(bandOf(n.id), n.source, `${n.source} ${n.id} in its band`);
      assert.ok(Number.isInteger(n.id) && n.id > 0 && n.id < 2 ** 31, 'a positive Java int');
    }
    for (const n of all.filter((x) => x.source === 'shifts')) assert.ok(n.id < ID.shift.gapLo || n.id >= ID.shift.gapHi, 'Shifts skip the 3–5 million band');
    total += all.length;
  }
  assert.ok(total > 3000, `${total} notifications checked`);
  // the bands themselves
  assert.ok(ID.workout.base >= ID.shift.gapLo && ID.workout.now < ID.tea && ID.tea < ID.test.alarm && ID.test.tea < ID.shift.gapHi);
  for (let i = 0; i < 20000; i++) {
    const v = shiftIdOf(`k${i}`);
    assert.ok(v >= 1 && v <= 2_000_000_001 && (v < 3_000_000 || v >= 5_000_000));
    const w = workoutIdOf(`k${i}`);
    assert.ok(w >= ID.workout.base && w < ID.workout.base + ID.workout.range);
  }
});

await test('A hash collision moves to the next free id instead of dropping or replacing an alarm', () => {
  const same = (_k: string, step: number) => 42 + step;
  const m = assignIds(['a', 'b', 'c', 'a'], same);
  assert.deepEqual([...m.values()], [42, 43, 44]);
  // ShiftClock used to skip a second alert whose hash matched; now both are kept
  // a crowded band (900 alerts into 1 000 ids): every alert still gets its own
  const keys = [...Array(900).keys()].map((i) => `wake|${i}`);
  const ids = assignIds(keys, (k, s) => ((shiftIdOf(k) + s) % 1000) + 1);
  assert.equal(new Set(ids.values()).size, 900);
});

await test('The same alert at the same moment is scheduled once (ShiftClock’s rule), and only the ones still ahead', () => {
  const { plans } = roster(WS, ['N', 'N', 'F', 'D', 'D', 'F', 'F']);
  const now = at(WS, 9 * 60);
  const list = shiftNotices([...plans, ...plans], DEFAULT_ALERTS, now, Len, txEn);
  assert.equal(new Set(list.map((n) => n.key)).size, list.length);
  assert.ok(list.every((n) => n.at > now + 15_000));
  assert.ok(list.some((n) => n.fullScreen && n.kind === 'wake'), 'the wake-up is a full-screen alarm');
  const off = shiftNotices(plans, { ...DEFAULT_ALERTS, wake: { mode: 'off', lead: 0 } }, now, Len, txEn);
  assert.ok(!off.some((n) => n.kind === 'wake'), 'an alert turned off is not scheduled');
  const lead = shiftNotices(plans, { ...DEFAULT_ALERTS, bed: { mode: 'notify', lead: 15 } }, now, Len, txEn).find((n) => n.kind === 'bed')!;
  assert.ok(lead.title.endsWith(' (in 15 min)'));
});

await test('Labels follow the language: every Shifts alert, workout reminder, tea alert and test in Portuguese, nothing left in English', () => {
  const { plans } = roster(WS, ['D', 'D', 'N', 'N', 'Z', 'F', 'F']);
  const now = at(addDays(WS, -3), 0);
  const en = shiftNotices(plans, DEFAULT_ALERTS, now, Len, txEn);
  const pt = shiftNotices(plans, DEFAULT_ALERTS, now, Lpt, txPt);
  assert.equal(en.length, pt.length);
  assert.ok(en.length > 50);
  for (let i = 0; i < en.length; i++) {
    assert.equal(en[i].id, pt[i].id, 'the language never changes an id');
    assert.notEqual(pt[i].title, en[i].title, `"${en[i].title}" has Portuguese`);
  }
  const kp = kettlePlans(WS, 20, 3);
  const wEn = workoutNotices(kp, { remind: true, remindLead: 30 }, now, Len);
  const wPt = workoutNotices(kp, { remind: true, remindLead: 30 }, now, Lpt);
  for (let i = 0; i < wEn.length; i++) {
    assert.notEqual(wPt[i].title, wEn[i].title);
    assert.ok(wPt[i].body.startsWith('Daqui a 30 min') || wPt[i].body.includes('30'), wPt[i].body);
  }
  assert.equal(workoutText(kp[0], 0, Lpt).body.split(' · ')[0], Lpt('Now'));
  assert.notEqual(teaNotice(0, 'Sencha', Lpt).title, teaNotice(0, 'Sencha', Len).title);
  for (const k of TEST_KINDS) {
    const a = testNotice(k, 0, Len);
    const b = testNotice(k, 0, Lpt);
    assert.ok(a.title !== b.title && a.body !== b.body, k);
    assert.equal(a.at, TEST_DELAY);
    assert.equal(TEST_DELAY, 10_000);
  }
  // the app passes its own translators (and re-plans when the language changes)
  const al = read('src/modules/shiftclock/lib/alarms.svelte.ts');
  assert.ok(al.includes('shiftNotices(plans, synced.alerts, now, L, tx)'));
  assert.ok(read('src/modules/kettle/lib/notify.ts').includes('workoutNotices(plans, settings, Date.now(), L)'));
  const app = read('src/App.svelte');
  assert.ok(/void settings\.lang;[\s\S]*?reschedule\(\);[\s\S]*?rescheduleWorkoutReminders\(\);/.test(app), 'alarms re-planned in the new language');
  assert.ok(al.includes("chAlarm: L('Shift alarms')"), 'the Android channels and the alarm screen’s buttons too');
});

await test('Who rings (D7): with and without the standalone ShiftClock and Kettle', () => {
  const { plans } = roster(WS, ['D', 'N', 'N', 'F', 'D', 'D', 'F']);
  const now = at(addDays(WS, -3), 0);
  const all = [...shiftNotices(plans, DEFAULT_ALERTS, now, Len, txEn), ...workoutNotices(kettlePlans(WS, 10, 9), { remind: true, remindLead: 30 }, now, Len), teaNotice(now + 60_000, 'Sencha', Len)];
  const count = (inst: { shiftclock: boolean; kettle: boolean }) => {
    const l = hubNotices(all, inst);
    return { s: l.filter((n) => n.source === 'shifts').length, w: l.filter((n) => n.source === 'workouts').length, t: l.filter((n) => n.source === 'tea').length };
  };
  const ns = all.filter((n) => n.source === 'shifts').length;
  const nw = all.filter((n) => n.source === 'workouts').length;
  assert.ok(ns > 0 && nw > 0);
  assert.deepEqual(count({ shiftclock: false, kettle: false }), { s: ns, w: nw, t: 1 }, 'neither installed: the hub rings everything');
  assert.deepEqual(count({ shiftclock: true, kettle: false }), { s: 0, w: nw, t: 1 }, 'ShiftClock installed: it rings the Shifts alarms');
  assert.deepEqual(count({ shiftclock: false, kettle: true }), { s: ns, w: 0, t: 1 }, 'Kettle installed: it rings the workout reminders');
  assert.deepEqual(count({ shiftclock: true, kettle: true }), { s: 0, w: 0, t: 1 }, 'both installed: only the hub’s own tea timer');
  assert.deepEqual(whoRings({ shiftclock: true, kettle: false }), { shifts: 'ShiftClock', workouts: 'Recomp Hub', tea: 'Recomp Hub' });
  assert.ok(hubRings('test', { shiftclock: true, kettle: true }), 'the Test buttons always ring');
  // the app: decided before anything is scheduled, re-planned when it changes, cancelled when quiet
  const al = read('src/modules/shiftclock/lib/alarms.svelte.ts');
  assert.ok(al.includes('alarmState.quiet = standalone.shiftclock;') && al.includes('await ShiftAlarm.cancelAll();'));
  assert.ok(al.includes('if (standalone.shiftclock) return; // the standalone ShiftClock rings here'), 'Windows tray loop quiet too');
  const kn = read('src/modules/kettle/lib/notify.ts');
  assert.ok(kn.includes('if (!settings.remind || standalone.kettle) return 0;') && kn.includes('if (!settings.remind || standalone.kettle) return;'));
  const app = read('src/App.svelte');
  assert.ok(app.indexOf('await checkStandalone();') < app.indexOf('bootShifts();') && app.includes('onStandaloneChange('));
  // Android looks the packages up (declared in <queries>); Windows the install folders
  const man = read('android/app/src/main/AndroidManifest.xml');
  for (const p of ['pt.brunomonte.shiftclock', 'pt.brunomonte.kettle']) {
    assert.ok(man.includes(`<package android:name="${p}"`), `${p} in <queries>`);
    assert.ok(read('android/app/src/main/java/pt/brunomonte/recomphub/ShiftAlarmPlugin.java').includes(`has("${p}")`));
  }
  assert.ok(read('src-tauri/src/lib.rs').includes('fn standalone_installed('));
});

await test('Settings › Alarms and reminders › Test: one button per kind, a sample in 10 s through the real path on Android and Windows', () => {
  const st = read('src/ui/views/Settings.svelte');
  assert.ok(st.includes('{#each TEST_KINDS as k (k)}') && st.includes('fireTest(k)'));
  assert.deepEqual(TEST_KINDS, ['alarm', 'reminder', 'workout', 'tea']);
  const tn = read('src/lib/testnotify.ts');
  assert.ok(tn.includes('ShiftAlarm.test({') && tn.includes('id: n.id'), 'Android: alarm and reminder through the native plugin');
  assert.ok(tn.includes('LocalNotifications.schedule(') && tn.includes('allowWhileIdle: true'), 'Android: workout and tea through Local Notifications');
  assert.ok(tn.includes("invoke('notify_at', { atMs: n.at"), 'Windows: the native one-off timer');
  const java = read('android/app/src/main/java/pt/brunomonte/recomphub/ShiftAlarmPlugin.java');
  assert.ok(java.includes('call.getInt("id", 4800001)') && !java.includes('1999999999'), 'the plugin uses the test’s own id');
  assert.equal(ID.test.alarm, 4800001);
  const rs = read('src-tauri/src/lib.rs');
  assert.ok(rs.includes('fn notify_at(') && /generate_handler!\[[^\]]*\bnotify_at\b/.test(rs));
  assert.ok(read('src-tauri/capabilities/default.json').includes('notification'), 'the notification permission');
});

// ================================================================ screens, first run, release
console.log('Portuguese, first run, release');
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const srcFiles = walk(join(root, 'src')).filter((p) => /\.(ts|svelte)$/.test(p));
const literal = new Set<string>();
for (const f of srcFiles) for (const m of readFileSync(f, 'utf8').matchAll(/\bL\(\s*(?:'((?:\\.|[^'\\])*)'|"([^"]*)")/g)) literal.add((m[1] ?? m[2]).replace(/\\'/g, "'"));

await test('Every phrase of the new screens has Portuguese; none is left over or repeats another module’s', () => {
  const missing = [...literal].filter((k) => !(k in PT_PHRASES) && !(k in PT_RECOMP) && !(k in PT_TEA) && !(k in PT_MEALS) && !(k in PT_HUB) && !(k in PT_TRACK));
  assert.deepEqual(missing, []);
  assert.deepEqual(Object.keys(PT_HUB).filter((k) => !literal.has(k)), [], 'left over');
  assert.deepEqual(Object.keys(PT_HUB).filter((k) => k in PT_PHRASES || k in PT_RECOMP || k in PT_TEA || k in PT_MEALS), [], 'repeats');
  for (const [en, pt] of Object.entries(PT_HUB)) {
    const ph = (s: string) => (s.match(/\{\d+\}/g) ?? []).sort().join();
    assert.equal(ph(pt), ph(en), `placeholders: ${en}`);
  }
  assert.ok(read('src/lib/tr.svelte.ts').includes('PT_HUB[en]'));
});

await test('First run: Language → Connect → optional Spoonacular key → Today; installs from before skip it', () => {
  const w = read('src/ui/views/Welcome.svelte');
  for (const s of ["L('Pick your language')", 'onclick={connect}', 'discover.setKey(key)', "patchSettings({ setupDone: true })", "ui.go('today')", "L('Skip for now')"]) assert.ok(w.includes(s), s);
  const st = read('src/lib/settings.svelte.ts');
  assert.ok(st.includes('setupDone: false') && st.includes('if (s.setupDone === undefined) out.setupDone = true;'));
  assert.ok(read('src/App.svelte').includes('{#if firstRun}<Welcome />'));
});

await test('Startup: Today loads at once, every module’s screens and Settings load when first opened', () => {
  const app = read('src/App.svelte');
  for (const m of ["import('./ui/views/Settings.svelte')", "import('./modules/shiftclock/Shifts.svelte')", "import('./modules/kettle/Workouts.svelte')", "import('./modules/recomp/Recomp.svelte')", "import('./modules/tea/Tea.svelte')", "import('./modules/meals/Meals.svelte')"]) assert.ok(app.includes(m), m);
  for (const m of ["from './modules/shiftclock/Shifts.svelte'", "from './modules/meals/Meals.svelte'", "from './ui/views/Settings.svelte'"]) assert.ok(!app.includes(m), `${m} not loaded at startup`);
  assert.ok(app.includes('{:then m}<m.default />') && app.includes("t('common.loading')"));
});

await test('Settings › About: the version, the user guide (in the app and as a file); the guide in both languages with Day/Night', () => {
  const st = read('src/ui/views/Settings.svelte');
  assert.ok(st.includes('__APP_VERSION__') && st.includes("t('settings.version', { v: version, platform: platformName })"));
  assert.ok(st.includes('<Guide ') && st.includes('saveFile(GUIDE_FILE'));
  assert.ok(read('vite.config.ts').includes('RECOMP_HUB_VERSION'));
  const g = read('docs/user-guide.html');
  assert.ok(g.includes('<html lang="en" data-lang="en" data-mode="auto">'), 'the opening tag the app swaps for the language and mode');
  for (const id of ['setup', 'day-shift', 'night-shift', 'week', 'discover', 'export', 'standalone', 'troubleshooting']) {
    assert.ok(g.includes(`id="en-${id}"`) && g.includes(`id="pt-${id}"`), `${id} in both languages`);
  }
  assert.ok(/data-mode/.test(g) && g.includes('toggle'), 'a Day/Night toggle');
  assert.ok(!/\b(npm|npx|git |cd |sudo |powershell|cmd\.exe|terminal)\b/i.test(g.replace(/<script[\s\S]*?<\/script>/g, '')), 'point-and-click only');
  assert.ok(read('README.md').includes('docs/user-guide.html'));
});

await test('Release 1.0: versions, the workflow (Phase 7 tests in CI, short-lived uploads), Hangar’s build number', () => {
  assert.equal(JSON.parse(read('package.json')).version, '1.0.0');
  assert.equal(JSON.parse(read('src-tauri/tauri.conf.json')).version, '1.0.0');
  const gradle = read('android/app/build.gradle');
  assert.ok(/versionName "1\.0\.\$\{buildNumber\}"/.test(gradle) && gradle.includes('versionCode buildNumber'), 'Android 1.0.<build>, versionCode = the build (Hangar compares it)');
  const wf = readRepo('.github/workflows/recomp-hub.yml');
  assert.ok(wf.includes('RECOMP_HUB_VERSION: 1.0.${{ github.run_number }}'));
  assert.ok(read('package.json').includes('scripts/release.test.ts') && read('package.json').includes('scripts/sidebyside.test.ts'));
  for (const f of ['recomp-hub.yml', 'recomp-hub-recipes.yml']) {
    const y = readRepo(`.github/workflows/${f}`);
    const uploads = y.split('uses: actions/upload-artifact').length - 1;
    const kept = y.split('retention-days: 1').length - 1;
    assert.ok(kept >= uploads, `${f}: every upload-artifact keeps retention-days: 1`);
  }
});

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
