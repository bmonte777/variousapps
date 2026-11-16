// What goes on the sun-path body clock for a day: ShiftClock's sleep, naps, shift, light, meals and
// caffeine cut-off (from the Shifts store) plus today's planned workout and walk (from Workouts).

import { daySummary } from './clock.svelte';
import { tx } from './tr.svelte';
import type { PathMark } from '../ui/SunPath.svelte';
import { data } from '../modules/kettle/lib/data.svelte';
import { at as ktAt } from '../modules/kettle/lib/dates';
import { GOAL_LABEL, type PlanEntry } from '../modules/kettle/lib/models';
import { L } from './tr.svelte';

export function workoutsOn(date: string): PlanEntry[] {
  return data.plans.filter((p) => p.date === date && !p.skipped);
}

export function dayMarks(date: string): PathMark[] {
  const s = daySummary(date);
  const out: PathMark[] = [];
  for (const it of s.sleeps) out.push({ kind: 'sleep', start: it.start, end: it.end, title: tx(it.title) });
  for (const it of s.naps) out.push({ kind: 'nap', start: it.start, end: it.end, title: tx(it.title) });
  if (s.shift) out.push({ kind: 'shift', start: s.shift.start, end: s.shift.end, title: tx(s.shift.title) });
  for (const it of s.light) if (it.end) out.push({ kind: 'light', start: it.start, end: it.end, title: tx(it.title) });
  for (const it of s.meals) out.push({ kind: 'meal', start: it.start, title: tx(it.title) });
  if (s.caffeine) out.push({ kind: 'caffeine', start: s.caffeine.start, title: tx(s.caffeine.title) });
  for (const p of workoutsOn(date)) {
    const start = ktAt(p.date, p.time);
    const title = p.what === 'walk' ? L('Walk') : p.goal ? L(GOAL_LABEL[p.goal]) : L('Workout');
    out.push({ kind: p.what === 'walk' ? 'walk' : 'workout', start, end: start + p.minutes * 60_000, title });
  }
  // ShiftClock's own walk suggestion when Workouts has none planned
  if (s.walk && !out.some((m) => m.kind === 'walk')) out.push({ kind: 'walk', start: s.walk.start, end: s.walk.end, title: tx(s.walk.title) });
  return out;
}
