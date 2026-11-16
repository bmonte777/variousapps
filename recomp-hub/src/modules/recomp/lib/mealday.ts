// Today's Plan v7 meal day on the clock Shifts (ShiftClock) gives: which kind of day it is (day
// shift, night shift, day off, or the switch back after nights), the five slots at Shifts' own meal
// times where it has them, and the plan's clock from your wake-up for the rest.

import { daySummary } from '../../../lib/clock.svelte';
import { addDays } from '../../shiftclock/lib/time';
import { MENU } from './plandata';
import { mealTimes, menuDayOf, type DayKind, type SlotTime } from './plan';

export interface MealDay {
  kind: DayKind;
  slots: SlotTime[];
  menuId: (typeof MENU)[number]['id'];
  roster: boolean;
}

const HOUR = 3_600_000;

export function mealDay(date: string): MealDay {
  const s = daySummary(date);
  const plan = s.plan;
  const kind: DayKind = !plan ? 'off' : plan.nightRun ? 'night' : plan.recovery ? 'switch' : s.shift ? 'day' : 'off';
  const dayStart = new Date(`${date}T00:00`).getTime();
  let meals = s.meals.map((m) => ({ title: m.title, start: m.start }));
  if (kind === 'night') {
    // the night's own food (on shift, and the small plate after it) falls on the next date
    const next = daySummary(addDays(date, 1));
    meals = meals.concat(next.meals.filter((m) => m.start < dayStart + 36 * HOUR).map((m) => ({ title: m.title, start: m.start })));
  }
  const latestWake = kind === 'night' && s.shift ? s.shift.start : dayStart + 16 * HOUR;
  const ends = s.sleeps.concat(s.naps.filter(() => kind === 'switch')).map((x) => x.end ?? 0).filter((e) => e >= dayStart && e <= latestWake);
  const wake = ends.length ? Math.max(...ends) : null;
  // the next main sleep (bedtime), for the optional late box
  const later = daySummary(addDays(date, 1)).sleeps.concat(s.sleeps).map((x) => x.start).filter((t) => t > (wake ?? dayStart) + 6 * HOUR);
  const bed = later.length ? Math.min(...later) : null;
  return { kind, slots: mealTimes(kind, meals, wake, dayStart, bed), menuId: menuDayOf(date), roster: !!plan };
}
