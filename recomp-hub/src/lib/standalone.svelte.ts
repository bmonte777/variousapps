// Who rings? (decided 16 Nov 2026: "old apps, hub auto-quiet")
// While the standalone ShiftClock is installed on this device, it rings the shift alarms and
// reminders and Recomp Hub stays quiet for them; the same for the standalone Kettle and the workout
// reminders. Uninstall the standalone app and Recomp Hub starts ringing by itself.
//   Android: the package manager (both apps are listed in <queries> in AndroidManifest.xml).
//   Windows: the install folder (%LOCALAPPDATA%\ShiftClock, Program Files\ShiftClock, … — Kettle too).

import { registerPlugin } from '@capacitor/core';
import { isAndroid, isTauri } from './platform';

export const standalone = $state({
  shiftclock: false,
  kettle: false,
  checked: false,
});

interface InstalledPlugin {
  installed(): Promise<{ shiftclock: boolean; kettle: boolean }>;
}
const Probe = registerPlugin<InstalledPlugin>('ShiftAlarm');

const listeners: (() => void)[] = [];
/** Called when the answer changes (alarms and reminders are re-planned). */
export function onStandaloneChange(fn: () => void) {
  listeners.push(fn);
}

export async function checkStandalone(): Promise<void> {
  let r = { shiftclock: false, kettle: false };
  try {
    if (isAndroid) r = await Probe.installed();
    else if (isTauri) {
      const { invoke } = await import('@tauri-apps/api/core');
      r = await invoke<{ shiftclock: boolean; kettle: boolean }>('standalone_installed');
    }
  } catch {
    /* unknown: assume not installed */
  }
  const changed = !standalone.checked || r.shiftclock !== standalone.shiftclock || r.kettle !== standalone.kettle;
  standalone.shiftclock = !!r.shiftclock;
  standalone.kettle = !!r.kettle;
  standalone.checked = true;
  if (changed) for (const fn of listeners) fn();
}
