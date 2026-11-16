// ShiftClock is the hub's clock: one store every module reads.
// The roster and the day plans live in the Shifts module's store (moved in from ShiftClock); this
// file exposes them to the rest of the hub, in memory:
//   - clock.rosterFile : exactly what the Shifts module writes to shiftclock-roster.json
//   - clock.roster     : the same, parsed the way Kettle reads it (so Workouts plans around shifts
//                        with Kettle's own code, without fetching the file from the Gist)
//   - todayPlan()      : sleep / nap windows, caffeine cut-off, meals, light, for the Today screen

import { parseRoster, type Roster } from '../modules/kettle/lib/roster';
import { plansFor, store } from '../modules/shiftclock/lib/data.svelte';
import type { DayPlan, PlanItem } from '../modules/shiftclock/lib/models';
import { buildRosterFile, type RosterFile } from '../modules/shiftclock/lib/rosterfile';
import { synced } from '../modules/shiftclock/lib/settings.svelte';
import { addDays, today } from '../modules/shiftclock/lib/time';

class Clock {
  /** shiftclock-roster.json as the Shifts module would write it now. */
  rosterFile: RosterFile = $derived.by(() => {
    void store.version;
    void JSON.stringify(synced.plan);
    return buildRosterFile(store.input(), store.types);
  });

  /** The roster as Kettle reads it (null until a roster is entered). */
  roster: Roster | null = $derived(this.rosterFile.days.length ? parseRoster(this.rosterFile) : null);

  hasRoster = $derived(this.rosterFile.days.length > 0);
}

export const clock = new Clock();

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

/** What the Today screen and the sun-path clock need for one day (default: today). */
export function daySummary(date = today()): DaySummary {
  const around = plansFor(addDays(date, -1), addDays(date, 1));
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
