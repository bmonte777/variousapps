// What the week planner keeps on this device (never synced, no Gist files — decision D3): each
// week's plan with your locks, rerolls and theme, the last 3 weeks' dishes (the variety memory),
// the meals you ticked as eaten (streaks), the dishes you have unlocked, and the shopping ticks for
// foods that are not one of the plan's 58 items. Plus the pure operations behind the Week screen's
// buttons (reroll a slot or a day, lock, swap, a new week) and the fun layer (streaks, unlocks).
// Pure code: the tests run it.

import type { Slot } from './blocks.ts';
import { slotKey, weekIds, type GenIn, type HistoryWeek, type PickRef, type ThemeId, type WeekOut } from './generator.ts';

export const WEEK_KEY = 'recomphub.meals.week';
export type ThemeChoice = 'auto' | 'none' | ThemeId;

export interface WeekState {
  plan: WeekOut | null;
  seed: number;
  locks: Record<string, PickRef>;
  avoid: Record<string, string[]>;
  rerolls: Record<string, number>;
  theme: ThemeChoice;
  /** mystery meals you uncovered before their day */
  revealed: string[];
}
export interface MealWeeks {
  v: 1;
  weeks: Record<string, WeekState>;
  /** the weeks before (newest first), at most 3 kept */
  history: HistoryWeek[];
  /** date → the slots you ticked as eaten */
  eaten: Record<string, Slot[]>;
  /** dishes you have eaten in Recomp Hub ("unlocked") */
  tried: string[];
  best: number;
  /** week → food key → ticked (foods that are not one of the plan's 58 items) */
  ticks: Record<string, Record<string, number>>;
}
export const emptyWeeks = (): MealWeeks => ({ v: 1, weeks: {}, history: [], eaten: {}, tried: [], best: 0, ticks: {} });

export function loadWeeks(raw: string | null): MealWeeks {
  try {
    const j = raw ? JSON.parse(raw) : null;
    if (!j || j.v !== 1 || typeof j.weeks !== 'object') return emptyWeeks();
    return {
      v: 1,
      weeks: j.weeks ?? {},
      history: Array.isArray(j.history) ? j.history.slice(0, 3) : [],
      eaten: j.eaten && typeof j.eaten === 'object' ? j.eaten : {},
      tried: Array.isArray(j.tried) ? j.tried.filter((x: unknown) => typeof x === 'string') : [],
      best: Number.isFinite(j.best) ? j.best : 0,
      ticks: j.ticks && typeof j.ticks === 'object' ? j.ticks : {},
    };
  } catch {
    return emptyWeeks();
  }
}

export const newWeek = (weekStart: string, theme: ThemeChoice = 'auto'): WeekState => ({ plan: null, seed: seedOf(weekStart), locks: {}, avoid: {}, rerolls: {}, theme, revealed: [] });
/** The first draw of a week depends only on its date (the same week looks the same on every device). */
export function seedOf(weekStart: string): number {
  let h = 2166136261;
  for (const ch of `recomp-hub|${weekStart}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** Keeps at most 3 past weeks and 60 days of ticks; a week that ended is moved into the history. */
export function prune(s: MealWeeks, thisWeek: string): MealWeeks {
  const past = Object.keys(s.weeks).filter((w) => w < thisWeek).sort().reverse();
  const hist = [...s.history];
  for (const w of past) {
    const p = s.weeks[w].plan;
    if (p && !hist.some((h) => h.week === w)) hist.push({ week: w, ids: weekIds(p), theme: p.theme });
  }
  hist.sort((a, b) => (a.week < b.week ? 1 : -1));
  const weeks: Record<string, WeekState> = {};
  for (const [w, st] of Object.entries(s.weeks)) if (w >= thisWeek) weeks[w] = st;
  const cut = addDaysIso(thisWeek, -60);
  const eaten: Record<string, Slot[]> = {};
  for (const [d, v] of Object.entries(s.eaten)) if (d >= cut) eaten[d] = v;
  const ticks: Record<string, Record<string, number>> = {};
  for (const [w, v] of Object.entries(s.ticks)) if (w >= thisWeek) ticks[w] = v;
  return { ...s, weeks, history: hist.filter((h) => h.week < thisWeek).slice(0, 3), eaten, ticks };
}

function addDaysIso(d: string, n: number): string {
  const [y, m, dd] = d.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, dd + n));
  return t.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------- the Week screen's buttons
/** The week's picks as "keep" (every slot except those `skip` names), so a reroll changes only what it should. */
export function picksOf(w: WeekOut, skip: (key: string, date: string) => boolean = () => false): Record<string, PickRef> {
  const out: Record<string, PickRef> = {};
  for (const d of w.days) for (const s of d.slots) if (s.main && !skip(s.key, d.date)) out[s.key] = { kind: s.main.kind, id: s.main.id };
  return out;
}

/** Reroll one slot: everything else stays, that slot gets a dish it has not had yet. */
export function rerollSlot(st: WeekState, key: string): { st: WeekState; keep: Record<string, PickRef> } {
  const cur = st.plan?.days.flatMap((d) => d.slots).find((s) => s.key === key)?.main?.id;
  const avoid = { ...st.avoid, [key]: [...new Set([...(st.avoid[key] ?? []), ...(cur ? [cur] : [])])] };
  const locks = { ...st.locks };
  delete locks[key];
  return { st: { ...st, locks, avoid, rerolls: { ...st.rerolls, [key]: (st.rerolls[key] ?? 0) + 1 } }, keep: st.plan ? picksOf(st.plan, (k) => k === key) : {} };
}

/** Reroll a day: the other days stay, that day's unlocked slots get new dishes. */
export function rerollDay(st: WeekState, date: string): { st: WeekState; keep: Record<string, PickRef> } {
  const avoid = { ...st.avoid };
  for (const s of st.plan?.days.find((d) => d.date === date)?.slots ?? []) if (s.main && !st.locks[s.key]) avoid[s.key] = [...new Set([...(avoid[s.key] ?? []), s.main.id])];
  return { st: { ...st, avoid, rerolls: { ...st.rerolls, [date]: (st.rerolls[date] ?? 0) + 1 } }, keep: st.plan ? picksOf(st.plan, (k, d) => d === date && !st.locks[k]) : {} };
}

/** A whole new week: only your locks stay. */
export function rerollWeek(st: WeekState): WeekState {
  return { ...st, avoid: {}, rerolls: { week: (st.rerolls.week ?? 0) + 1 }, seed: (st.seed + 0x9e3779b9) >>> 0 };
}

export function toggleLock(st: WeekState, key: string): WeekState {
  const locks = { ...st.locks };
  if (locks[key]) delete locks[key];
  else {
    const m = st.plan?.days.flatMap((d) => d.slots).find((s) => s.key === key)?.main;
    if (m) locks[key] = { kind: m.kind, id: m.id };
  }
  return { ...st, locks };
}

/** Swap in a dish you picked: it is locked there (your pick stays on every reroll). */
export function swapIn(st: WeekState, key: string, pick: PickRef): WeekState {
  return { ...st, locks: { ...st.locks, [key]: pick } };
}

/** What the generator gets for a week (the days, targets and library come from the app). */
export function genInput(st: WeekState, base: Omit<GenIn, 'seed' | 'locks' | 'avoid' | 'rerolls' | 'theme' | 'keep'>, theme: ThemeId | null, keep: Record<string, PickRef> = {}): GenIn {
  return { ...base, seed: st.seed, locks: st.locks, avoid: st.avoid, rerolls: st.rerolls, theme, keep };
}

// ---------------------------------------------------------------- the fun layer
/** A day is on plan when you ticked its breakfast, lunch and dinner (the ones the plan had food for). */
export function onPlan(eaten: Slot[] | undefined, planned: Slot[] = ['Breakfast', 'Lunch', 'Dinner']): boolean {
  const need = planned.filter((s) => s === 'Breakfast' || s === 'Lunch' || s === 'Dinner');
  return !!eaten && need.length > 0 && need.every((s) => eaten.includes(s));
}

/** Days on plan in a row, up to today (today counts once it is on plan; until then the run ends yesterday). */
export function streak(eaten: Record<string, Slot[]>, today: string, planned: (date: string) => Slot[] | undefined = () => undefined): number {
  let n = 0;
  let d = onPlan(eaten[today], planned(today)) ? today : addDaysIso(today, -1);
  while (onPlan(eaten[d], planned(d))) {
    n++;
    d = addDaysIso(d, -1);
  }
  return n;
}

/** Tick a meal as eaten; returns the dish if this unlocked it (the first time you have it). */
export function markEaten(s: MealWeeks, date: string, slot: Slot, dish: string | null, on: boolean): { s: MealWeeks; unlocked: string | null } {
  const list = new Set(s.eaten[date] ?? []);
  if (on) list.add(slot);
  else list.delete(slot);
  const eaten = { ...s.eaten, [date]: [...list] };
  let unlocked: string | null = null;
  let tried = s.tried;
  if (on && dish && !tried.includes(dish)) {
    tried = [...tried, dish];
    unlocked = dish;
  }
  return { s: { ...s, eaten, tried }, unlocked };
}

export const isEaten = (s: MealWeeks, date: string, slot: Slot) => !!s.eaten[date]?.includes(slot);
export const key = slotKey;
