// The week planner in the app: feeds the generator (lib/generator.ts, pure) with the hub's clock —
// each day's kind and meal times from Shifts (ShiftClock), the Kettle session planned that day,
// today's Recomp targets, the library, your ratings and favourites — and keeps the weeks on this
// device (lib/weekdata.ts › WEEK_KEY). A week is made once, the first time it is shown, and then
// stays as it is: when the roster, a session or the targets change, the Week screen offers
// "Update the week" (your meals that still fit are kept, your locks always). No sync (D3).

import { daySummary } from '../../../lib/clock.svelte';
import { data as kettle } from '../../kettle/lib/data.svelte';
import { at as ktAt, dayKey } from '../../kettle/lib/dates';
import { targets } from '../../recomp/lib/targets.svelte';
import { mealDay } from '../../recomp/lib/mealday';
import { store as shifts } from '../../shiftclock/lib/data.svelte';
import { addDays, today, weekStart } from '../../shiftclock/lib/time';
import type { Slot } from './blocks';
import { LIB } from './data';
import { dayIn, type Session } from './dayin';
import { autoTheme, generateWeek, signature, weekIds, type DayIn, type HistoryWeek, type PickRef, type ThemeId, type WeekOut } from './generator';
import { meals } from './store.svelte';
import { emptyWeeks, genInput, isEaten, loadWeeks, markEaten, newWeek, prune, rerollDay, rerollSlot, rerollWeek, streak, swapIn, toggleLock, WEEK_KEY, type MealWeeks, type ThemeChoice, type WeekState } from './weekdata';

function read(): MealWeeks {
  try {
    return loadWeeks(typeof localStorage !== 'undefined' ? localStorage.getItem(WEEK_KEY) : null);
  } catch {
    return emptyWeeks();
  }
}

/** Kettle's sessions for a day: what is planned, and what was done without a plan. */
function sessionsOn(date: string): Session[] {
  const out: Session[] = kettle.plans.filter((p) => p.date === date).map((p) => ({ what: p.what, goal: p.goal, minutes: p.minutes, at: ktAt(p.date, p.time), skipped: p.skipped }));
  for (const s of kettle.sessions) {
    if (dayKey(s.startedAt) !== date || out.some((p) => p.what === 'session')) continue;
    out.push({ what: 'session', goal: s.goal, minutes: Math.max(1, Math.round((s.endedAt - s.startedAt) / 60_000)), at: s.startedAt });
  }
  return out;
}

class WeekStore {
  s: MealWeeks = $state(read());
  /** the Monday of the week the Week screen shows */
  shown: string = $state(weekStart(today()));
  /** the day the Week screen has open ('' = today) */
  day: string = $state('');

  private save() {
    try {
      localStorage.setItem(WEEK_KEY, JSON.stringify($state.snapshot(this.s)));
    } catch {
      /* ignore */
    }
  }

  thisWeek() {
    return weekStart(today());
  }

  /** What the generator gets for each day of a week (live from the clock). */
  days(ws: string): DayIn[] {
    void shifts.version;
    void kettle.plans;
    const out: DayIn[] = [];
    for (let i = 0; i < 7; i++) {
      const d = addDays(ws, i);
      out.push(dayIn(d, mealDay(d), daySummary(d), sessionsOn(d)));
    }
    return out;
  }
  tg() {
    return { kcal: targets.kcal, prot: targets.out.prot, protMeal: targets.out.protMeal };
  }
  state(ws: string): WeekState | undefined {
    return this.s.weeks[ws];
  }
  themeOf(ws: string): ThemeId | null {
    const c = this.s.weeks[ws]?.theme ?? 'auto';
    return c === 'none' ? null : c === 'auto' ? autoTheme(ws, this.historyBefore(ws)) : c;
  }
  /**
   * The variety memory for a week: the (at most 3) weeks before it. Last week may still sit in
   * `weeks` on a Monday (kept a day so a Sunday night's late box still shows on Today).
   */
  historyBefore(ws: string): HistoryWeek[] {
    const past: HistoryWeek[] = Object.entries(this.s.weeks)
      .filter(([w, x]) => w < ws && x.plan && !this.s.history.some((h) => h.week === w))
      .map(([w, x]) => ({ week: w, ids: weekIds(x.plan!), theme: x.plan!.theme }));
    return [...past, ...this.s.history.filter((h) => h.week < ws)].sort((a, b) => (a.week < b.week ? 1 : -1)).slice(0, 3);
  }
  plan(ws: string): WeekOut | null {
    return this.s.weeks[ws]?.plan ?? null;
  }
  /** The roster, a session or the targets changed since the week was made. */
  stale(ws: string): boolean {
    const p = this.plan(ws);
    return !!p && p.sig !== signature(this.days(ws), this.tg());
  }

  private run(ws: string, st: WeekState, keep: Record<string, PickRef> = {}) {
    const history = this.historyBefore(ws);
    const base = { weekStart: ws, days: this.days(ws), targets: this.tg(), recipes: LIB.recipes, prefs: { ratings: { ...meals.p.ratings }, favs: [...meals.p.favs], tried: [...this.s.tried] }, history };
    const choice = st.theme;
    const theme = choice === 'none' ? null : choice === 'auto' ? autoTheme(ws, history) : choice;
    const plan = generateWeek(genInput(st, base, theme, keep));
    this.s.weeks[ws] = { ...st, plan };
    this.save();
  }

  /** Makes the week the first time it is shown (and tidies the history). */
  ensure(ws: string) {
    const tw = this.thisWeek();
    // last week is kept until Monday is over: a night that started on Sunday still has its late
    // box and small plate on Today after midnight
    const keep = weekStart(addDays(today(), -1));
    if (Object.keys(this.s.weeks).some((w) => w < keep)) {
      this.s = prune(this.s, keep);
      this.save();
    }
    if (ws < tw) return;
    if (!this.s.weeks[ws]?.plan) this.run(ws, this.s.weeks[ws] ?? newWeek(ws));
  }
  /** Fits the week to the new roster, sessions or targets: the meals that still fit stay. */
  update(ws: string) {
    const st = this.s.weeks[ws];
    if (!st?.plan) return this.ensure(ws);
    const keep: Record<string, PickRef> = {};
    for (const d of st.plan.days) for (const sl of d.slots) if (sl.main) keep[sl.key] = { kind: sl.main.kind, id: sl.main.id };
    this.run(ws, st, keep);
  }
  rerollSlot(ws: string, key: string) {
    const st = this.s.weeks[ws];
    if (!st) return;
    const r = rerollSlot(st, key);
    this.run(ws, r.st, r.keep);
  }
  rerollDay(ws: string, date: string) {
    const st = this.s.weeks[ws];
    if (!st) return;
    const r = rerollDay(st, date);
    this.run(ws, r.st, r.keep);
  }
  rerollWeek(ws: string) {
    const st = this.s.weeks[ws];
    if (!st) return;
    this.run(ws, rerollWeek(st));
  }
  toggleLock(ws: string, key: string) {
    const st = this.s.weeks[ws];
    if (!st) return;
    this.s.weeks[ws] = toggleLock(st, key);
    // a lock changes no dish, only what a reroll may touch
    const p = this.s.weeks[ws].plan;
    if (p) for (const d of p.days) for (const sl of d.slots) if (sl.key === key) sl.flags = this.s.weeks[ws].locks[key] ? [...new Set([...sl.flags, 'locked' as const])] : sl.flags.filter((f) => f !== 'locked');
    this.save();
  }
  locked(ws: string, key: string) {
    return !!this.s.weeks[ws]?.locks[key];
  }
  swap(ws: string, key: string, pick: PickRef) {
    const st = this.s.weeks[ws];
    if (!st?.plan) return;
    const keep: Record<string, PickRef> = {};
    for (const d of st.plan.days) for (const sl of d.slots) if (sl.main && sl.key !== key) keep[sl.key] = { kind: sl.main.kind, id: sl.main.id };
    this.run(ws, swapIn(st, key, pick), keep);
  }
  /**
   * One of your own (or saved Discover) recipes changed or was deleted: the weeks from this one on
   * that plan it are fitted again — every other meal stays; a deleted dish gives its slots new ones.
   */
  recipeChanged(id: string, removed: boolean) {
    const tw = this.thisWeek();
    for (const [ws, st] of Object.entries(this.s.weeks)) {
      if (ws < tw || !st.plan) continue;
      const slots = st.plan.days.flatMap((d) => d.slots).filter((sl) => sl.main?.kind === 'recipe' && sl.main.id === id);
      if (!slots.length) continue;
      const keep: Record<string, PickRef> = {};
      for (const d of st.plan.days) for (const sl of d.slots) if (sl.main && !(removed && sl.main.id === id)) keep[sl.key] = { kind: sl.main.kind, id: sl.main.id };
      const locks = removed ? Object.fromEntries(Object.entries(st.locks).filter(([, p]) => p.id !== id)) : st.locks;
      this.run(ws, { ...st, locks }, keep);
    }
  }
  setTheme(ws: string, t: ThemeChoice) {
    const st = this.s.weeks[ws] ?? newWeek(ws);
    // a new theme draws the week again; your locks stay
    this.run(ws, { ...rerollWeek(st), theme: t });
  }
  reveal(ws: string, key: string) {
    const st = this.s.weeks[ws];
    if (!st || st.revealed.includes(key)) return;
    this.s.weeks[ws] = { ...st, revealed: [...st.revealed, key] };
    this.save();
  }
  isRevealed(ws: string, key: string, date: string): boolean {
    return date <= today() || !!this.s.weeks[ws]?.revealed.includes(key);
  }

  // ---------------------------------------------------------------- eaten, streaks, unlocks
  eaten(date: string, slot: Slot) {
    return isEaten(this.s, date, slot);
  }
  /** Tick a meal; returns the dish it unlocked (your first time), if any. */
  eat(date: string, slot: Slot, dish: string | null, on: boolean): string | null {
    const r = markEaten(this.s, date, slot, dish, on);
    this.s = r.s;
    const n = this.streak();
    if (n > this.s.best) this.s.best = n;
    this.save();
    return r.unlocked;
  }
  planned = (date: string): Slot[] | undefined => {
    const p = this.plan(weekStart(date));
    return p?.days.find((d) => d.date === date)?.slots.filter((s) => s.main).map((s) => s.slot);
  };
  streak(): number {
    return streak(this.s.eaten, today(), this.planned);
  }
  unlocked(): number {
    const ids = new Set(LIB.recipes.map((r) => r.id));
    return this.s.tried.filter((x) => ids.has(x)).length;
  }

  // ---------------------------------------------------------------- shopping ticks kept here
  tick(ws: string, food: string): boolean {
    return !!this.s.ticks[ws]?.[food];
  }
  setTick(ws: string, food: string, on: boolean) {
    const t = { ...(this.s.ticks[ws] ?? {}) };
    if (on) t[food] = 1;
    else delete t[food];
    this.s.ticks = { ...this.s.ticks, [ws]: t };
    this.save();
  }
  clearTicks(ws: string) {
    this.s.ticks = { ...this.s.ticks, [ws]: {} };
    this.save();
  }
}

export const week = new WeekStore();
