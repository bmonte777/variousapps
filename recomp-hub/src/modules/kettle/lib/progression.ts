// Progressive overload. After each exercise you rate it "too easy / just right / too hard";
// the next suggestion comes from that rating and what you actually logged.
//
// Rules (reps exercises with a load — kettlebell, dumbbells, bands, ropes):
//   too easy   → next heavier load and the bottom of the rep range; already at the heaviest → +2 reps
//   just right → double progression: +1 rep per session until the top of the range, then the next
//                heavier load at the bottom of the range
//   too hard   → same load, 2 reps fewer; too hard twice in a row → next lighter load
// Reps exercises without a load (bodyweight, TRX): easy +3 reps, right +1, hard −2; past the top of the
// range the suggestion says to move to the harder variation.
// Timed exercises: easy +10 s (or a heavier rope), right +5 s, hard −5 s (never below 15 s).
// When the work time is fixed by a circuit or interval, only the load moves.
// No rating given → "just right" if every set hit its target, otherwise "too hard".

import { ladder, rungIndex, startLoad } from './equipment.ts';
import type { EntryLog, EquipmentSet, Exercise, Feel, Load, Place } from './models.ts';

export interface HistoryEntry {
  at: number;
  entry: EntryLog;
}

export interface Suggestion {
  load?: Load;
  reps?: number;
  secs?: number;
  change: 'new' | 'up' | 'same' | 'down';
  reason: string;
}

function lastReps(e: EntryLog): number | undefined {
  const r = e.sets.map((s) => s.reps).filter((x): x is number => x != null);
  return r.length ? Math.min(...r) : undefined;
}
function lastSecs(e: EntryLog): number | undefined {
  const r = e.sets.map((s) => s.secs).filter((x): x is number => x != null);
  return r.length ? Math.min(...r) : undefined;
}
function lastLoad(e: EntryLog): Load | undefined {
  for (let i = e.sets.length - 1; i >= 0; i--) if (e.sets[i].load) return e.sets[i].load;
  return e.target?.load;
}

export function impliedFeel(e: EntryLog): Feel {
  if (e.feel) return e.feel;
  const t = e.target;
  if (!t || !e.sets.length) return 'right';
  const enoughSets = e.sets.length >= t.sets;
  const hitReps = t.reps == null || e.sets.every((s) => (s.reps ?? 0) >= (t.reps as number));
  const hitSecs = t.secs == null || e.sets.every((s) => (s.secs ?? 0) >= (t.secs as number) - 1);
  return enoughSets && hitReps && hitSecs ? 'right' : 'hard';
}

export function suggest(ex: Exercise, eq: EquipmentSet, place: Place, history: HistoryEntry[], opts: { fixedTime?: boolean } = {}): Suggestion {
  const rungs = ladder(eq, ex, place);
  const done = history.filter((h) => !h.entry.skipped && h.entry.sets.length).sort((a, b) => b.at - a.at);
  const [lo, hi] = ex.reps ?? [8, 12];
  if (!done.length) {
    return {
      load: startLoad(eq, ex, place),
      reps: ex.mode === 'reps' ? lo : undefined,
      secs: ex.mode === 'time' ? ex.secs : undefined,
      change: 'new',
      reason: 'First time — start here and rate it afterwards.',
    };
  }
  const last = done[0].entry;
  const feel = impliedFeel(last);
  const prevFeel = done[1] ? impliedFeel(done[1].entry) : null;
  const curLoad = lastLoad(last);
  let idx = rungIndex(rungs, curLoad);
  if (idx < 0 && rungs.length) idx = rungIndex(rungs, startLoad(eq, ex, place));
  const loadAt = (i: number) => (rungs.length ? rungs[Math.max(0, Math.min(rungs.length - 1, i))].load : undefined);
  const heavier = idx >= 0 && idx < rungs.length - 1;
  const lighter = idx > 0;

  if (ex.mode === 'time') {
    const s = lastSecs(last) ?? ex.secs ?? 30;
    const ropeOrLoad = rungs.length > 0;
    if (feel === 'easy') {
      if (ropeOrLoad && heavier && (opts.fixedTime || ex.load === 'rope' || ex.load === 'weight')) return { load: loadAt(idx + 1), secs: opts.fixedTime ? undefined : s, change: 'up', reason: 'Too easy last time — heavier.' };
      if (opts.fixedTime) return { load: loadAt(idx), change: 'same', reason: 'Too easy — push the pace inside the same time.' };
      return { load: loadAt(idx), secs: s + 10, change: 'up', reason: 'Too easy last time — 10 s longer.' };
    }
    if (feel === 'hard') {
      if (prevFeel === 'hard' && lighter) return { load: loadAt(idx - 1), secs: opts.fixedTime ? undefined : s, change: 'down', reason: 'Too hard twice — lighter.' };
      if (opts.fixedTime) return { load: loadAt(idx), change: 'same', reason: 'Too hard — same load, steadier pace.' };
      return { load: loadAt(idx), secs: Math.max(15, s - 5), change: 'down', reason: 'Too hard last time — 5 s shorter.' };
    }
    if (opts.fixedTime) return { load: loadAt(idx), change: 'same', reason: 'Just right — same again.' };
    const cap = (ex.secs ?? 30) * 2;
    if (s >= cap && heavier) return { load: loadAt(idx + 1), secs: ex.secs, change: 'up', reason: 'Hit the time cap — heavier, back to the base time.' };
    return { load: loadAt(idx), secs: Math.min(cap, s + 5), change: s + 5 <= cap ? 'up' : 'same', reason: s + 5 <= cap ? 'Just right — 5 s longer.' : 'At the time cap — try the harder variation.' };
  }

  // reps
  const r = lastReps(last) ?? lo;
  if (rungs.length && idx >= 0) {
    if (feel === 'easy') {
      if (heavier) return { load: loadAt(idx + 1), reps: lo, change: 'up', reason: 'Too easy last time — next weight up.' };
      return { load: loadAt(idx), reps: Math.min(hi + 6, r + 2), change: 'up', reason: 'Too easy, and this is your heaviest — 2 more reps.' };
    }
    if (feel === 'hard') {
      if (prevFeel === 'hard' && lighter) return { load: loadAt(idx - 1), reps: lo, change: 'down', reason: 'Too hard twice — one step lighter.' };
      return { load: loadAt(idx), reps: Math.max(Math.min(lo, r), r - 2, 1), change: 'down', reason: 'Too hard last time — 2 reps fewer.' };
    }
    if (r >= hi) {
      if (heavier) return { load: loadAt(idx + 1), reps: lo, change: 'up', reason: `Top of the range (${hi}) — next weight up.` };
      return { load: loadAt(idx), reps: Math.min(hi + 6, r + 1), change: 'up', reason: 'Heaviest you own — keep adding reps.' };
    }
    return { load: loadAt(idx), reps: Math.min(hi, r + 1), change: 'up', reason: 'Just right — one more rep.' };
  }
  // no load: bodyweight and TRX
  if (feel === 'easy') return { reps: r + 3, change: 'up', reason: r + 3 > hi ? 'Too easy — move to the harder variation when you can.' : 'Too easy last time — 3 more reps.' };
  if (feel === 'hard') return { reps: Math.max(3, r - 2), change: 'down', reason: 'Too hard last time — 2 reps fewer.' };
  if (r >= hi) return { reps: Math.min(hi + 5, r + 1), change: 'up', reason: 'Top of the range — try the harder variation.' };
  return { reps: r + 1, change: 'up', reason: 'Just right — one more rep.' };
}

/** Best result per exercise, for personal bests. Returns a comparable score and a label. */
export function bestOf(ex: Pick<Exercise, 'mode' | 'load'>, sets: { reps?: number; secs?: number; value: number }[]): { score: number; value: number; reps?: number; secs?: number } | null {
  if (!sets.length) return null;
  let best: { score: number; value: number; reps?: number; secs?: number } | null = null;
  for (const s of sets) {
    const score = ex.mode === 'time' ? s.value * 10000 + (s.secs ?? 0) : s.value * 10000 + (s.reps ?? 0);
    if (!best || score > best.score) best = { score, value: s.value, reps: s.reps, secs: s.secs };
  }
  return best;
}
