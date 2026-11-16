// shiftclock-roster.json — the roster in a simple, documented shape other apps (Kettle) can read.
// See README.md › "shiftclock-roster.json" for the format.

import { buildPlan, classify, shiftsOn, type EngineInput } from './engine.ts';
import type { RosterDay, ShiftType } from './models.ts';
import { addDays } from './time.ts';

const pad = (n: number) => String(n).padStart(2, '0');
function localIso(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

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
  flag: 'swap' | 'overtime' | 'holiday' | null;
  note: string;
}

export interface RosterFile {
  format: 'shiftclock-roster';
  version: 1;
  updated: string;
  timezone: string;
  types: { code: string; name: string; kind: string; start: string; end: string; color: string }[];
  days: RosterFileDay[];
}

export function buildRosterFile(input: EngineInput, types: ShiftType[]): RosterFile {
  const live = Object.values(input.days).filter((d): d is RosterDay => !!d && !d.deleted).sort((a, b) => (a.date < b.date ? -1 : 1));
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Lisbon';
  const out: RosterFile = {
    format: 'shiftclock-roster',
    version: 1,
    updated: new Date().toISOString(),
    timezone: tz,
    types: types.filter((t) => !t.deleted).map((t) => ({ code: t.code, name: t.name, kind: t.kind, start: t.start, end: t.end, color: t.color })),
    days: [],
  };
  if (!live.length) return out;
  const plans = new Map(buildPlan(input, live[0].date, addDays(live[live.length - 1].date, 1)).map((p) => [p.date, p]));
  for (const d of live) {
    const t = input.types[d.typeId];
    if (!t) continue;
    const sh = shiftsOn(input, d.date);
    const main = sh.find((s) => !s.extra);
    const extra = sh.find((s) => s.extra);
    const p = plans.get(d.date);
    out.days.push({
      date: d.date,
      code: t.code,
      name: t.name,
      kind: t.kind,
      category: t.kind === 'off' ? 'off' : t.kind === 'standby' ? 'standby' : main ? classify(main.s, main.e) : 'day',
      start: main ? localIso(main.s) : null,
      end: main ? localIso(main.e) : null,
      extra: extra ? { start: localIso(extra.s), end: localIso(extra.e) } : null,
      afterNight: !!p?.afterNight,
      recovery: !!p?.recovery,
      flag: d.flag ?? null,
      note: d.note || '',
    });
  }
  return out;
}
