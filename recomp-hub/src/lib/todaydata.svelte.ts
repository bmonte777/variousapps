// Feeds the Today dashboard (lib/todaydash.ts, pure) from the modules' stores, in memory: ShiftClock's
// day plans (the hub's clock), Kettle's plan entries and sessions, the weekly meal plan with its
// ticks, the Recomp log's walks and today's Recomp targets. Nothing is written here.

import { settings } from './settings.svelte';
import { daySummary } from './clock.svelte';
import { L, tx } from './tr.svelte';
import { activeDay, fuel, nowNext, weekStrip, type DashItem, type MealPoint, type WeekDayIn } from './todaydash';
import { data as kettle } from '../modules/kettle/lib/data.svelte';
import { at as ktAt, dayKey } from '../modules/kettle/lib/dates';
import { GOAL_LABEL } from '../modules/kettle/lib/models';
import { recomp } from '../modules/recomp/lib/store.svelte';
import { store as shifts } from '../modules/shiftclock/lib/data.svelte';
import { addDays, weekStart } from '../modules/shiftclock/lib/time';
import { dishName } from '../modules/meals/lib/dish';
import type { DayOut } from '../modules/meals/lib/generator';
import { week } from '../modules/meals/lib/week.svelte';
import { onPlan } from '../modules/meals/lib/weekdata';

/** A planned day of the week plan (null before the week is made). */
export function planDay(date: string): DayOut | null {
  return week.plan(weekStart(date))?.days.find((d) => d.date === date) ?? null;
}

/** The slot times as Shifts gives them now (the plan keeps the times it was made with). */
export function liveTimes(date: string): Record<string, number | null> {
  void shifts.version;
  const live = week.days(weekStart(date)).find((d) => d.date === date);
  const day = planDay(date);
  return Object.fromEntries((live?.slots ?? day?.slots ?? []).map((s) => [s.slot, s.at]));
}

export function mealPoints(date: string): MealPoint[] {
  const day = planDay(date);
  if (!day) return [];
  const times = liveTimes(date);
  return day.slots.map((s) => ({
    date,
    slot: s.slot,
    key: s.key,
    at: times[s.slot] ?? s.at,
    main: !!s.main,
    eaten: week.eaten(date, s.slot),
    kcal: s.m.kcal,
    p: s.m.p,
    c: s.m.c,
    f: s.m.f,
  }));
}

/** The day Today's meals, targets and caffeine cut-off follow (yesterday during a night shift). */
export function activeDate(now: number, today: string): string {
  const y = addDays(today, -1);
  return activeDay(now, today, y, mealPoints(y));
}

export function slotLabel(slot: string): string {
  return L(slot);
}

/** Everything that can be "now" or "next" around this moment. */
export function dashItems(now: number, today: string, active: string): DashItem[] {
  void shifts.version;
  void kettle.plans;
  const sum = daySummary(today);
  const out: DashItem[] = [];
  for (const p of sum.around) {
    for (const it of p.items) {
      if (it.kind === 'sleep' || it.kind === 'nap' || it.kind === 'shift') out.push({ kind: it.kind, key: it.id, start: it.start, end: it.end, title: tx(it.title) });
      else if (it.kind === 'caffeine') out.push({ kind: 'caffeine', key: it.id, start: it.start, title: tx(it.title) });
    }
  }
  for (const d of [today, addDays(today, 1)]) {
    for (const p of kettle.plans) {
      if (p.date !== d || p.skipped || p.doneId) continue;
      const start = ktAt(p.date, p.time);
      const title = p.what === 'walk' ? L('Walk · {0} min', p.minutes) : `${p.goal ? L(GOAL_LABEL[p.goal]) : L('Workout')} · ${L('{0} min', p.minutes)}`;
      out.push({ kind: p.what === 'walk' ? 'walk' : 'workout', key: p.id, start, end: start + p.minutes * 60_000, title });
    }
  }
  const lang = settings.lang;
  // the same meal can sit on two planned days when a night's food is counted on both sides of
  // midnight: keep the first (the active day's)
  const mealAt = new Set<string>();
  for (const d of [active, addDays(active, 1)]) {
    const day = planDay(d);
    if (!day) continue;
    const times = liveTimes(d);
    for (const s of day.slots) {
      const at = times[s.slot] ?? s.at;
      if (!s.main || at == null || mealAt.has(`${s.slot}|${at}`)) continue;
      mealAt.add(`${s.slot}|${at}`);
      if (week.eaten(d, s.slot)) continue;
      out.push({ kind: 'meal', key: s.key, start: at, title: `${slotLabel(s.slot)} · ${dishName(s.main, lang)}`, slot: s.slot, date: d });
    }
  }
  return out;
}

export function dash(now: number, today: string) {
  const active = activeDate(now, today);
  const items = dashItems(now, today, active);
  return { active, items, nn: nowNext(now, items), fuel: fuel(mealPoints(active)) };
}

/** The week strip's numbers for the week of `today`. */
export function thisWeekStrip(today: string) {
  void recomp.version;
  void kettle.plans;
  void kettle.sessions;
  const ws = weekStart(today);
  const plan = week.plan(ws);
  const days: WeekDayIn[] = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(ws, i);
    const pd = plan?.days.find((d) => d.date === date);
    const planned = pd?.slots.filter((s) => s.main).map((s) => s.slot);
    const plans = kettle.plans.filter((p) => p.date === date && p.what === 'session' && !p.skipped);
    const doneUnplanned = kettle.sessions.filter((s) => dayKey(s.startedAt) === date && !plans.some((p) => p.doneId === s.id)).length;
    const walks = recomp.log.days[date]?.walks ?? [];
    days.push({
      date,
      kind: pd?.kind ?? null,
      onPlan: onPlan(week.s.eaten[date], planned),
      sessionsPlanned: plans.length,
      sessionsDone: plans.filter((p) => p.doneId).length + doneUnplanned,
      walkMin: walks.reduce((a, w) => a + (w.min || 0), 0),
    });
  }
  return weekStrip(today, days);
}
