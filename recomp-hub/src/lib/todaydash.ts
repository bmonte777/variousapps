// The combined Today dashboard ("what now?"), as pure code so the screen and the tests run the
// same thing. Everything here is computed from what the modules already know — ShiftClock's day
// plans (sleep, naps, the shift, the caffeine cut-off), Kettle's planned sessions, the weekly meal
// plan with its ✓ Ate it ticks, the Recomp log's walks — and nothing is stored.
//
// Night shifts: a night's meals run past midnight (the on-shift late box at 02:00, the small plate
// after the shift at 07:00 belong to the day the night started), so the "active day" for meals,
// targets and the caffeine cut-off stays on that day until its last meal is behind you.

import type { Slot } from '../modules/meals/lib/blocks.ts';

export type DashKind = 'sleep' | 'nap' | 'shift' | 'caffeine' | 'workout' | 'meal' | 'walk';

export interface DashItem {
  kind: DashKind;
  /** unique within the dashboard (plan item id, slot key, plan entry id) */
  key: string;
  start: number;
  end?: number;
  title: string;
  /** meals: which slot of which planned day */
  slot?: Slot;
  date?: string;
}

export interface MealPoint {
  date: string;
  slot: Slot;
  key: string;
  at: number | null;
  /** the slot has a dish (empty slots are not meals) */
  main: boolean;
  eaten: boolean;
  kcal: number;
  p: number;
  c: number;
  f: number;
}

export const MIN = 60_000;
export const HOUR = 3_600_000;
/** a meal is "due now" from its time until this long after (unless ticked) */
export const MEAL_DUE = 60 * MIN;
/** a night's meals keep their day active until this long after the last one */
export const ACTIVE_GRACE = 60 * MIN;

const startOf = (date: string) => new Date(`${date}T00:00`).getTime();

/**
 * The day whose meals, targets and caffeine cut-off Today shows: yesterday while one of its meals
 * still falls after midnight and is not more than an hour behind you (a night shift), else today.
 */
export function activeDay(now: number, today: string, yesterday: string, yMeals: MealPoint[]): string {
  const midnight = startOf(today);
  const late = yMeals.filter((m) => m.main && m.at != null && m.at >= midnight).map((m) => m.at as number);
  if (!late.length) return today;
  return Math.max(...late) + ACTIVE_GRACE > now ? yesterday : today;
}

export interface NowNext {
  /** what is happening right now: inside a sleep/nap window or a shift, a meal due now */
  current: DashItem[];
  /** the next thing to do (meals that are due count as "now", not next) */
  next: DashItem | null;
  /** the next few after `next`, in time order */
  upcoming: DashItem[];
}

/**
 * Sorts the day's items into now / next / later. Meals already ticked and workouts already done
 * are left out by the caller; a meal is "now" from its time until an hour after.
 */
export function nowNext(now: number, items: DashItem[], more = 4): NowNext {
  const current: DashItem[] = [];
  const later: DashItem[] = [];
  const seen = new Set<string>();
  for (const it of items) {
    if (seen.has(it.key)) continue;
    seen.add(it.key);
    if (it.kind === 'meal') {
      if (it.start <= now && now - it.start < MEAL_DUE) current.push(it);
      else if (it.start > now) later.push(it);
      continue;
    }
    if (it.end != null && it.start <= now && it.end > now) current.push(it);
    else if (it.start > now) later.push(it);
  }
  const rank: Record<DashKind, number> = { shift: 0, sleep: 1, nap: 1, meal: 2, workout: 3, walk: 4, caffeine: 5 };
  current.sort((a, b) => rank[a.kind] - rank[b.kind] || a.start - b.start);
  later.sort((a, b) => a.start - b.start || rank[a.kind] - rank[b.kind]);
  return { current, next: later[0] ?? null, upcoming: later.slice(1, 1 + more) };
}

/** "in 5 min", "in 1 h 20", "in 9 h" → parts the screen translates. */
export function until(now: number, t: number): { h: number; m: number } {
  const mins = Math.max(0, Math.round((t - now) / MIN));
  return { h: Math.floor(mins / 60), m: mins % 60 };
}

export interface Fuel {
  eaten: { kcal: number; p: number; c: number; f: number };
  planned: { kcal: number; p: number; c: number; f: number };
  meals: number;
  ticked: number;
}

/** What the ticked meals of the active day add up to, against the whole planned day. */
export function fuel(meals: MealPoint[]): Fuel {
  const z = () => ({ kcal: 0, p: 0, c: 0, f: 0 });
  const eaten = z();
  const planned = z();
  let n = 0;
  let k = 0;
  for (const m of meals) {
    if (!m.main) continue;
    n++;
    for (const key of ['kcal', 'p', 'c', 'f'] as const) planned[key] += m[key];
    if (m.eaten) {
      k++;
      for (const key of ['kcal', 'p', 'c', 'f'] as const) eaten[key] += m[key];
    }
  }
  return { eaten, planned, meals: n, ticked: k };
}

/** Target minus what's eaten (never below 0) and the share eaten (0–1, capped at 1.2 for the bar). */
export function left(target: number, eaten: number): { left: number; share: number; over: number } {
  const t = Math.max(0, target);
  return { left: Math.max(0, Math.round(t - eaten)), share: t ? Math.min(1.2, eaten / t) : 0, over: Math.max(0, Math.round(eaten - t)) };
}

// ---------------------------------------------------------------- this week
export interface WeekDayIn {
  date: string;
  /** 'day' | 'night' | 'off' | 'switch' from the meal plan (null = no plan yet) */
  kind: string | null;
  /** breakfast, lunch and dinner ticked (the ones the plan had food for) */
  onPlan: boolean;
  sessionsPlanned: number;
  sessionsDone: number;
  walkMin: number;
}
export interface WeekStrip {
  days: (WeekDayIn & { today: boolean; future: boolean })[];
  onPlanDays: number;
  /** days so far this week (today included) */
  daysSoFar: number;
  sessionsPlanned: number;
  sessionsDone: number;
  walkMin: number;
}

export function weekStrip(today: string, days: WeekDayIn[]): WeekStrip {
  const out = days.map((d) => ({ ...d, today: d.date === today, future: d.date > today }));
  return {
    days: out,
    onPlanDays: out.filter((d) => d.onPlan).length,
    daysSoFar: out.filter((d) => !d.future).length,
    sessionsPlanned: out.reduce((a, d) => a + d.sessionsPlanned, 0),
    sessionsDone: out.reduce((a, d) => a + d.sessionsDone, 0),
    walkMin: out.reduce((a, d) => a + d.walkMin, 0),
  };
}

// ---------------------------------------------------------------- which card comes first
export type CardId = 'now' | 'clock' | 'meal' | 'fuel' | 'workout' | 'tea' | 'log' | 'streak' | 'week' | 'sync';

export interface Urgency {
  now: number;
  /** the next meal not ticked (or the one due now) */
  mealAt: number | null;
  /** today's next planned session not done yet */
  workoutAt: number | null;
  /** a tea is brewing */
  brewing: boolean;
  /** weighed in today already */
  weighed: boolean;
  /** inside a sleep or nap window */
  asleep: boolean;
  /** the hour you woke (the main sleep's end today), for "weigh in after you wake" */
  wokeAt: number | null;
}

const DEFAULT_ORDER: CardId[] = ['now', 'meal', 'workout', 'fuel', 'tea', 'log', 'clock', 'streak', 'week', 'sync'];

/** A score per card (higher = more urgent right now); ties keep the default order. */
export function cardScores(u: Urgency): Record<CardId, number> {
  const inMin = (t: number | null) => (t == null ? Infinity : (t - u.now) / MIN);
  const meal = inMin(u.mealAt);
  const work = inMin(u.workoutAt);
  const sinceWake = u.wokeAt == null ? Infinity : (u.now - u.wokeAt) / MIN;
  return {
    now: 1000,
    meal: meal <= 0 ? 100 : meal <= 60 ? 80 : meal <= 180 ? 55 : 40,
    workout: work <= 0 && work > -90 ? 96 : work <= 60 ? 85 : work <= 240 ? 50 : 30,
    tea: u.brewing ? 98 : 32,
    log: !u.weighed && !u.asleep && sinceWake >= 0 && sinceWake <= 180 ? 75 : 28,
    fuel: 45,
    clock: u.asleep ? 60 : 36,
    streak: 24,
    week: 22,
    sync: 5,
  };
}

/** The phone's single column: the most urgent card first ("now" always on top). */
export function phoneOrder(u: Urgency): CardId[] {
  const s = cardScores(u);
  return [...DEFAULT_ORDER].sort((a, b) => s[b] - s[a] || DEFAULT_ORDER.indexOf(a) - DEFAULT_ORDER.indexOf(b));
}

/** Tablet/PC: two columns. Left = the day (now, the clock, the week, the streak), right = what to do, most urgent first. */
export function wideOrder(u: Urgency): { left: CardId[]; right: CardId[] } {
  const LEFT: CardId[] = ['now', 'clock', 'week', 'streak', 'sync'];
  return { left: LEFT, right: phoneOrder(u).filter((c) => !LEFT.includes(c)) };
}
