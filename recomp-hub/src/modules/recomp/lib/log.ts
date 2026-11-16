// The Recomp daily log (LucidField www/apps/recomp.html), as pure functions so the screens, the
// Today quick-log and the tests all run the same code. Same key (recomp-log-v1), same shape, same
// rules as recomp.html, line for line:
//   { v: 1, settings: { start, target }, days: { 'yyyy-mm-dd': { w, wAt, waist, walks: [], workouts: [] } } }
// Walks:    { id, type, min, km, hr, at }      Workouts: { id, type, min, note, at }
// Stored type names stay in English exactly as LucidField writes them (the screens translate them).

export const LOG_KEY = 'recomp-log-v1';

export interface Walk {
  id: string;
  type: string;
  min: number;
  km: number | null;
  hr: number | null;
  at: string | null;
}
export interface Workout {
  id: string;
  type: string;
  min: number | null;
  note: string;
  at: string | null;
}
export interface Day {
  w?: number;
  wAt?: string;
  waist?: number;
  walks: Walk[];
  workouts: Workout[];
}
export interface LogSettings {
  start: number | null;
  target: number | null;
}
export interface Log {
  settings: LogSettings;
  days: Record<string, Day>;
}

export const WALK_TYPES = ['Zone 2 walk', 'Hill session (4×4)', 'After-meal walk', 'Other walk'];
export const WORKOUT_TYPES = ['Session A · Hinge & Push', 'Session B · Pull & Legs', 'Session C · Mixed Density', 'Jump rope', 'Calf & Achilles prep', 'Mobility', 'Other workout'];
export const WALK_QUICK = [15, 30, 60, 90, 120];
/** Weekly goals shown under the week stats (recomp.html: 6–8 h walking, bar full at 8 h; 3 strength). */
export const WALK_WEEK_FULL = 480;
export const LIFTS_WEEK = 3;

/* ---------- dates: everything keys on the local calendar day ---------- */
export function pad(n: number): string {
  return String(n).padStart(2, '0');
}
export function keyOf(d: Date): string {
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}
export function dateOf(k: string): Date {
  const p = k.split('-');
  return new Date(+p[0], +p[1] - 1, +p[2]);
}
export function addDays(k: string, n: number): string {
  const d = dateOf(k);
  d.setDate(d.getDate() + n);
  return keyOf(d);
}
export function hhmm(d: Date): string {
  return pad(d.getHours()) + ':' + pad(d.getMinutes());
}
export function diffDays(a: string, b: string): number {
  return Math.round((dateOf(a).getTime() - dateOf(b).getTime()) / 86400000);
}
export function weekStart(k: string): string {
  const d = dateOf(k);
  const wd = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - wd);
  return keyOf(d);
}
export function monthOf(k: string): string {
  return k.slice(0, 7);
}

/* ---------- data ---------- */
export function emptyLog(): Log {
  return { settings: { start: 110, target: 92 }, days: {} };
}

/** recomp.html's loader: anything without `days` is ignored and the defaults stay. */
export function parseLog(raw: string | null | undefined): Log {
  const state = emptyLog();
  try {
    const j = JSON.parse(raw as string);
    if (j && j.days) {
      state.days = j.days;
      if (j.settings) state.settings = j.settings;
    }
  } catch {
    /* ignore, as recomp.html does */
  }
  return state;
}

/** recomp.html's save(): exactly this object, in this key order. */
export function serializeLog(log: Log): string {
  return JSON.stringify({ v: 1, settings: log.settings, days: log.days });
}

export function day(log: Log, k: string, create: true): Day;
export function day(log: Log, k: string, create?: boolean): Day | undefined;
export function day(log: Log, k: string, create?: boolean): Day | undefined {
  if (!log.days[k] && create) log.days[k] = { walks: [], workouts: [] };
  return log.days[k];
}
export function clean(log: Log, k: string) {
  const d = log.days[k];
  if (d && d.w == null && d.waist == null && !d.walks.length && !d.workouts.length) delete log.days[k];
}
/** "" → null; "108,4" → 108.4; junk → NaN */
export function num(s: string | number | null | undefined): number | null {
  if (s == null) return null;
  const t = String(s).trim().replace(',', '.');
  if (t === '') return null;
  const v = parseFloat(t);
  return isFinite(v) ? v : NaN;
}
export function uid(now = Date.now(), rnd = Math.random): string {
  return now.toString(36) + rnd().toString(36).slice(2, 6);
}
export function fmtKg(v: number): string {
  return v.toFixed(1);
}

export function weightsUpTo(log: Log, k: string): string[] {
  return Object.keys(log.days)
    .filter((x) => x <= k && log.days[x].w != null)
    .sort();
}
/** Mean of the weights logged in the 7 days ending on k. */
export function avg7(log: Log, k: string): number | null {
  const from = addDays(k, -6);
  let s = 0;
  let n = 0;
  for (const x in log.days) if (x >= from && x <= k && log.days[x].w != null) {
    s += log.days[x].w!;
    n++;
  }
  return n ? s / n : null;
}

/* ---------- edits (each returns an error key, or null when saved) ---------- */
export type LogError = 'weight' | 'waist' | 'walkMin' | 'walkNums' | 'workMin' | 'settingKg';

/** recomp.html › saveWeight */
export function setWeight(log: Log, k: string, input: string, now = new Date()): LogError | null {
  const v = num(input);
  const d = day(log, k, true);
  if (v === null) {
    delete d.w;
    delete d.wAt;
  } else if (isNaN(v) || v < 30 || v > 300) {
    clean(log, k);
    return 'weight';
  } else {
    const r = Math.round(v * 10) / 10;
    if (d.w !== r) {
      d.w = r;
      d.wAt = hhmm(now);
    }
  }
  clean(log, k);
  return null;
}

/** recomp.html › the waist field */
export function setWaist(log: Log, k: string, input: string): LogError | null {
  const v = num(input);
  const d = day(log, k, true);
  if (v === null) delete d.waist;
  else if (isNaN(v) || v < 40 || v > 250) {
    clean(log, k);
    return 'waist';
  } else d.waist = Math.round(v * 10) / 10;
  clean(log, k);
  return null;
}

/** recomp.html › walkSave. `isToday` decides whether the time is noted. */
export function addWalk(log: Log, k: string, f: { type: string; min: string; km?: string; hr?: string }, now = new Date(), isToday = true, id = uid(now.getTime())): LogError | null {
  const min = num(f.min);
  const km = num(f.km ?? '');
  const hr = num(f.hr ?? '');
  if (!min || isNaN(min) || min <= 0 || min > 600) return 'walkMin';
  if ((km !== null && isNaN(km)) || (hr !== null && isNaN(hr))) return 'walkNums';
  const at = isToday ? hhmm(now) : null;
  day(log, k, true).walks.push({ id, type: f.type, min: Math.round(min), km: km == null ? null : Math.round(km * 100) / 100, hr: hr == null ? null : Math.round(hr), at });
  return null;
}

/** recomp.html › workSave */
export function addWorkout(log: Log, k: string, f: { type: string; min: string; note: string }, now = new Date(), isToday = true, id = uid(now.getTime())): LogError | null {
  const min = num(f.min);
  const note = f.note.trim();
  if (min !== null && (isNaN(min) || min <= 0 || min > 600)) return 'workMin';
  const at = isToday ? hhmm(now) : null;
  day(log, k, true).workouts.push({ id, type: f.type, min: min == null ? null : Math.round(min), note, at });
  return null;
}

export function removeWalk(log: Log, k: string, id: string) {
  const d = day(log, k);
  if (!d) return;
  d.walks = d.walks.filter((x) => x.id !== id);
  clean(log, k);
}
export function removeWorkout(log: Log, k: string, id: string) {
  const d = day(log, k);
  if (!d) return;
  d.workouts = d.workouts.filter((x) => x.id !== id);
  clean(log, k);
}

/** recomp.html › the start / target fields: "" saves null, as there. */
export function setSetting(log: Log, which: 'start' | 'target', input: string): LogError | null {
  const v = num(input);
  if (v !== null && (isNaN(v) || v < 30 || v > 300)) return 'settingKg';
  log.settings[which] = v;
  return null;
}

/* ---------- week and progress (recomp.html › renderStats) ---------- */
export interface Stats {
  avg: number | null;
  lost: number | null; // start − 7-day average (negative = gained)
  toGo: number | null;
  walkMin: number;
  lifts: number;
}
export function stats(log: Log, sel: string): Stats {
  const a = avg7(log, sel);
  const st = log.settings;
  const ws = weekStart(sel);
  const we = addDays(ws, 6);
  let walk = 0;
  let lifts = 0;
  for (const k in log.days) if (k >= ws && k <= we) {
    log.days[k].walks.forEach((w) => (walk += w.min || 0));
    log.days[k].workouts.forEach((w) => {
      if (/^Session [ABC]/.test(w.type)) lifts++;
    });
  }
  return {
    avg: a,
    lost: a != null && st.start ? st.start - a : null,
    toGo: a != null && st.target ? Math.max(0, a - st.target) : null,
    walkMin: walk,
    lifts,
  };
}

/** The day's change against the last earlier weigh-in. */
export function changeVsPrev(log: Log, sel: string): { from: string; change: number } | null {
  const d = log.days[sel];
  if (!d || d.w == null) return null;
  const prev = weightsUpTo(log, addDays(sel, -1));
  if (!prev.length) return null;
  const pk = prev[prev.length - 1];
  return { from: pk, change: d.w - log.days[pk].w! };
}

/* ---------- trend chart points (recomp.html › renderChart) ---------- */
export interface Pt {
  k: string;
  w: number;
  a: number;
  x: number;
}
export function chartPoints(log: Log, end: string, rangeDays: number): Pt[] {
  const start = addDays(end, -(rangeDays - 1));
  return Object.keys(log.days)
    .filter((k) => k >= start && k <= end && log.days[k].w != null)
    .sort()
    .map((k) => ({ k, w: log.days[k].w!, a: avg7(log, k)!, x: diffDays(k, start) }));
}

/* ---------- backup, restore, CSV (recomp.html) ---------- */
export function backupText(log: Log): string {
  return JSON.stringify({ v: 1, settings: log.settings, days: log.days }, null, 1);
}

/** recomp.html › Restore: merges the file's days over this device's; returns the number of days. */
export function restore(log: Log, text: string): number {
  const d = JSON.parse(text);
  if (!d || typeof d.days !== 'object') throw new Error('not a backup');
  let n = 0;
  Object.keys(d.days).forEach((k) => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(k)) {
      const x = d.days[k];
      log.days[k] = { w: x.w, wAt: x.wAt, waist: x.waist, walks: Array.isArray(x.walks) ? x.walks : [], workouts: Array.isArray(x.workouts) ? x.workouts : [] };
      n++;
    }
  });
  if (d.settings) log.settings = d.settings;
  return n;
}

export function csv(log: Log): string {
  const rows: (string | number)[][] = [['date', 'weight_kg', 'weight_time', 'waist_cm', 'walk_minutes', 'walks', 'workout_minutes', 'workouts']];
  Object.keys(log.days)
    .sort()
    .forEach((k) => {
      const d = log.days[k];
      rows.push([
        k,
        d.w != null ? d.w : '',
        d.wAt || '',
        d.waist != null ? d.waist : '',
        d.walks.reduce((s, w) => s + (w.min || 0), 0),
        d.walks.map((w) => w.type + ' ' + w.min + 'min').join('; '),
        d.workouts.reduce((s, w) => s + (w.min || 0), 0),
        d.workouts.map((w) => w.type + (w.note ? ' (' + w.note + ')' : '')).join('; '),
      ]);
    });
  return rows
    .map((r) =>
      r
        .map((c) => {
          const s = String(c);
          return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
        })
        .join(','),
    )
    .join('\n');
}

/* ---------- the shopping list ticks (recomp-plan.html) ---------- */
export const SHOP_KEY = 'recomp7-shop';
/** { "<checkbox index>": 1 } — recomp-plan.html's own loader. */
export function parseShop(raw: string | null | undefined): Record<string, number> {
  try {
    return JSON.parse(raw || '{}') || {};
  } catch {
    return {};
  }
}
