// Reminders for planned sessions and walks.
// Android: Capacitor Local Notifications are scheduled with the system alarm service, so they
// fire with the app closed. Windows: the app checks every 30 s while it is open.
// Recomp Hub: while the standalone Kettle is installed on this device it sends the reminders and
// these stay quiet (src/lib/standalone.svelte.ts). Texts follow the language chosen in Settings.

import { standalone } from '../../../lib/standalone.svelte';
import { L } from '../../../lib/tr.svelte';
import { at, fmtDate } from './dates';
import type { PlanEntry } from './models';
import { GOAL_LABEL } from './models';
import { isAndroid, isTauri } from './platform';
import { settings } from './settings.svelte';

const BASE = 3_000_000;
const RANGE = 900_000;
let permission: boolean | null = null;

function hash(s: string): number {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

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
  const what = p.what === 'walk' ? L('Walk · {0} min', p.minutes) : `${p.goal ? L(GOAL_LABEL[p.goal]) : L('Workout')} · ${L('{0} min', p.minutes)}`;
  const lead = settings.remindLead;
  return {
    title: L('{0} at {1}', what, p.time),
    body: `${lead ? L('In {0} min', lead) : L('Now')} · ${fmtDate(p.date)}${p.note ? ' · ' + p.note : ''}`,
  };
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
    const now = Date.now();
    const list = plans
      .filter((p) => !p.deleted && p.remind && !p.doneId && !p.skipped && fireAt(p) > now)
      .slice(0, 60)
      .map((p) => {
        const t = reminderText(p);
        return { id: BASE + (hash(p.id) % RANGE), title: t.title, body: t.body, schedule: { at: new Date(fireAt(p)), allowWhileIdle: true }, extra: { planId: p.id } };
      });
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
      await LocalNotifications.schedule({ notifications: [{ id: BASE + RANGE + 1, title, body }] });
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
