// History numbers: sessions per week, volume, personal bests, streaks, the body trend and CSV.

import { addDays, dayKey, fmtDate, fmtTime, weekStart } from './dates.ts';
import { loadLabel, loadValue } from './equipment.ts';
import type { BodyEntry, EquipmentSet, Exercise, SessionLog, WalkLog } from './models.ts';
import { GOAL_LABEL } from './models.ts';

export function sessionVolume(s: SessionLog): number {
  let v = 0;
  // kg × reps of weighted sets (dumbbells count the weight in one hand, as logged)
  for (const e of s.entries) for (const set of e.sets) if (set.load?.kg && set.reps) v += set.load.kg * set.reps;
  return Math.round(v);
}

export function sessionSets(s: SessionLog): number {
  return s.entries.reduce((t, e) => t + e.sets.length, 0);
}

export function weeklyCounts(sessions: SessionLog[], weeks: number, today: string) {
  const start = weekStart(today);
  const out: { week: string; sessions: number; volume: number; minutes: number }[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const w = addDays(start, -7 * i);
    const end = addDays(w, 7);
    const list = sessions.filter((s) => {
      const k = dayKey(s.startedAt);
      return k >= w && k < end;
    });
    out.push({ week: w, sessions: list.length, volume: list.reduce((t, s) => t + sessionVolume(s), 0), minutes: Math.round(list.reduce((t, s) => t + (s.endedAt - s.startedAt) / 60000, 0)) });
  }
  return out;
}

/** Consecutive days with a session or a walk, ending today (or yesterday if today is still open). */
export function dayStreak(sessions: SessionLog[], walks: WalkLog[], today: string): number {
  const days = new Set([...sessions.map((s) => dayKey(s.startedAt)), ...walks.map((w) => w.date)]);
  let d = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

/** Consecutive weeks reaching the session target, counting the current week if it already has. */
export function weekStreak(sessions: SessionLog[], target: number, today: string): number {
  let w = weekStart(today);
  const count = (wk: string) => sessions.filter((s) => weekStart(dayKey(s.startedAt)) === wk).length;
  let n = 0;
  if (count(w) >= target) n++;
  w = addDays(w, -7);
  while (count(w) >= target) {
    n++;
    w = addDays(w, -7);
  }
  return n;
}

export interface PB {
  exId: string;
  name: string;
  label: string;
  at: number;
  score: number;
}

export function personalBests(sessions: SessionLog[], eq: EquipmentSet, lib: Map<string, Exercise>): PB[] {
  const best = new Map<string, PB>();
  for (const s of sessions)
    for (const e of s.entries) {
      const ex = lib.get(e.exId);
      for (const set of e.sets) {
        const v = loadValue(eq, set.load);
        const amount = set.secs ?? set.reps ?? 0;
        const score = v * 10000 + amount;
        const cur = best.get(e.exId);
        if (!cur || score > cur.score) {
          const what = set.secs ? `${set.secs} s` : `× ${set.reps ?? 0}`;
          const load = loadLabel(eq, set.load, ex);
          best.set(e.exId, { exId: e.exId, name: ex?.name || e.name, label: set.load && load ? `${load} ${what}` : what.replace('× ', '') + (set.secs ? '' : ' reps'), at: set.at || s.startedAt, score });
        }
      }
    }
  return [...best.values()].sort((a, b) => b.at - a.at);
}

/** New personal bests set in this session (compared with everything before it). */
export function newBests(session: SessionLog, before: SessionLog[], eq: EquipmentSet, lib: Map<string, Exercise>): PB[] {
  const old = new Map(personalBests(before, eq, lib).map((p) => [p.exId, p.score]));
  return personalBests([session], eq, lib).filter((p) => p.score > (old.get(p.exId) ?? -1) && old.has(p.exId));
}

export interface Trend {
  points: { date: string; value: number }[];
  slopePerWeek: number; // kg (or cm) per week, negative = going down
  fit: (date: string) => number;
}

/** Least-squares trend line through dated values. */
export function trend(entries: BodyEntry[], key: 'weightKg' | 'waistCm'): Trend | null {
  const pts = entries
    .filter((e) => !e.deleted && typeof e[key] === 'number')
    .map((e) => ({ date: e.date, value: e[key] as number }))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  if (pts.length < 2) return pts.length ? { points: pts, slopePerWeek: 0, fit: () => pts[0].value } : null;
  const t0 = new Date(pts[0].date).getTime();
  const xs = pts.map((p) => (new Date(p.date).getTime() - t0) / 86400000);
  const ys = pts.map((p) => p.value);
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  const slope = den ? num / den : 0;
  const icpt = my - slope * mx;
  return { points: pts, slopePerWeek: slope * 7, fit: (date: string) => icpt + slope * ((new Date(date).getTime() - t0) / 86400000) };
}

const csvCell = (v: unknown) => {
  const s = v == null ? '' : String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** One row per logged set, so the file opens straight into a spreadsheet. */
export function sessionsCsv(sessions: SessionLog[], eq: EquipmentSet, lib: Map<string, Exercise>): string {
  const head = ['Date', 'Start', 'End', 'Session', 'Goal', 'Place', 'Energy', 'Exercise', 'Pattern', 'Equipment', 'Set', 'Reps', 'Seconds', 'Load', 'Load (kg)', 'Feel', 'Skipped', 'Session volume (kg)'];
  const rows: string[] = [head.join(',')];
  for (const s of [...sessions].sort((a, b) => a.startedAt - b.startedAt)) {
    const vol = sessionVolume(s);
    for (const e of s.entries) {
      const ex = lib.get(e.exId);
      const base = [fmtDate(s.startedAt), fmtTime(s.startedAt), fmtTime(s.endedAt), s.title, GOAL_LABEL[s.goal], s.place, s.energy, ex?.name || e.name, e.pattern, ex?.equipment || ''];
      if (!e.sets.length) {
        rows.push([...base, '', '', '', '', '', e.feel || '', e.skipped ? 'yes' : '', vol].map(csvCell).join(','));
        continue;
      }
      e.sets.forEach((set, i) => {
        rows.push([...base, i + 1, set.reps ?? '', set.secs ?? '', loadLabel(eq, set.load, ex), set.load?.kg ?? (set.load ? loadValue(eq, set.load) : ''), i === e.sets.length - 1 ? e.feel || '' : '', '', vol].map(csvCell).join(','));
      });
    }
  }
  return '﻿' + rows.join('\r\n') + '\r\n';
}
