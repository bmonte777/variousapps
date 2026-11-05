// Notifications. Android: Capacitor Local Notifications (scheduled Quota reminders) and the
// native WorkManager check (new builds). Windows: the Tauri notification plugin while Hangar runs.

import { daysUntil, dayToDate, fmtDate } from './core/dates';
import { isAndroid, isTauri } from './platform';
import type { QuotaEntry } from './store.svelte';

let permission: boolean | null = null;

export async function ensurePermission(): Promise<boolean> {
  if (permission != null) return permission;
  try {
    if (isAndroid) {
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      let p = await LocalNotifications.checkPermissions();
      if (p.display !== 'granted') p = await LocalNotifications.requestPermissions();
      permission = p.display === 'granted';
    } else if (isTauri) {
      const n = await import('@tauri-apps/plugin-notification');
      permission = (await n.isPermissionGranted()) || (await n.requestPermission()) === 'granted';
    } else permission = false;
  } catch {
    permission = false;
  }
  return permission;
}

export async function notifyNow(title: string, body: string) {
  if (!(await ensurePermission())) return;
  try {
    if (isTauri) {
      const n = await import('@tauri-apps/plugin-notification');
      n.sendNotification({ title, body });
    } else if (isAndroid) {
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      await LocalNotifications.schedule({ notifications: [{ id: hash(title + body) % 1_000_000, title, body }] });
    }
  } catch {
    /* best effort */
  }
}

function hash(s: string): number {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function lapseWord(e: QuotaEntry) {
  return e.renewKind === 'expires' ? 'expires' : e.renewKind === 'pauses' ? 'pauses' : 'renews';
}

export function reminderText(e: QuotaEntry, daysLeft: number) {
  const when = daysLeft <= 0 ? 'today' : daysLeft === 1 ? 'tomorrow' : `in ${daysLeft} days`;
  return { title: `${e.name} ${lapseWord(e)} ${when}`, body: `${fmtDate(dayToDate(e.renews))}${e.usedBy ? ` · used by ${e.usedBy}` : ''}${e.cost ? ` · ${e.cost}` : ''}` };
}

const QUOTA_BASE = 2_000_000;

/** Android: (re)schedule every Quota reminder at 09:00 on the reminder days. */
export async function scheduleQuotaReminders(entries: QuotaEntry[]) {
  if (!isAndroid) return;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const pending = await LocalNotifications.getPending();
    const ours = pending.notifications.filter((n) => n.id >= QUOTA_BASE && n.id < QUOTA_BASE + 900_000);
    if (ours.length) await LocalNotifications.cancel({ notifications: ours.map((n) => ({ id: n.id })) });
    if (!(await ensurePermission())) return;
    const list = [];
    const now = Date.now();
    for (const e of entries) {
      const due = dayToDate(e.renews);
      if (!due || e.deleted) continue;
      for (const d of e.remindDays || []) {
        const at = new Date(due.getFullYear(), due.getMonth(), due.getDate() - d, 9, 0, 0);
        if (at.getTime() <= now) continue;
        const t = reminderText(e, d);
        list.push({ id: QUOTA_BASE + (hash(e.id + ':' + d) % 900_000), title: t.title, body: t.body, schedule: { at, allowWhileIdle: true } });
      }
    }
    if (list.length) await LocalNotifications.schedule({ notifications: list });
  } catch {
    /* best effort */
  }
}

const SENT = 'hangar.reminders.sent';

/** Windows (and a safety net on Android): send any reminder whose day has come, once. */
export async function catchUpReminders(entries: QuotaEntry[]) {
  if (!isTauri) return;
  let sent: Record<string, number> = {};
  try {
    sent = JSON.parse(localStorage.getItem(SENT) || '{}');
  } catch {
    /* ignore */
  }
  for (const e of entries) {
    const left = daysUntil(e.renews);
    if (left == null || e.deleted) continue;
    const due = [...(e.remindDays || [])].sort((a, b) => a - b).find((d) => left <= d && left >= -1);
    if (due == null) continue;
    const key = `${e.id}:${e.renews}:${due}`;
    if (sent[key]) continue;
    const t = reminderText(e, left);
    await notifyNow(t.title, t.body);
    sent[key] = Date.now();
  }
  try {
    localStorage.setItem(SENT, JSON.stringify(sent));
  } catch {
    /* ignore */
  }
}
