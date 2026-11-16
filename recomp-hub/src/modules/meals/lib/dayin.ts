// What the generator needs to know about each day of a week, from the hub's clock: the kind of day
// and the five slots at Shifts' (ShiftClock's) meal times (plan.ts › mealDayFrom), whether each
// slot falls inside a work shift, and the Kettle session planned that day. Pure code: the app
// feeds it the Shifts store and Kettle's plans; the tests feed it ShiftClock's own engine.

import type { DaySummary } from '../../../lib/daysum.ts';
import type { MealDay } from '../../recomp/lib/plan.ts';
import type { DayIn, TrainIn } from './generator.ts';

/** A Kettle plan entry, as much of it as the generator reads. */
export interface Session {
  what: 'session' | 'walk';
  goal?: TrainIn['goal'];
  minutes: number;
  /** epoch ms */
  at: number | null;
  skipped?: boolean;
}

/** Is `t` inside one of the work shifts around the day (yesterday's night, today's, tonight's)? */
export function onShiftAt(sum: DaySummary, t: number): boolean {
  for (const p of sum.around) for (const i of p.items) if (i.kind === 'shift' && i.end != null && t >= i.start && t <= i.end) return true;
  return false;
}

/** The day's training: the longest real session (a mobility session counts as rest). */
export function trainOf(sessions: Session[]): TrainIn | null {
  const s = sessions.filter((x) => x.what === 'session' && !x.skipped).sort((a, b) => (a.goal === 'mobility' ? 1 : 0) - (b.goal === 'mobility' ? 1 : 0) || b.minutes - a.minutes)[0];
  return s ? { goal: s.goal ?? 'strength', minutes: s.minutes, at: s.at } : null;
}

export function dayIn(date: string, md: MealDay, sum: DaySummary, sessions: Session[]): DayIn {
  return {
    date,
    kind: md.kind,
    slots: md.slots.map((s) => ({ slot: s.slot, at: s.at, onShift: s.at != null && onShiftAt(sum, s.at) })),
    train: trainOf(sessions),
  };
}
