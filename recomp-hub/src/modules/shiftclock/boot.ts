// Starts the Shifts module when Recomp Hub opens (what ShiftClock's App.svelte did on start):
// sync after every change, alarms re-planned after every change, a sync when the app comes back.

import { reschedule, rescheduleSoon, startDesktopLoop } from './lib/alarms.svelte';
import { store } from './lib/data.svelte';
import { local, onSyncedChanged } from './lib/settings.svelte';
import { canSync, syncNow, syncSoon } from './lib/sync.svelte';
import { ui } from './lib/ui.svelte';

export function bootShifts() {
  store.onChange(() => {
    syncSoon();
    rescheduleSoon();
  });
  onSyncedChanged(() => {
    syncSoon();
    rescheduleSoon();
  });
  void reschedule();
  startDesktopLoop();
  if (canSync() && local.syncAuto) void syncNow().then(() => reschedule());
  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => syncSoon(1000));
    setInterval(() => {
      if (document.visibilityState === 'visible' && canSync() && local.syncAuto) void syncNow();
    }, 4 * 60 * 1000);
  }
}

/** The app came back to the front. */
export function shiftsVisible() {
  ui.now = Date.now();
  if (canSync() && local.syncAuto) void syncNow().then(() => reschedule());
  else void reschedule();
}
