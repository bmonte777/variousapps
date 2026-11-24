// A finished walk or ride, and how it goes into the Recomp daily log (pure, so the tests run it).
//
// Walks go in as a walk of the type you pick (LucidField's own walk types), with minutes and km —
// exactly what you would type in Recomp › Daily log › Add walk. Rides go in as a workout of type
// "Other workout" with the minutes and a note ("Bike ride · 18.4 km"), because LucidField has no ride
// type and a ride must not count towards the week's walking. LucidField reads both unchanged.
// The route itself stays on this device (it never goes into a Gist).

import * as lg from '../../recomp/lib/log.ts';
import { clean, fromPts, splits, stats, toPts, type ActType, type Fix, type Pt, type Split, type Stats, type Times } from './geo.ts';

export interface Logged {
  day: string; // yyyy-mm-dd
  id: string; // the walk's or workout's id in recomp-log-v1
  kind: 'walk' | 'workout';
}

export interface Activity {
  v: 1;
  id: string;
  type: ActType;
  name: string;
  startedAt: number;
  endedAt: number;
  pausedMs: number;
  stats: Stats;
  splits: Split[];
  walkType: string | null;
  logged: Logged | null;
  /** the route's start, for the list (the points themselves are stored apart) */
  start: [number, number] | null;
  /** a small SVG path of the route for the list */
  thumb: string;
}

export interface Stored extends Activity {
  pts: Pt[];
}

export function newId(now = Date.now()): string {
  return 'act-' + now.toString(36) + Math.random().toString(36).slice(2, 6);
}

/** Raw fixes + times → a finished activity (not yet saved). */
export function build(raw: Fix[], type: ActType, times: Times, opts: { name: string; weightKg: number | null; thumb: (t: Fix[]) => string; id?: string }): { act: Activity; pts: Pt[]; track: Fix[] } {
  const track = clean(raw, type);
  const st = stats(track, type, times, opts.weightKg);
  const act: Activity = {
    v: 1,
    id: opts.id ?? newId(times.startedAt),
    type,
    name: opts.name,
    startedAt: times.startedAt,
    endedAt: times.endedAt,
    pausedMs: times.pausedMs,
    stats: st,
    splits: splits(track, type),
    walkType: type === 'walk' ? lg.WALK_TYPES[0] : null,
    logged: null,
    start: track.length ? [track[0].lat, track[0].lon] : null,
    thumb: opts.thumb(track),
  };
  return { act, pts: toPts(track, times.startedAt), track };
}

export function trackOf(s: Stored): Fix[] {
  return fromPts(s.pts, s.startedAt);
}

/** Minutes that go into the log: the time you were out, pauses taken off (at least 1). */
export function logMinutes(a: Activity): number {
  return Math.max(1, Math.round(a.stats.active / 60));
}
export function logKm(a: Activity): number {
  return Math.round(a.stats.distance / 10) / 100;
}

/**
 * Put the activity into the daily log on its start day, with its start time. Returns where it went,
 * or the log's own error key. `rideNote` is the note's text in the chosen language, e.g.
 * "Bike ride · 18.4 km".
 */
export function addToLog(log: lg.Log, a: Activity, walkType: string, rideNote: string): Logged | lg.LogError {
  const start = new Date(a.startedAt);
  const day = lg.keyOf(start);
  const id = lg.uid(a.startedAt);
  const min = String(logMinutes(a));
  if (a.type === 'walk') {
    const type = lg.WALK_TYPES.includes(walkType) ? walkType : lg.WALK_TYPES[0];
    const err = lg.addWalk(log, day, { type, min, km: String(logKm(a)) }, start, true, id);
    return err ?? { day, id, kind: 'walk' };
  }
  const err = lg.addWorkout(log, day, { type: 'Other workout', min, note: rideNote }, start, true, id);
  return err ?? { day, id, kind: 'workout' };
}

/** Is the log entry this activity made still there? (You may have removed it in Recomp.) */
export function stillLogged(log: lg.Log, l: Logged | null): boolean {
  if (!l) return false;
  const d = log.days[l.day];
  if (!d) return false;
  return l.kind === 'walk' ? d.walks.some((w) => w.id === l.id) : d.workouts.some((w) => w.id === l.id);
}

export function removeFromLog(log: lg.Log, l: Logged) {
  if (l.kind === 'walk') lg.removeWalk(log, l.day, l.id);
  else lg.removeWorkout(log, l.day, l.id);
}

/* ---------- progress ---------- */
export interface Totals {
  count: number;
  distance: number; // m
  time: number; // s (active)
  gain: number;
}
const zero = (): Totals => ({ count: 0, distance: 0, time: 0, gain: 0 });

export function totals(acts: Activity[], type: ActType, from: number, to = Infinity): Totals {
  const t = zero();
  for (const a of acts) {
    if (a.type !== type || a.startedAt < from || a.startedAt >= to) continue;
    t.count++;
    t.distance += a.stats.distance;
    t.time += a.stats.active;
    t.gain += a.stats.gain;
  }
  return t;
}

/** Monday 00:00 of the week holding `ms`, local time. */
export function weekStartMs(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}
export function monthStartMs(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}
export function yearStartMs(ms: number): number {
  return new Date(new Date(ms).getFullYear(), 0, 1).getTime();
}

/** Distance per week for the last n weeks (oldest first), walks and rides apart. */
export function weeks(acts: Activity[], now: number, n = 12): { start: number; walk: number; ride: number }[] {
  const out: { start: number; walk: number; ride: number }[] = [];
  let ws = weekStartMs(now);
  const starts: number[] = [];
  for (let i = 0; i < n; i++) {
    starts.unshift(ws);
    const d = new Date(ws);
    d.setDate(d.getDate() - 7);
    ws = d.getTime();
  }
  for (let i = 0; i < n; i++) {
    const from = starts[i];
    const to = i + 1 < n ? starts[i + 1] : Infinity;
    out.push({ start: from, walk: totals(acts, 'walk', from, to).distance, ride: totals(acts, 'ride', from, to).distance });
  }
  return out;
}

export interface Bests {
  longest: Activity | null; // distance
  longestTime: Activity | null;
  fastest: Activity | null; // average moving speed, at least 1 km
  climb: Activity | null;
}
export function bests(acts: Activity[], type: ActType): Bests {
  const mine = acts.filter((a) => a.type === type);
  const top = (f: (a: Activity) => number, ok: (a: Activity) => boolean = () => true) => mine.filter(ok).reduce<Activity | null>((b, a) => (!b || f(a) > f(b) ? a : b), null);
  return {
    longest: top((a) => a.stats.distance),
    longestTime: top((a) => a.stats.active),
    fastest: top((a) => a.stats.avgSpeed, (a) => a.stats.distance >= 1000),
    climb: top((a) => a.stats.gain, (a) => a.stats.gain > 0),
  };
}
