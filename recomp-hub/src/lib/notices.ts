// Every alarm and notification Recomp Hub can raise, in one pure place (Phase 7), so the app and the
// tests build exactly the same list:
//   - Shifts (ShiftClock): wake-up / nap-end alarms (full screen) and the reminders (bed, nap,
//     leave, light, sunglasses, caffeine, meals, night snack, walk). Android: the native ShiftAlarm
//     plugin (AlarmManager); Windows: the app in the tray.
//   - Workouts (Kettle): reminders before planned sessions and walks. Android: Capacitor Local
//     Notifications; Windows: the app in the tray.
//   - Tea (Steep): "tea is ready" at the end of a brew. Android: Local Notifications; Windows: the
//     native timer in the Rust side.
//   - Tests (Settings › Alarms and reminders › Test): one sample of each kind, 10 seconds later.
//
// Ids: on Android all of them share the app's notification ids (NotificationManager), so each
// source has its own band and they can never collide:
//   Shifts      1 … 2 000 000 001, skipping 3 000 000 – 4 999 999 (hashed, collisions probed)
//   Workouts    3 000 000 – 3 899 999 (hashed, collisions probed); 3 900 001 = "notify now"
//   Tea         4 700 007
//   Tests       4 800 001 – 4 800 004
// Who rings (D7): while the standalone ShiftClock is installed it rings the Shifts alarms and
// reminders and the hub stays quiet for them; the same for the standalone Kettle and the workout
// reminders. Tea timers belong to the app they were started in, so the hub always rings its own.
// Labels: every title and body goes through the translator the app passes (L / tx), so they follow
// the language chosen in Settings.

import type { DayPlan, AlertKind } from '../modules/shiftclock/lib/models.ts';
import type { AlertPref } from '../modules/shiftclock/lib/syncedsettings.ts';
import type { PlanEntry } from '../modules/kettle/lib/models.ts';
import { GOAL_LABEL } from '../modules/kettle/lib/models.ts';
import { at as ktAt, fmtDate as ktDate } from '../modules/kettle/lib/dates.ts';
import { fmtTime } from '../modules/shiftclock/lib/time.ts';

export type Tr = (en: string, ...vars: (string | number)[]) => string;
export type Source = 'shifts' | 'workouts' | 'tea' | 'test';

export const ID = {
  shift: { lo: 1, size: 1_998_000_000, gapLo: 3_000_000, gapHi: 5_000_000 },
  workout: { base: 3_000_000, range: 900_000, now: 3_900_001 },
  tea: 4_700_007,
  test: { alarm: 4_800_001, reminder: 4_800_002, workout: 4_800_003, tea: 4_800_004 },
} as const;

export interface Notice {
  id: number;
  at: number;
  source: Source;
  /** ShiftClock's alert kind, 'workout'/'walk', 'tea', or the test kind */
  kind: string;
  title: string;
  body: string;
  /** a full-screen alarm that rings until dismissed (Shifts' wake-up and nap-end by default) */
  fullScreen: boolean;
  /** what the notification is about (dedupe key) */
  key: string;
}

/** FNV-1a, as ShiftClock's own hashId. */
export function fnv(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** A Shifts id: the hash folded into 1 … 2 000 000 001 around the 3–5 million band. */
export function shiftIdOf(key: string, step = 0): number {
  let v = (((fnv(key) >>> 1) + step) % ID.shift.size) + ID.shift.lo;
  if (v >= ID.shift.gapLo) v += ID.shift.gapHi - ID.shift.gapLo;
  return v;
}

/** A Workouts id: Kettle's hash into its band. */
export function workoutIdOf(key: string, step = 0): number {
  let h = 7;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
  return ID.workout.base + ((Math.abs(h) + step) % ID.workout.range);
}

/** Gives every distinct key its own id (a hash collision moves on to the next free id). */
export function assignIds(keys: string[], idOf: (key: string, step: number) => number): Map<string, number> {
  const out = new Map<string, number>();
  const used = new Set<number>();
  for (const k of keys) {
    if (out.has(k)) continue;
    let step = 0;
    let id = idOf(k, step);
    while (used.has(id)) id = idOf(k, ++step);
    used.add(id);
    out.set(k, id);
  }
  return out;
}

// ---------------------------------------------------------------- Shifts (ShiftClock)
/**
 * ShiftClock's alerts from its day plans (collectAlerts, unchanged rules): each alert kind on or
 * off with its lead time, at most once per kind and moment, only the ones still ahead.
 */
export function shiftNotices(plans: DayPlan[], prefs: Record<AlertKind, AlertPref>, now: number, L: Tr, tx: (s: string) => string): Notice[] {
  const raw: { key: string; at: number; kind: AlertKind; title: string; body: string; full: boolean }[] = [];
  const seen = new Set<string>();
  for (const p of plans) for (const it of p.items) for (const a of it.alerts || []) {
    const pref = prefs[a.kind];
    if (!pref || pref.mode === 'off') continue;
    const at = a.at - (pref.lead || 0) * 60_000;
    if (at <= now + 15_000) continue;
    const key = `${a.kind}|${a.at}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const lead = pref.lead ? L(' (in {0} min)', pref.lead) : '';
    raw.push({ key, at, kind: a.kind, title: tx(a.title) + lead, body: `${fmtTime(a.at)} · ${tx(a.body)}`, full: pref.mode === 'alarm' });
  }
  raw.sort((a, b) => a.at - b.at || (a.key < b.key ? -1 : 1));
  const ids = assignIds(raw.map((r) => r.key), shiftIdOf);
  return raw.map((r) => ({ id: ids.get(r.key)!, at: r.at, source: 'shifts', kind: r.kind, title: r.title, body: r.body, fullScreen: r.full, key: r.key }));
}

// ---------------------------------------------------------------- Workouts (Kettle)
export interface RemindSettings {
  remind: boolean;
  remindLead: number;
}

/** Kettle's reminder text for a planned session or walk (reminderText, unchanged). */
export function workoutText(p: PlanEntry, lead: number, L: Tr): { title: string; body: string } {
  const what = p.what === 'walk' ? L('Walk · {0} min', p.minutes) : `${p.goal ? L(GOAL_LABEL[p.goal]) : L('Workout')} · ${L('{0} min', p.minutes)}`;
  return {
    title: L('{0} at {1}', what, p.time),
    body: `${lead ? L('In {0} min', lead) : L('Now')} · ${ktDate(p.date)}${p.note ? ' · ' + p.note : ''}`,
  };
}

/** Kettle's reminders: planned, reminder on, not done or skipped, still ahead; the first 60. */
export function workoutNotices(plans: PlanEntry[], s: RemindSettings, now: number, L: Tr): Notice[] {
  if (!s.remind) return [];
  const list = plans
    .filter((p) => !p.deleted && p.remind && !p.doneId && !p.skipped && ktAt(p.date, p.time) - s.remindLead * 60_000 > now)
    .slice(0, 60);
  const ids = assignIds(list.map((p) => p.id), workoutIdOf);
  return list.map((p) => {
    const t = workoutText(p, s.remindLead, L);
    return { id: ids.get(p.id)!, at: ktAt(p.date, p.time) - s.remindLead * 60_000, source: 'workouts', kind: p.what === 'walk' ? 'walk' : 'workout', title: t.title, body: t.body, fullScreen: false, key: p.id };
  });
}

// ---------------------------------------------------------------- Tea (Steep)
/** Steep's "tea is ready" alert at the end of a brew. */
export function teaNotice(endMs: number, teaName: string, L: Tr): Notice {
  return { id: ID.tea, at: endMs, source: 'tea', kind: 'tea', title: L('{0} is ready', teaName), body: L('Time to pour.'), fullScreen: false, key: 'tea' };
}

// ---------------------------------------------------------------- who rings (D7)
export interface Installed {
  shiftclock: boolean;
  kettle: boolean;
}

/** Does Recomp Hub ring this kind on this device? */
export function hubRings(source: Source, installed: Installed): boolean {
  if (source === 'shifts') return !installed.shiftclock;
  if (source === 'workouts') return !installed.kettle;
  return true;
}

/** Which app rings each kind on this device. */
export function whoRings(installed: Installed): Record<'shifts' | 'workouts' | 'tea', 'Recomp Hub' | 'ShiftClock' | 'Kettle'> {
  return { shifts: installed.shiftclock ? 'ShiftClock' : 'Recomp Hub', workouts: installed.kettle ? 'Kettle' : 'Recomp Hub', tea: 'Recomp Hub' };
}

/** Everything the hub schedules on this device, given what is installed. */
export function hubNotices(all: Notice[], installed: Installed): Notice[] {
  return all.filter((n) => hubRings(n.source, installed));
}

// ---------------------------------------------------------------- Settings › Alarms and reminders › Test
export type TestKind = keyof typeof ID.test;
export const TEST_KINDS: TestKind[] = ['alarm', 'reminder', 'workout', 'tea'];
export const TEST_DELAY = 10_000;

/** A sample of each kind, 10 seconds from now (the buttons in Settings › Alarms and reminders). */
export function testNotice(kind: TestKind, now: number, L: Tr): Notice {
  const at = now + TEST_DELAY;
  const base = { id: ID.test[kind], at, source: 'test' as const, kind, key: `test|${kind}` };
  switch (kind) {
    case 'alarm':
      return { ...base, title: L('Test alarm'), body: L('A wake-up alarm from Shifts looks and rings like this.'), fullScreen: true };
    case 'reminder':
      return { ...base, title: L('Test reminder'), body: L('A Shifts reminder (bed, caffeine, meals…) looks like this.'), fullScreen: false };
    case 'workout':
      return { ...base, title: L('Test workout reminder'), body: L('A reminder before a planned session or walk looks like this.'), fullScreen: false };
    default:
      return { ...base, title: L('{0} is ready', L('Test tea')), body: L('Time to pour.'), fullScreen: false };
  }
}
