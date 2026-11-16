// Starts the Workouts module when Recomp Hub opens (what Kettle's App.svelte did on start): load
// the data, sync, reminders that follow the week plan, voice unlocked on the first tap.

import { ui as hub } from '../../lib/ui.svelte';
import { data } from './lib/data.svelte';
import type { PlanEntry } from './lib/models';
import { onReminderTap, scheduleReminders, startDesktopReminders } from './lib/notify';
import { settings } from './lib/settings.svelte';
import { unlockAudio } from './lib/speech';
import { startPlanned } from './lib/start';
import { startSync } from './lib/sync.svelte';
import { ui } from './lib/ui.svelte';

let stopEffect: (() => void) | null = null;

export async function bootWorkouts() {
  await data.load();
  await startSync(() => {});
  startDesktopReminders(() => data.plans);
  onReminderTap((planId) => {
    hub.go('workouts');
    const p = data.get<PlanEntry>(planId);
    if (p && p.what === 'session') startPlanned(p);
    else ui.go('plan');
  });
  // reminders follow the plan (Android schedules them with the system)
  stopEffect ||= $effect.root(() => {
    $effect(() => {
      const plans = $state.snapshot(data.plans);
      void settings.remind;
      void settings.remindLead;
      if (data.loaded) void scheduleReminders(plans as PlanEntry[]);
    });
  });
  const unlock = () => {
    unlockAudio();
    window.removeEventListener('pointerdown', unlock);
  };
  window.addEventListener('pointerdown', unlock);
}

/** Re-plan the reminders now (e.g. after the standalone Kettle was installed or removed). */
export function rescheduleWorkoutReminders() {
  if (data.loaded) void scheduleReminders($state.snapshot(data.plans) as PlanEntry[]);
}
