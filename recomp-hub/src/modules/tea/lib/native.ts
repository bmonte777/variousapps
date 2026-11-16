// The tea timer's alerts on each platform (Steep's `native` and `audio` objects, moved onto the
// hub's plugins):
//  - Android: Capacitor Local Notifications, scheduled for the end of the brew with the system's
//    alarm service (allowWhileIdle), so it rings with the app in the background or closed — as
//    Steep does. One id of its own, outside Kettle's and ShiftClock's ranges.
//  - Windows: a native timer in Recomp Hub's Rust side (tea_timer_set) shows the notification
//    through the Tauri notification plugin, even with the window closed to the tray and the
//    page asleep; the tray tooltip says when the tea is ready.
//  - Browser (development): a web notification when the brew ends.
// The chime is Steep's three sine notes; keep-awake uses the hub's (Kettle's) keepAwake.
// Steep, installed side by side, keeps its own notifications: it is a separate app with its own
// timer, so each app only rings for the timers started in it.

import { keepAwake } from '../../kettle/lib/wake';
import { isAndroid, isTauri } from '../../../lib/platform';
import { ID } from '../../../lib/notices';

// one id of its own (lib/notices.ts › ID.tea: 4 700 007), outside every other band
export const TEA_NOTE_ID = ID.tea;

let permission: boolean | null = null;

export async function askPermission(ask = true): Promise<boolean> {
  if (permission === true) return true;
  try {
    if (isAndroid) {
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      let p = await LocalNotifications.checkPermissions();
      if (p.display !== 'granted' && ask) p = await LocalNotifications.requestPermissions();
      permission = p.display === 'granted';
    } else if (isTauri) {
      const n = await import('@tauri-apps/plugin-notification');
      permission = (await n.isPermissionGranted()) || (ask && (await n.requestPermission()) === 'granted');
    } else if (typeof Notification !== 'undefined') {
      permission = Notification.permission === 'granted' || (ask && Notification.permission === 'default' && (await Notification.requestPermission()) === 'granted');
    } else permission = false;
  } catch {
    permission = false;
  }
  return !!permission;
}

/** Ring at `endMs` with this title and body (replaces any earlier tea alert). */
export async function schedule(endMs: number, title: string, body: string, tooltip: string) {
  try {
    if (isAndroid) {
      if (!(await askPermission())) return;
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      await LocalNotifications.cancel({ notifications: [{ id: TEA_NOTE_ID }] }).catch(() => {});
      await LocalNotifications.schedule({ notifications: [{ id: TEA_NOTE_ID, title, body, schedule: { at: new Date(endMs), allowWhileIdle: true }, extra: { tea: true } }] });
    } else if (isTauri) {
      await askPermission();
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('tea_timer_set', { atMs: Math.round(endMs), title, body });
      await invoke('set_tray_tooltip', { text: tooltip }).catch(() => {});
    }
  } catch {
    /* best effort */
  }
}

/** Cancel the pending tea alert (pause, reset, another tea). */
export async function cancel() {
  try {
    if (isAndroid) {
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      await LocalNotifications.cancel({ notifications: [{ id: TEA_NOTE_ID }] });
    } else if (isTauri) {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('tea_timer_cancel');
      await invoke('set_tray_tooltip', { text: 'Recomp Hub' }).catch(() => {});
    }
  } catch {
    /* ignore */
  }
}

/** When the brew ends with the page awake: the browser shows its own notification (Android and
 *  Windows have theirs scheduled already); the tray tooltip goes back to the app name. */
export async function finished(title: string, body: string, notify: boolean) {
  if (isTauri) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('set_tray_tooltip', { text: 'Recomp Hub' });
    } catch {
      /* ignore */
    }
    return;
  }
  if (isAndroid || !notify) return;
  try {
    if (typeof Notification === 'undefined') return;
    if (Notification.permission === 'granted') new Notification(title, { body, silent: true });
    else if (Notification.permission !== 'denied') Notification.requestPermission().then((p) => p === 'granted' && new Notification(title, { body, silent: true }));
  } catch {
    /* ignore */
  }
}

// ---------------------------------------------------------------- Steep's chime (app.js audio)
let ctx: AudioContext | null = null;
export function unlockAudio() {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = ctx || new AC();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    /* ignore */
  }
}
/** The three sine notes 880, 1175, 1568 Hz, 0.45 s apart (app.js audio.chime). */
export const CHIME = [
  { at: 0, hz: 880 },
  { at: 0.45, hz: 1175 },
  { at: 0.9, hz: 1568 },
];
export function chime() {
  unlockAudio();
  const c = ctx;
  if (!c) return;
  for (const { at: d, hz } of CHIME) {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.value = hz;
    g.gain.setValueAtTime(0.0001, c.currentTime + d);
    g.gain.exponentialRampToValueAtTime(0.35, c.currentTime + d + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + d + 1.2);
    o.connect(g).connect(c.destination);
    o.start(c.currentTime + d);
    o.stop(c.currentTime + d + 1.3);
  }
}

// ---------------------------------------------------------------- keep the screen on while brewing
let awake = false;
export function wake(on: boolean, playerOpen: boolean) {
  if (on === awake) return;
  awake = on;
  // the workout player keeps the screen on by itself; don't switch that off under it
  if (!on && playerOpen) return;
  void keepAwake(on);
}
