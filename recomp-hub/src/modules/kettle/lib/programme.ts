// Programmes ("3 days a week full body, 8 weeks") that progress by themselves.
// Each training day keeps the same exercises; volume builds through each block
// (sets, rounds, work time) and every `deloadEvery`-th week is lighter. Loads and reps
// come from progression.ts, so they follow how each exercise actually went.

import { daysBetween, weekStart } from './dates.ts';
import { generate, type GenInput } from './generator.ts';
import type { Block, Goal, Place, Programme, ProgrammeDay, SessionLog, SessionPlan } from './models.ts';
import { suggest } from './progression.ts';

export interface NewProgramme {
  name: string;
  goal: Goal;
  daysPerWeek: number;
  weeks: number;
  minutes: number;
  place: Place;
  startDate: string;
  deloadEvery?: number;
}

export function buildProgrammeDays(p: NewProgramme, base: Omit<GenInput, 'goal' | 'minutes' | 'place' | 'energy'>): ProgrammeDay[] {
  const days: ProgrammeDay[] = [];
  const used: string[] = [];
  for (let i = 0; i < p.daysPerWeek; i++) {
    const plan = generate({ ...base, goal: p.goal, minutes: p.minutes, place: p.place, energy: 'normal', seed: `${p.name}|${p.startDate}|day${i}`, recent: [...(base.recent || []), ...used] });
    for (const b of plan.blocks) if (b.kind !== 'warmup' && b.kind !== 'cooldown') for (const it of b.items) used.push(it.exId);
    plan.title = `${p.name} · Day ${String.fromCharCode(65 + i)}`;
    days.push({ name: `Day ${String.fromCharCode(65 + i)}`, plan });
  }
  return days;
}

/** 0-based week of the programme for a date (can be < 0 before it starts or ≥ weeks after it ends). */
export function programmeWeek(p: Programme, date: string): number {
  return Math.floor(daysBetween(weekStart(p.startDate), weekStart(date)) / 7);
}

export function isDeload(p: Programme, week: number): boolean {
  return p.deloadEvery > 1 && week % p.deloadEvery === p.deloadEvery - 1;
}

/** Which day (A, B, C…) is next: counts this week's finished sessions of the programme. */
export function nextProgrammeDay(p: Programme, sessions: SessionLog[], date: string): { week: number; day: number; doneThisWeek: number } {
  const week = programmeWeek(p, date);
  const done = sessions.filter((s) => !s.deleted && s.programmeId === p.id && s.programmeWeek === week).length;
  return { week, day: done % Math.max(1, p.days.length), doneThisWeek: done };
}

function progressBlock(b: Block, week: number, deload: boolean, every: number): Block {
  const pos = every > 1 ? week % every : week;
  const cycle = every > 1 ? Math.floor(week / every) : 0;
  const out: Block = JSON.parse(JSON.stringify(b));
  if (b.kind === 'straight') {
    for (const it of out.items) {
      if (deload) it.sets = Math.max(1, it.sets - 1);
      else it.sets = Math.min(5, it.sets + (pos >= 2 ? 1 : 0) + (cycle >= 1 ? 1 : 0));
      if (it.secs) it.secs = deload ? Math.max(15, it.secs - 10) : it.secs + 5 * Math.min(pos, 3) + 5 * cycle;
    }
  } else if (b.kind === 'circuit' || b.kind === 'interval') {
    if (deload) out.rounds = Math.max(1, out.rounds - 1);
    else out.rounds = out.rounds + (pos >= 2 ? 1 : 0);
    for (const it of out.items) if (it.secs) it.secs = deload ? Math.max(15, it.secs - 5) : it.secs + Math.min(15, 5 * pos + 5 * cycle);
  }
  return out;
}

/** The session for a programme day in a given week, with today's loads and reps. */
export function programmeSession(p: Programme, week: number, dayIdx: number, input: Pick<GenInput, 'eq' | 'library' | 'history'>, place?: Place): SessionPlan {
  const day = p.days[dayIdx % p.days.length];
  const deload = isDeload(p, week);
  const lib = new Map(input.library.map((e) => [e.id, e]));
  const plan: SessionPlan = JSON.parse(JSON.stringify(day.plan));
  plan.place = place ?? p.place;
  plan.blocks = plan.blocks.map((b) => {
    const nb = b.kind === 'warmup' || b.kind === 'cooldown' ? b : progressBlock(b, week, deload, p.deloadEvery);
    if (nb.kind === 'warmup' || nb.kind === 'cooldown') return nb;
    for (const it of nb.items) {
      const ex = lib.get(it.exId);
      if (!ex) continue;
      const fixed = nb.kind !== 'straight';
      const s = suggest(ex, input.eq, plan.place, input.history?.get(ex.id) || [], { fixedTime: fixed });
      if (s.load) it.load = s.load;
      if (!fixed && ex.mode === 'reps' && s.reps) it.reps = deload ? Math.max(1, s.reps - 2) : s.reps;
      if (!fixed && ex.mode === 'time' && s.secs && !deload) it.secs = Math.max(it.secs ?? 0, s.secs);
      it.note = deload ? 'Deload week — lighter on purpose.' : s.reason;
    }
    return nb;
  });
  plan.title = `${p.name} · ${day.name} · week ${week + 1}${deload ? ' (deload)' : ''}`;
  plan.why = [deload ? `Week ${week + 1} of ${p.weeks}: deload — less volume so you recover.` : `Week ${week + 1} of ${p.weeks}.`];
  return plan;
}

/** Total working sets/rounds of a plan — used to check volume builds week to week. */
export function volumeOf(plan: SessionPlan): number {
  let v = 0;
  for (const b of plan.blocks) {
    if (b.kind === 'warmup' || b.kind === 'cooldown') continue;
    for (const it of b.items) v += it.sets * b.rounds * (it.secs ? it.secs / 10 : (it.reps ?? 8));
  }
  return v;
}

export function weekStartOf(date: string): string {
  return weekStart(date);
}
