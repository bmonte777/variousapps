// Shift Recomp Plan v7's numbers as pure functions:
//  - calc(): the "Your numbers" calculator, copied from recomp-plan.html unchanged;
//  - scaleAdvice(): the plan's "Adjusting the number" table applied to the 7-day average in your
//    Recomp log (the plan asks you to judge it by hand; Recomp Hub reads the log for you);
//  - mealTimes(): the plan's five meal slots placed at the meal times Shifts (ShiftClock) gives today.

import { addDays, avg7, diffDays, type Log } from './log.ts';
import type { Slot } from './plandata.ts';
import type { DaySummary } from '../../../lib/daysum.ts';

// ---------------------------------------------------------------- calculator (recomp-plan.html)
export interface CalcIn {
  weight: number;
  height: number;
  age: number;
  goal: number;
  walk: number; // min/week
  lift: number; // sessions/week
  job: number; // 1.15 | 1.25 | 1.35
  pace: number; // kg/week
}
export const CALC_DEFAULTS: CalcIn = { weight: 110, height: 182, age: 48, goal: 92, walk: 450, lift: 3, job: 1.25, pace: 0.5 };
export const JOBS: [number, string][] = [
  [1.15, 'Mostly sitting or driving'],
  [1.25, 'Mixed: some standing and walking'],
  [1.35, 'Mostly on my feet'],
];
export const PACES: [number, string][] = [
  [0.25, 'Gentle · 0.25 kg/week'],
  [0.5, 'Steady · 0.5 kg/week'],
  [0.75, 'Faster · 0.75 kg/week'],
];
/** The menu is written at this many kcal. */
export const MENU_KCAL = 2500;

export interface CalcOut {
  bmr: number;
  maint: number;
  target: number;
  prot: number;
  protMeal: number;
  fat: number;
  sat: number;
  carb: number;
  toLose: number;
  weeks: number;
  /** weeks + planned breaks, for the goal date */
  breaks: number;
  /** target − 2,500: how far from the written menu */
  diff: number;
  /** how many 150 kcal swaps a day (positive = add, negative = remove, 0 = follow the menu) */
  swaps: number;
}

const r50 = (x: number) => Math.round(x / 50) * 50;
const r5 = (x: number) => Math.round(x / 5) * 5;

export function calc(i: CalcIn): CalcOut {
  const { weight: w, height: h, age: a, goal: g, walk, lift, job, pace } = i;
  const bmr = 10 * w + 6.25 * h - 5 * a + 5;
  const walkK = ((3 * 3.5 * w) / 200) * walk / 7;
  const liftK = ((4 * 3.5 * w) / 200) * 50 * lift / 7;
  const maint = bmr * job + walkK + liftK;
  const target = Math.max(r50(maint - (pace * 7700) / 7), r50(bmr * 1.1));
  const prot = r5(2.0 * Math.min(g, w));
  const fat = Math.round((target * 0.32) / 9);
  const carb = Math.max(0, Math.round((target - prot * 4 - fat * 9 - 100) / 4));
  const sat = Math.round((target * 0.07) / 9);
  const toLose = Math.max(0, w - g);
  const weeks = Math.ceil(toLose / pace);
  const breaks = (weeks > 12 ? 1 : 0) + (weeks > 24 ? 2 : 0);
  const diff = target - MENU_KCAL;
  return {
    bmr,
    maint,
    target,
    prot,
    protMeal: r5(prot * 0.25),
    fat,
    sat,
    carb,
    toLose,
    weeks,
    breaks,
    diff,
    swaps: Math.abs(diff) <= 150 ? 0 : diff > 0 ? Math.round(diff / 150) : -Math.round(-diff / 150),
  };
}
export { r50 };

/** The goal date the calculator shows: today + (weeks + breaks) weeks. */
export function goalDate(out: CalcOut, from = new Date()): Date {
  const d = new Date(from);
  d.setDate(d.getDate() + (out.weeks + out.breaks) * 7);
  return d;
}

// ---------------------------------------------------------------- the scale (section 01's table)
export type AdviceRow = 'early' | 'onPace' | 'slow' | 'fast' | 'waist' | 'unclear' | 'none';
export interface Advice {
  row: AdviceRow;
  /** kcal to add (+150), remove (−150) or 0 */
  kcal: number;
  /** weeks since the first weigh-in */
  week: number;
  /** average weekly change of the 7-day average over the last 3 weeks (negative = losing) */
  rate: number | null;
  /** waist change over the same weeks, cm (null when not logged) */
  waist: number | null;
}

function waistNear(log: Log, k: string, span = 6): number | null {
  for (let i = 0; i <= span; i++) {
    const d = log.days[addDays(k, -i)];
    if (d && d.waist != null) return d.waist;
  }
  return null;
}

/**
 * Reads the log the way section 01 says to: 7-day average only; weeks 1–2 are water; from week 3,
 * the pace over the last 3 weeks decides (one 150 kcal change at a time).
 */
export function scaleAdvice(log: Log, today: string): Advice {
  const weighed = Object.keys(log.days).filter((k) => k <= today && log.days[k].w != null).sort();
  if (!weighed.length) return { row: 'none', kcal: 0, week: 0, rate: null, waist: null };
  const week = Math.floor(diffDays(today, weighed[0]) / 7) + 1;
  if (week <= 2) return { row: 'early', kcal: 0, week, rate: null, waist: null };
  const now = avg7(log, today);
  const then = avg7(log, addDays(today, -21));
  const w0 = waistNear(log, addDays(today, -21));
  const w1 = waistNear(log, today);
  const waist = w0 != null && w1 != null ? Math.round((w1 - w0) * 10) / 10 : null;
  if (now == null || then == null) return { row: 'unclear', kcal: 0, week, rate: null, waist };
  const rate = Math.round(((now - then) / 3) * 100) / 100; // kg a week
  const drop = -rate;
  if (drop > 0.8 && week > 3) return { row: 'fast', kcal: 150, week, rate, waist };
  if (drop >= 0.3) return { row: 'onPace', kcal: 0, week, rate, waist };
  if (waist != null && waist <= -1) return { row: 'waist', kcal: 0, week, rate, waist };
  return { row: 'slow', kcal: -150, week, rate, waist };
}

// ---------------------------------------------------------------- meal times (section 02)
export type DayKind = 'day' | 'night' | 'off' | 'switch';
export interface ShiftMeal {
  title: string;
  start: number;
}
export interface SlotTime {
  slot: Slot;
  at: number | null; // epoch ms; null = skipped today
  /** true when the time comes straight from Shifts */
  shifts: boolean;
}

const MIN = 60_000;
/**
 * Section 02's clocks, as minutes after waking (wake 05:00 on day shifts, 14:00 before a night,
 * 07:30 off, 11:30 after the short sleep that ends a night run). null = no such slot that day.
 */
export const V7_OFFSETS: Record<DayKind, Record<Slot, number | null>> = {
  day: { Breakfast: 15, Snack: 300, Lunch: 585, Dinner: 840, 'Late box': 930 },
  night: { Breakfast: 30, Lunch: 240, Dinner: 420, 'Late box': 630, Snack: 990 },
  off: { Breakfast: 30, Lunch: 330, Snack: 540, Dinner: 720, 'Late box': 810 },
  switch: { Breakfast: 30, Lunch: 210, Dinner: 480, 'Late box': null, Snack: null },
};
export const V7_WAKE: Record<DayKind, string> = { day: '05:00', night: '14:00', off: '07:30', switch: '11:30' };

/** Which v7 slot a ShiftClock meal is. */
export function slotOf(title: string, kind: DayKind): Slot | null {
  if (/^Breakfast/.test(title)) return 'Breakfast';
  if (/^Lunch/.test(title)) return 'Lunch';
  if (/^Dinner/.test(title) || /^Planned meal on shift/.test(title)) return 'Dinner';
  if (/^Main meal before the shift/.test(title)) return 'Dinner'; // v7: dinner before leaving
  if (/^Planned light snack/.test(title)) return 'Late box'; // v7: the only food on shift
  if (/^Light breakfast/.test(title)) return kind === 'night' || kind === 'switch' ? 'Snack' : 'Breakfast'; // v7: the small plate after a night
  return null;
}

/**
 * The five v7 slots for a day: Shifts' own meal times where it has them; the rest placed the way
 * section 02's clocks place them around the main meals — the day-shift snack halfway between
 * breakfast and lunch (05:15 → 10:00 → 14:45), the day-off snack halfway between lunch and dinner,
 * the late box 90 minutes after dinner (3½ h on a night: 21:00 → 00:30), the night's lunch 3 hours
 * before the dinner you eat before leaving. Without a Shifts time, a main meal follows the plan's
 * clock from your wake-up. `meals` are ShiftClock's meal and snack items for the day (and the
 * night after); `wake` is when the main sleep ends; a late box that would fall within 30 minutes of
 * `bed` is skipped, as the plan allows ("optional if not hungry").
 */
export function mealTimes(kind: DayKind, meals: ShiftMeal[], wake: number | null, dayStart: number, bed: number | null = null): SlotTime[] {
  const order: Slot[] = kind === 'night' ? ['Breakfast', 'Lunch', 'Dinner', 'Late box', 'Snack'] : kind === 'day' ? ['Breakfast', 'Snack', 'Lunch', 'Dinner', 'Late box'] : kind === 'off' ? ['Breakfast', 'Lunch', 'Snack', 'Dinner', 'Late box'] : ['Breakfast', 'Lunch', 'Dinner', 'Late box', 'Snack'];
  const sc = new Map<Slot, number>();
  for (const m of meals) {
    const s = slotOf(m.title, kind);
    if (s && !sc.has(s)) sc.set(s, m.start);
  }
  const [h, mm] = V7_WAKE[kind].split(':').map(Number);
  const w = wake ?? dayStart + (h * 60 + mm) * MIN;
  const byClock = (slot: Slot) => {
    const off = V7_OFFSETS[kind][slot];
    return off == null ? null : w + off * MIN;
  };
  const at = new Map<Slot, number | null>();
  for (const slot of ['Breakfast', 'Dinner', 'Lunch'] as Slot[]) at.set(slot, sc.get(slot) ?? byClock(slot));
  if (kind === 'night' && !sc.has('Lunch') && sc.has('Dinner')) at.set('Lunch', sc.get('Dinner')! - 180 * MIN);
  const B = at.get('Breakfast') ?? null;
  const Lu = at.get('Lunch') ?? null;
  const D = at.get('Dinner') ?? null;
  const mid = (x: number | null, y: number | null) => (x != null && y != null && y > x ? Math.round((x + y) / 2 / MIN) * MIN : null);
  at.set('Snack', sc.get('Snack') ?? (kind === 'day' ? mid(B, Lu) : kind === 'off' ? mid(Lu, D) : null) ?? byClock('Snack'));
  let late = sc.get('Late box') ?? (kind === 'switch' ? null : D != null ? D + (kind === 'night' ? 210 : 90) * MIN : byClock('Late box'));
  if (late != null && bed != null && kind !== 'night' && late > bed - 30 * MIN) late = null;
  at.set('Late box', late);
  return order.map((slot) => ({ slot, at: at.get(slot) ?? null, shifts: sc.has(slot) }));
}

/** Monday = the plan's Monday menu, and so on. */
export function menuDayOf(date: string): 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun' {
  const p = date.split('-').map(Number);
  const wd = new Date(p[0], p[1] - 1, p[2]).getDay();
  return (['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const)[wd];
}

// ---------------------------------------------------------------- one meal day (Today, the generator)
export interface MealDay {
  kind: DayKind;
  slots: SlotTime[];
  menuId: ReturnType<typeof menuDayOf>;
  roster: boolean;
}

/**
 * A day's Plan v7 meal day on the clock Shifts (ShiftClock) gives: which kind of day it is (day
 * shift, night shift, day off, or the switch back after nights), the five slots at Shifts' own meal
 * times where it has them, and the plan's clock from your wake-up for the rest. `sum` returns
 * ShiftClock's summary of a date (daySummary in the app, summarize() over buildPlan in the tests).
 */
export function mealDayFrom(date: string, sum: (date: string) => DaySummary): MealDay {
  const s = sum(date);
  const plan = s.plan;
  const kind: DayKind = !plan ? 'off' : plan.nightRun ? 'night' : plan.recovery ? 'switch' : s.shift ? 'day' : 'off';
  const dayStart = new Date(`${date}T00:00`).getTime();
  let meals = s.meals.map((m) => ({ title: m.title, start: m.start }));
  const next = sum(addDays(date, 1));
  if (kind === 'night') {
    // the night's own food (on shift, and the small plate after it) falls on the next date
    meals = meals.concat(next.meals.filter((m) => m.start < dayStart + 36 * HOUR_MS).map((m) => ({ title: m.title, start: m.start })));
  }
  const latestWake = kind === 'night' && s.shift ? s.shift.start : dayStart + 16 * HOUR_MS;
  const ends = s.sleeps.concat(s.naps.filter(() => kind === 'switch')).map((x) => x.end ?? 0).filter((e) => e >= dayStart && e <= latestWake);
  const wake = ends.length ? Math.max(...ends) : null;
  // the next main sleep (bedtime), for the optional late box
  const later = next.sleeps.concat(s.sleeps).map((x) => x.start).filter((t) => t > (wake ?? dayStart) + 6 * HOUR_MS);
  const bed = later.length ? Math.min(...later) : null;
  return { kind, slots: mealTimes(kind, meals, wake, dayStart, bed), menuId: menuDayOf(date), roster: !!plan };
}
const HOUR_MS = 3_600_000;
