// One day of ShiftClock's plan, as the hub's modules read it: the sleeps and naps that touch the day
// (the main sleep that ends this morning after a night belongs to today too), the caffeine cut-off,
// the meals, light, the walk and the shift. Pure code (the plans are passed in), so the tests can
// run it on plans made by ShiftClock's own engine; clock.svelte.ts › daySummary() feeds it the
// Shifts store's plans.

import type { DayPlan, PlanItem } from '../modules/shiftclock/lib/models.ts';
import { addDays } from '../modules/shiftclock/lib/time.ts';

export interface DaySummary {
  date: string;
  plan: DayPlan | null;
  /** plans around the date (yesterday … tomorrow), for anything that spans midnight */
  around: DayPlan[];
  sleeps: PlanItem[];
  naps: PlanItem[];
  caffeine: PlanItem | null;
  meals: PlanItem[];
  light: PlanItem[];
  walk: PlanItem | null;
  shift: PlanItem | null;
}

/** The summary of `date` from ShiftClock's plans for yesterday … tomorrow. */
export function summarize(date: string, around: DayPlan[]): DaySummary {
  const plan = around.find((p) => p.date === date) ?? null;
  const items = plan?.items ?? [];
  // the main sleep that ends today (after a night) also belongs to today
  const prev = around.find((p) => p.date === addDays(date, -1));
  const dayStart = new Date(`${date}T00:00`).getTime();
  const carried = (prev?.items ?? []).filter((i) => (i.kind === 'sleep' || i.kind === 'nap') && (i.end ?? 0) > dayStart);
  return {
    date,
    plan,
    around,
    sleeps: [...carried.filter((i) => i.kind === 'sleep'), ...items.filter((i) => i.kind === 'sleep')],
    naps: [...carried.filter((i) => i.kind === 'nap'), ...items.filter((i) => i.kind === 'nap')],
    caffeine: items.find((i) => i.kind === 'caffeine') ?? null,
    meals: items.filter((i) => i.kind === 'meal' || i.kind === 'snack'),
    light: items.filter((i) => i.kind === 'light'),
    walk: items.find((i) => i.kind === 'walk') ?? null,
    shift: items.find((i) => i.kind === 'shift') ?? null,
  };
}
