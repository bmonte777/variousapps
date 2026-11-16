// Reminders for planned sessions and walks.
// Android: Capacitor Local Notifications are scheduled with the system alarm service, so they
// fire with the app closed. Windows: the app checks every 30 s while it is open.
// Recomp Hub: while the standalone Kettle is installed on this device it sends the reminders and
// these stay quiet (src/lib/standalone.svelte.ts). Texts follow the language chosen in Settings.

import { standalone } from '../../../lib/standalone.svelte';
import { ID, workoutNotices, workoutText } from '../../../lib/notices';
import { L } from '../../../lib/tr.svelte';
import { at } from './dates';
import type { PlanEntry } from './models';
import { isAndroid, isTauri } from './platform';
import { settings } from './settings.svelte';

// ids: Kettle's band (lib/notices.ts › ID.workout), never shared with Shifts, Tea or the tests
const BASE = ID.workout.base;
const RANGE = ID.workout.range;
let permission: boolean | null = null;

export async function ensurePermission(ask = true): Promise<boolean> {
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
      permission = Notification.permission === 'granted' || (ask && (await Notification.requestPermission()) === 'granted');
    } else permission = false;
  } catch {
    permission = false;
  }
  return !!permission;
}

export function reminderText(p: PlanEntry) {
  return workoutText(p, settings.remindLead, L);
}

function fireAt(p: PlanEntry) {
  return at(p.date, p.time) - settings.remindLead * 60000;
}

/** Android: replace every scheduled Kettle reminder with the current plan. */
export async function scheduleReminders(plans: PlanEntry[]): Promise<number> {
  if (!isAndroid) return 0;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const pending = await LocalNotifications.getPending();
    const ours = pending.notifications.filter((n) => n.id >= BASE && n.id < BASE + RANGE);
    if (ours.length) await LocalNotifications.cancel({ notifications: ours.map((n) => ({ id: n.id })) });
    if (!settings.remind || standalone.kettle) return 0;
    // the reminders and their ids: lib/notices.ts › workoutNotices (pure, the tests run it)
    const list = workoutNotices(plans, settings, Date.now(), L).map((n) => ({ id: n.id, title: n.title, body: n.body, schedule: { at: new Date(n.at), allowWhileIdle: true }, extra: { planId: n.key } }));
    if (!list.length) return 0;
    if (!(await ensurePermission())) return 0;
    await LocalNotifications.schedule({ notifications: list });
    return list.length;
  } catch {
    return 0;
  }
}

export async function notifyNow(title: string, body: string) {
  if (!(await ensurePermission())) return false;
  try {
    if (isTauri) {
      const n = await import('@tauri-apps/plugin-notification');
      n.sendNotification({ title, body });
    } else if (isAndroid) {
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      await LocalNotifications.schedule({ notifications: [{ id: ID.workout.now, title, body }] });
    } else new Notification(title, { body });
    return true;
  } catch {
    return false;
  }
}

/** Windows and browser: while the app is open, fire reminders as they come due. */
export function startDesktopReminders(getPlans: () => PlanEntry[]) {
  if (isAndroid) return;
  const KEY = 'kettle.fired';
  const fired = new Set<string>(JSON.parse(localStorage.getItem(KEY) || '[]'));
  const tick = () => {
    if (!settings.remind || standalone.kettle) return;
    const now = Date.now();
    for (const p of getPlans()) {
      if (!p.remind || p.doneId || p.skipped || fired.has(p.id)) continue;
      const t = fireAt(p);
      if (t <= now && now - t < 15 * 60000) {
        fired.add(p.id);
        const txt = reminderText(p);
        notifyNow(txt.title, txt.body);
      }
    }
    localStorage.setItem(KEY, JSON.stringify([...fired].slice(-200)));
  };
  setInterval(tick, 30000);
  setTimeout(tick, 3000);
}

/** Android: tapping a reminder opens the app; hand the plan id back. */
export async function onReminderTap(fn: (planId: string) => void) {
  if (!isAndroid) return;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    await LocalNotifications.addListener('localNotificationActionPerformed', (e) => {
      const id = (e.notification.extra as { planId?: string } | undefined)?.planId;
      if (id) fn(id);
    });
  } catch {
    /* ignore */
  }
}
