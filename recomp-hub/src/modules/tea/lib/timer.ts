// Steep's brewing timer as pure functions (the `T` object and setInfusion / adjust / startPause /
// tick / paintTimer in tea/web/app.js). The app and the tests run the same code; `now` is passed
// in so the tests can drive the clock. Labels are English keys for L().

import { defaultSteep, mmss, RESTEEP_ADD, type Tea } from './teas.ts';

export interface TimerState {
  teaId: string;
  category: string;
  /** infusion number, 1-based */
  inf: number;
  max: number;
  /** steep time of the first infusion (seconds) */
  base: number;
  total: number;
  left: number;
  /** epoch ms the brew ends (while running) */
  end: number;
  running: boolean;
  /** finished and not reset yet (app.js adds .done to the timer) */
  done: boolean;
}

/** A fresh timer for a tea, as openDetail sets it up. */
export function newTimer(t: Tea): TimerState {
  const base = defaultSteep(t);
  return { teaId: t.id, category: t.category, inf: 1, max: 1 + t.resteeps, base, total: base, left: base, end: 0, running: false, done: false };
}

/** setInfusion(n): stops, and sets the steep time for infusion n (each one longer by the type's step). */
export function setInfusion(s: TimerState, n: number): TimerState {
  const total = s.base + (n - 1) * (RESTEEP_ADD[s.category] || 30);
  return { ...s, inf: n, total, left: total, running: false, end: 0, done: false };
}

/** −15 s / +15 s (app.js adjust): while running the end moves; never under 5 s. */
export function adjust(s: TimerState, d: number): TimerState {
  if (s.running) return { ...s, end: s.end + d * 1000, total: Math.max(5, s.total + d) };
  const total = Math.max(5, s.total + d);
  return { ...s, total, left: total };
}

/** Start or resume (app.js startPause when not running). */
export function start(s: TimerState, now: number): TimerState {
  const base = s.left <= 0 ? setInfusion(s, s.inf) : s;
  return { ...base, end: now + base.left * 1000, running: true, done: false };
}

/** Pause (app.js startPause when running). */
export function pause(s: TimerState, now: number): TimerState {
  return { ...s, left: Math.max(0, (s.end - now) / 1000), running: false };
}

/** stopTimer(true): stop and put the full time back (leaving the tea, Reset). */
export function stop(s: TimerState): TimerState {
  return { ...s, running: false, left: s.total, done: false };
}

/** tick(): time left; at zero the brew is finished. */
export function tick(s: TimerState, now: number): TimerState {
  const left = (s.end - now) / 1000;
  if (left <= 0) return { ...s, left: 0, running: false, done: true };
  return { ...s, left };
}

// ---------------------------------------------------------------- what the timer shows (paintTimer)
export const clockText = (s: TimerState) => mmss(Math.ceil(s.left));
export const progress = (s: TimerState) => (s.total ? (1 - s.left / s.total) * 100 : 0);
/** [English key, value] for the main button. */
export function startLabel(s: TimerState): [string, string?] {
  if (s.running) return ['Pause'];
  if (s.left <= 0) return ['Brew again'];
  if (s.left < s.total) return ['Resume'];
  return ['Start · {0}', mmss(s.total)];
}
export function stateLabel(s: TimerState): string {
  return s.running ? 'Steeping' : s.left <= 0 ? 'Ready to pour' : s.left < s.total ? 'Paused' : 'Ready';
}
export const canNext = (s: TimerState) => s.inf < s.max;
