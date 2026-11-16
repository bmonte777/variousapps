// Alarms and reminders.
// Android: a small native plugin (ShiftAlarm) schedules exact alarms with AlarmManager, so they fire with
// the app closed; wake-up and nap-end can be full-screen alarms. Windows: the app keeps running in the tray
// and fires notifications (and an on-screen alarm) itself.
// Recomp Hub: while the standalone ShiftClock is installed on this device it rings, and these stay
// quiet (src/lib/standalone.svelte.ts). Titles and texts follow the language chosen in Settings.

import { registerPlugin } from '@capacitor/core';
import { standalone } from '../../../lib/standalone.svelte';
import { L, tx } from '../../../lib/tr.svelte';
import { plansFor } from './data.svelte';
import type { AlertKind } from './models.ts';
import { isAndroid, isTauri } from './platform';
import { synced } from './settings.svelte';
import { addDays, fmtTime, today } from './time.ts';

export interface Alert {
  id: number;
  at: number;
  kind: AlertKind;
  title: string;
  body: string;
  fullScreen: boolean;
}

export interface AndroidStatus {
  notifications: boolean;
  exactAlarms: boolean;
  fullScreen: boolean;
  batteryUnrestricted: boolean;
  manufacturer: string;
  xiaomi: boolean;
  sdk: number;
  scheduled: number;
}

export type SettingsTarget = 'exact' | 'fullscreen' | 'battery' | 'autostart' | 'app' | 'notifications' | 'other';

interface ShiftAlarmPlugin {
  schedule(o: { alarms: Alert[] }): Promise<{ count: number; exact: boolean }>;
  cancelAll(): Promise<void>;
  status(): Promise<AndroidStatus>;
  requestNotifications(): Promise<{ granted: boolean }>;
  openSettings(o: { target: SettingsTarget }): Promise<{ opened: string }>;
  test(o: { fullScreen: boolean; seconds: number; title?: string; body?: string }): Promise<void>;
  setLabels(o: { labels: Record<string, string> }): Promise<void>;
}

export const ShiftAlarm = registerPlugin<ShiftAlarmPlugin>('ShiftAlarm');

function hashId(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 1) % 2_000_000_000 + 1;
}

export const HORIZON_DAYS = 14;

export function collectAlerts(now = Date.now()): Alert[] {
  const t = today();
  const plans = plansFor(addDays(t, -1), addDays(t, HORIZON_DAYS));
  const out: Alert[] = [];
  const seen = new Set<number>();
  for (const p of plans) for (const it of p.items) for (const a of it.alerts || []) {
    const pref = synced.alerts[a.kind];
    if (!pref || pref.mode === 'off') continue;
    const at = a.at - (pref.lead || 0) * 60_000;
    if (at <= now + 15_000) continue;
    const id = hashId(`${a.kind}|${a.at}`);
    if (seen.has(id)) continue;
    seen.add(id);
    const lead = pref.lead ? L(' (in {0} min)', pref.lead) : '';
    out.push({ id, at, kind: a.kind, title: tx(a.title) + lead, body: `${fmtTime(a.at)} · ${tx(a.body)}`, fullScreen: pref.mode === 'alarm' });
  }
  return out.sort((a, b) => a.at - b.at);
}

export const alarmState = $state({
  scheduled: 0,
  exact: true,
  lastScheduled: 0,
  error: '',
  ringing: null as Alert | null,
  /** the standalone ShiftClock is installed here and rings instead */
  quiet: false,
});

/** Android: the alarm screen's buttons and the channel names in the chosen language. */
async function sendLabels() {
  if (!isAndroid) return;
  try {
    await ShiftAlarm.setLabels({ labels: { snooze: L('Snooze 5 min'), dismiss: L('Dismiss'), alarm: L('Alarm'), chAlarm: L('Shift alarms'), chAlarmDesc: L('Wake-up and nap alarms (full screen)'), chRemind: L('Shift reminders'), chRemindDesc: L('Light, caffeine, meal, walk and bedtime reminders') } });
  } catch {
    /* older build */
  }
}

let pending: ReturnType<typeof setTimeout> | null = null;

/** Re-plan alerts after any change (debounced). */
export function rescheduleSoon() {
  if (pending) clearTimeout(pending);
  pending = setTimeout(() => void reschedule(), 1500);
}

export async function reschedule() {
  alarmState.quiet = standalone.shiftclock;
  if (alarmState.quiet) {
    // the standalone ShiftClock rings on this device: nothing scheduled here
    try {
      if (isAndroid) await ShiftAlarm.cancelAll();
    } catch {
      /* ignore */
    }
    alarmState.scheduled = 0;
    alarmState.lastScheduled = Date.now();
    alarmState.error = '';
    return;
  }
  const list = collectAlerts();
  void sendLabels();
  try {
    if (isAndroid) {
      const r = await ShiftAlarm.schedule({ alarms: list.slice(0, 400) });
      alarmState.exact = r.exact;
    }
    alarmState.scheduled = list.length;
    alarmState.lastScheduled = Date.now();
    alarmState.error = '';
  } catch (e) {
    alarmState.error = (e as Error).message;
  }
}

// ---------------- Windows / browser: fire from the running app ----------------

const FIRED_KEY = 'sc.fired.v1';
function firedSet(): Set<number> {
  try {
    return new Set(JSON.parse(localStorage.getItem(FIRED_KEY) || '[]'));
  } catch {
    return new Set();
  }
}
function markFired(id: number) {
  const s = [...firedSet(), id].slice(-300);
  localStorage.setItem(FIRED_KEY, JSON.stringify(s));
}

async function notify(title: string, body: string) {
  if (isTauri) {
    const n = await import('@tauri-apps/plugin-notification');
    let ok = await n.isPermissionGranted();
    if (!ok) ok = (await n.requestPermission()) === 'granted';
    if (ok) n.sendNotification({ title, body });
    return;
  }
  if (typeof Notification !== 'undefined') {
    if (Notification.permission === 'default') await Notification.requestPermission();
    if (Notification.permission === 'granted') new Notification(title, { body });
  }
}

async function bringToFront() {
  if (!isTauri) return;
  try {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    const w = getCurrentWindow();
    await w.show();
    await w.unminimize();
    await w.setFocus();
    await w.requestUserAttention(2);
  } catch {
    /* ignore */
  }
}

let loop: ReturnType<typeof setInterval> | null = null;
export function startDesktopLoop() {
  if (isAndroid || loop) return;
  const tick = () => {
    if (standalone.shiftclock) return; // the standalone ShiftClock rings here
    const now = Date.now();
    const fired = firedSet();
    // anything due in the last 10 minutes that hasn't fired yet
    const t = today();
    const plans = plansFor(addDays(t, -1), addDays(t, 1));
    for (const p of plans) for (const it of p.items) for (const a of it.alerts || []) {
      const pref = synced.alerts[a.kind];
      if (!pref || pref.mode === 'off') continue;
      const at = a.at - (pref.lead || 0) * 60_000;
      const id = hashId(`${a.kind}|${a.at}`);
      if (at > now || now - at > 10 * 60_000 || fired.has(id)) continue;
      markFired(id);
      const alert: Alert = { id, at, kind: a.kind, title: tx(a.title), body: `${fmtTime(a.at)} · ${tx(a.body)}`, fullScreen: pref.mode === 'alarm' };
      void notify(alert.title, alert.body);
      if (alert.fullScreen) {
        alarmState.ringing = alert;
        void bringToFront();
      }
    }
  };
  tick();
  loop = setInterval(tick, 15_000);
}

export function testDesktopAlarm(full: boolean) {
  const a: Alert = { id: 1, at: Date.now(), kind: 'wake', title: L('Test alarm'), body: L('This is how Recomp Hub alarms look.'), fullScreen: full };
  void notify(a.title, a.body);
  if (full) {
    alarmState.ringing = a;
    void bringToFront();
  }
}

// ---------------- alarm tone (Windows / browser overlay) ----------------

let ctx: AudioContext | null = null;
let beepTimer: ReturnType<typeof setInterval> | null = null;
export function startTone() {
  stopTone();
  try {
    ctx = new AudioContext();
    const beep = () => {
      if (!ctx) return;
      const t0 = ctx.currentTime;
      for (let i = 0; i < 3; i++) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.frequency.value = 880;
        g.gain.setValueAtTime(0, t0 + i * 0.25);
        g.gain.linearRampToValueAtTime(0.25, t0 + i * 0.25 + 0.02);
        g.gain.linearRampToValueAtTime(0, t0 + i * 0.25 + 0.18);
        o.connect(g).connect(ctx.destination);
        o.start(t0 + i * 0.25);
        o.stop(t0 + i * 0.25 + 0.2);
      }
    };
    beep();
    beepTimer = setInterval(beep, 1600);
  } catch {
    /* no audio */
  }
}
export function stopTone() {
  if (beepTimer) clearInterval(beepTimer);
  beepTimer = null;
  try {
    void ctx?.close();
  } catch {
    /* ignore */
  }
  ctx = null;
}

// ---------------- Windows: start with Windows ----------------

export async function autostartEnabled(): Promise<boolean> {
  if (!isTauri) return false;
  const a = await import('@tauri-apps/plugin-autostart');
  return a.isEnabled();
}
export async function setAutostart(on: boolean) {
  if (!isTauri) return;
  const a = await import('@tauri-apps/plugin-autostart');
  if (on) await a.enable();
  else await a.disable();
}
