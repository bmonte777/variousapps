// "Sync now" for the whole hub, and what Settings › Sync shows: the Shifts module syncs the
// ShiftClock Gist, the Workouts module the Kettle Gist (each with the standalone app's own code).
// the Recomp module the LucidField Gist (only its two Recomp keys, with LucidField's own merge).

import { syncNow as syncShifts, syncState as shiftsSync } from '../modules/shiftclock/lib/sync.svelte';
import { reschedule } from '../modules/shiftclock/lib/alarms.svelte';
import { syncNow as syncWorkouts, syncState as workoutsSync } from '../modules/kettle/lib/sync.svelte';
import { syncNow as syncRecomp, syncState as recompSync } from '../modules/recomp/lib/sync.svelte';

export { recompSync, shiftsSync, workoutsSync };

export async function syncAll(): Promise<void> {
  await Promise.all([syncShifts().then(() => reschedule()), syncWorkouts(), syncRecomp()]);
}
