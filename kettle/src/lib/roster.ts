// ShiftClock integration: read shiftclock-roster.json (written by ShiftClock to its secret Gist),
// work out what each day looks like, suggest lighter sessions after nights and on switch-over
// days, and lay out a weekly plan of sessions and walks around the shifts.

import { addDays, at, dayKey, hm, hmStr, localIsoToMs } from './dates.ts';
import type { Energy, Goal } from './models.ts';

export interface RosterFileDay {
  date: string;
  code: string;
  name: string;
  kind: 'work' | 'off' | 'standby';
  category: 'night' | 'late' | 'early' | 'day' | 'off' | 'standby';
  start: string | null;
  end: string | null;
  extra: { start: string; end: string } | null;
  afterNight: boolean;
  recovery: boolean;
  flag: string | null;
  note: string;
}

export interface Roster {
  updated: string;
  timezone: string;
  days: Map<string, RosterFileDay>;
}

export function parseRoster(raw: unknown): Roster {
  const j = (typeof raw === 'string' ? JSON.parse(raw) : raw) as Record<string, unknown>;
  if (!j || j.format !== 'shiftclock-roster') throw new Error('Not a ShiftClock roster file (format is not "shiftclock-roster").');
  if (j.version !== 1) throw new Error(`Roster version ${String(j.version)} is newer than this Kettle understands.`);
  const days = new Map<string, RosterFileDay>();
  for (const d of (j.days as RosterFileDay[]) || []) {
    if (!d || typeof d.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) continue;
    days.set(d.date, {
      date: d.date,
      code: String(d.code ?? ''),
      name: String(d.name ?? ''),
      kind: d.kind === 'off' || d.kind === 'standby' ? d.kind : 'work',
      category: (['night', 'late', 'early', 'day', 'off', 'standby'] as const).includes(d.category) ? d.category : 'day',
      start: d.start || null,
      end: d.end || null,
      extra: d.extra && d.extra.start && d.extra.end ? d.extra : null,
      afterNight: !!d.afterNight,
      recovery: !!d.recovery,
      flag: d.flag ?? null,
      note: String(d.note ?? ''),
    });
  }
  return { updated: String(j.updated ?? ''), timezone: String(j.timezone ?? ''), days };
}

type Group = 'N' | 'D' | 'O';
const group = (d?: RosterFileDay): Group => (!d || d.kind !== 'work' ? 'O' : d.category === 'night' ? 'N' : 'D');

export interface DayInfo {
  date: string;
  shift?: RosterFileDay;
  label: string; // "Night 19:00–07:00", "Off"
  afterNight: boolean;
  switchOver: boolean;
  recovery: boolean;
  nightTonight: boolean;
  busy: [number, number][]; // minutes from this day's 00:00 (can run past 24:00)
}

function shiftsTouching(r: Roster, date: string): { s: number; e: number; night: boolean }[] {
  const out: { s: number; e: number; night: boolean }[] = [];
  for (const k of [addDays(date, -1), date, addDays(date, 1)]) {
    const d = r.days.get(k);
    if (!d || d.kind !== 'work') continue;
    if (d.start && d.end) out.push({ s: localIsoToMs(d.start), e: localIsoToMs(d.end), night: d.category === 'night' });
    if (d.extra) out.push({ s: localIsoToMs(d.extra.start), e: localIsoToMs(d.extra.end), night: d.category === 'night' });
  }
  return out;
}

export function dayInfo(r: Roster | null, date: string): DayInfo {
  if (!r) return { date, label: '', afterNight: false, switchOver: false, recovery: false, nightTonight: false, busy: [] };
  const d = r.days.get(date);
  const day0 = at(date, '00:00');
  const day1 = at(addDays(date, 1), '00:00');
  const touching = shiftsTouching(r, date);
  const busy: [number, number][] = touching
    .filter((x) => x.e > day0 && x.s < day1)
    .map((x) => [Math.round((x.s - day0) / 60000), Math.round((x.e - day0) / 60000)] as [number, number])
    .sort((a, b) => a[0] - b[0]);
  // a night shift that finished this morning
  const endedNight = touching.some((x) => x.night && x.e > day0 && x.e <= day0 + 14 * 3600000 && x.s < day0 + 6 * 3600000);
  const afterNight = !!d?.afterNight || endedNight;
  const gY = group(r.days.get(addDays(date, -1)));
  const gT = group(d);
  const gN = group(r.days.get(addDays(date, 1)));
  const switchOver = !!d?.recovery || (gT !== 'O' && gY !== 'O' && gT !== gY) || (gT === 'D' && gN === 'N') || (gT === 'O' && gY === 'N' && gN === 'D') || (gT === 'O' && gY === 'D' && gN === 'N');
  const nightTonight = gT === 'N' && !!d?.start && localIsoToMs(d.start) >= day0 + 12 * 3600000;
  const label = !d ? '' : d.kind === 'off' ? d.name || 'Off' : d.start && d.end ? `${d.name || d.code} ${d.start.slice(11)}–${d.end.slice(11)}` : d.name || d.code;
  return { date, shift: d, label, afterNight, switchOver, recovery: !!d?.recovery, nightTonight, busy };
}

export interface Advice {
  goal: Goal;
  minutes: number;
  energy: Energy;
  lighter: boolean;
  notes: string[];
}

/** Adjusts a requested session for the day's shifts. */
export function shiftAdvice(info: DayInfo, req: { goal: Goal; minutes: number; energy: Energy }): Advice {
  const notes: string[] = [];
  let { goal, minutes, energy } = req;
  let lighter = false;
  if (info.afterNight) {
    lighter = true;
    minutes = Math.min(minutes, 25);
    energy = 'low';
    if (goal === 'intervals' || goal === 'circuit') goal = 'mobility';
    notes.push('After a night shift: shorter and lighter today' + (goal === 'mobility' ? ' — mobility work.' : '.'));
  } else if (info.switchOver) {
    lighter = true;
    minutes = Math.min(minutes, 30);
    energy = energy === 'high' ? 'normal' : 'low';
    if (goal === 'intervals') goal = 'circuit';
    notes.push('Switch-over day: a shorter, easier session helps your body clock settle.');
  }
  if (info.nightTonight && info.shift?.start) {
    const start = hm(info.shift.start.slice(11));
    notes.push(`Night shift at ${info.shift.start.slice(11)} — finish training by ${hmStr(start - 180)}.`);
  }
  return { goal, minutes, energy, lighter, notes };
}

// ---------------------------------------------------------------- weekly plan
export interface WeekOpts {
  weekStart: string; // a Monday
  roster: Roster | null;
  sessions: number;
  walks: number;
  walkMinutes: [number, number];
  sessionMinutes: number;
  sessionTime: string; // preferred "HH:MM"
  walkTime: string;
  goals?: Goal[]; // rotation; default by count
  today?: string; // days before this are skipped
}

export interface PlanDraft {
  date: string;
  time: string;
  what: 'session' | 'walk';
  goal?: Goal;
  minutes: number;
  energy?: Energy;
  note: string;
}

const DAY_START = 7 * 60;
const DAY_END = 22 * 60;

/** Free windows in a day once shifts, sleep after nights and buffers are taken out. */
export function freeWindows(info: DayInfo): [number, number][] {
  const blocked: [number, number][] = info.busy.map(([s, e]) => [s - 60, e + 90]);
  if (info.afterNight) blocked.push([0, 14 * 60]); // sleep after the night
  if (info.nightTonight && info.shift?.start) {
    const s = hm(info.shift.start.slice(11));
    blocked.push([s - 180, 24 * 60]); // nap and get ready before a night
  }
  blocked.sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  let cur = DAY_START;
  for (const [s, e] of blocked) {
    if (e <= cur) continue;
    if (s > cur) out.push([cur, Math.min(s, DAY_END)]);
    cur = Math.max(cur, e);
    if (cur >= DAY_END) break;
  }
  if (cur < DAY_END) out.push([cur, DAY_END]);
  return out.filter(([s, e]) => e - s >= 20);
}

function fitTime(windows: [number, number][], need: number, prefer: number, avoid: [number, number][] = []): number | null {
  const cands: number[] = [];
  for (const [s, e] of windows) {
    for (let t = Math.ceil(s / 15) * 15; t + need <= e; t += 15) {
      if (avoid.some(([a, b]) => t < b && t + need > a)) continue;
      cands.push(t);
    }
  }
  if (!cands.length) return null;
  cands.sort((a, b) => Math.abs(a - prefer) - Math.abs(b - prefer));
  return cands[0];
}

const ROTATION: Record<number, Goal[]> = {
  1: ['strength'],
  2: ['strength', 'circuit'],
  3: ['strength', 'circuit', 'strength'],
  4: ['strength', 'circuit', 'strength', 'intervals'],
  5: ['strength', 'circuit', 'strength', 'intervals', 'mobility'],
  6: ['strength', 'circuit', 'mobility', 'strength', 'intervals', 'mobility'],
  7: ['strength', 'circuit', 'mobility', 'strength', 'intervals', 'mobility', 'circuit'],
};

export function planWeek(o: WeekOpts): PlanDraft[] {
  const days = Array.from({ length: 7 }, (_, i) => addDays(o.weekStart, i)).filter((d) => !o.today || d >= o.today);
  const infos = days.map((d) => dayInfo(o.roster, d));
  const out: PlanDraft[] = [];
  const goals = o.goals?.length ? o.goals : ROTATION[Math.max(1, Math.min(7, o.sessions))];
  const prefS = hm(o.sessionTime);
  const prefW = hm(o.walkTime);

  // --- sessions: best days, spread out
  const scored = infos.map((info, i) => {
    const g = group(info.shift);
    let s = g === 'O' ? 3 : g === 'D' ? 1.5 : 0.5;
    if (info.afterNight) s -= 2.5;
    if (info.switchOver) s -= 1;
    const room = Math.max(0, ...freeWindows(info).map(([a, b]) => b - a));
    if (room < o.sessionMinutes + 15) s -= 10;
    return { i, info, s };
  });
  const chosen: number[] = [];
  const want = Math.min(o.sessions, days.length);
  while (chosen.length < want) {
    let best: { i: number; s: number } | null = null;
    for (const c of scored) {
      if (chosen.includes(c.i)) continue;
      const adj = chosen.some((k) => Math.abs(k - c.i) === 1) ? 1.4 : 0;
      const v = c.s - adj;
      if (!best || v > best.s) best = { i: c.i, s: v };
    }
    if (!best || best.s < -5) break;
    chosen.push(best.i);
  }
  chosen.sort((a, b) => a - b);
  chosen.forEach((idx, k) => {
    const info = infos[idx];
    let goal = goals[k % goals.length];
    const adv = shiftAdvice(info, { goal, minutes: o.sessionMinutes, energy: 'normal' });
    goal = adv.goal;
    const t = fitTime(freeWindows(info), adv.minutes, prefS);
    if (t == null) return;
    out.push({ date: info.date, time: hmStr(t), what: 'session', goal, minutes: adv.minutes, energy: adv.energy, note: [info.label, ...adv.notes].filter(Boolean).join(' · ') });
  });

  // --- walks: days without a session first, longest windows
  const walkOrder = infos
    .map((info, i) => ({ info, i, room: Math.max(0, ...freeWindows(info).map(([a, b]) => b - a)), hasSession: out.some((p) => p.date === info.date) }))
    .sort((a, b) => Number(a.hasSession) - Number(b.hasSession) || b.room - a.room);
  let walks = 0;
  for (const w of walkOrder) {
    if (walks >= o.walks) break;
    const g = group(w.info.shift);
    const len = g === 'O' && !w.info.afterNight ? o.walkMinutes[1] : o.walkMinutes[0];
    const sessions = out.filter((p) => p.date === w.info.date && p.what === 'session').map((p) => [hm(p.time) - 60, hm(p.time) + p.minutes + 60] as [number, number]);
    let t = fitTime(freeWindows(w.info), len, prefW, sessions);
    let minutes = len;
    if (t == null && len > o.walkMinutes[0]) {
      t = fitTime(freeWindows(w.info), o.walkMinutes[0], prefW, sessions);
      minutes = o.walkMinutes[0];
    }
    if (t == null) continue;
    out.push({ date: w.info.date, time: hmStr(t), what: 'walk', minutes, note: w.info.label });
    walks++;
  }
  return out.sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1));
}

export function todayKey(): string {
  return dayKey(new Date());
}
