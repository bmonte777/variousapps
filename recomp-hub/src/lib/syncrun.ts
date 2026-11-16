// "Sync now" for the whole hub, and what Settings › Sync shows: the Shifts module syncs the
// ShiftClock Gist, the Workouts module the Kettle Gist (each with the standalone app's own code).
// LucidField (Recomp) is not written until Phase 2.

import { syncNow as syncShifts, syncState as shiftsSync } from '../modules/shiftclock/lib/sync.svelte';
import { reschedule } from '../modules/shiftclock/lib/alarms.svelte';
import { syncNow as syncWorkouts, syncState as workoutsSync } from '../modules/kettle/lib/sync.svelte';

export { shiftsSync, workoutsSync };

export async function syncAll(): Promise<void> {
  await Promise.all([syncShifts().then(() => reschedule()), syncWorkouts()]);
}
