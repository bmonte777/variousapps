// ShiftClock is the hub's clock: one store every module reads.
// The roster and the day plans live in the Shifts module's store (moved in from ShiftClock); this
// file exposes them to the rest of the hub, in memory:
//   - clock.rosterFile : exactly what the Shifts module writes to shiftclock-roster.json
//   - clock.roster     : the same, parsed the way Kettle reads it (so Workouts plans around shifts
//                        with Kettle's own code, without fetching the file from the Gist)
//   - todayPlan()      : sleep / nap windows, caffeine cut-off, meals, light, for the Today screen

import { parseRoster, type Roster } from '../modules/kettle/lib/roster';
import { plansFor, store } from '../modules/shiftclock/lib/data.svelte';
import { buildRosterFile, type RosterFile } from '../modules/shiftclock/lib/rosterfile';
import { synced } from '../modules/shiftclock/lib/settings.svelte';
import { addDays, today } from '../modules/shiftclock/lib/time';
import { summarize, type DaySummary } from './daysum';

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

export type { DaySummary } from './daysum';

/** What the Today screen and the sun-path clock need for one day (default: today). */
export function daySummary(date = today()): DaySummary {
  return summarize(date, plansFor(addDays(date, -1), addDays(date, 1)));
}
