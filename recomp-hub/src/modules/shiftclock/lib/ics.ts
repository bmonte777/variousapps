// Calendar files (.ics): export the roster, import shifts from another calendar.

import type { RosterDay, ShiftType } from './models.ts';
import { typeForTimes } from './importer.ts';
import { typeForWord } from './pattern.ts';
import { addDays, at, hm, toHm, ymd } from './time.ts';

const pad = (n: number) => String(n).padStart(2, '0');
const stamp = (t: number) => {
  const d = new Date(t);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
};
const localStamp = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
};
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

function fold(line: string): string {
  if (line.length <= 74) return line;
  const parts: string[] = [];
  let s = line;
  parts.push(s.slice(0, 74));
  s = s.slice(74);
  while (s.length) {
    parts.push(' ' + s.slice(0, 73));
    s = s.slice(73);
  }
  return parts.join('\r\n');
}

export function exportIcs(days: RosterDay[], types: ShiftType[], tz = 'Europe/Lisbon'): string {
  const byId = new Map(types.map((t) => [t.id, t]));
  const now = stamp(Date.now());
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bruno Monte//ShiftClock//EN', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:ShiftClock roster`, `X-WR-TIMEZONE:${tz}`];
  for (const d of [...days].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    if (d.deleted) continue;
    const t = byId.get(d.typeId);
    if (!t) continue;
    const uid = `${d.date}-${t.code}@shiftclock`;
    const summary = `${t.code} · ${t.name}${d.flag ? ` (${d.flag})` : ''}`;
    lines.push('BEGIN:VEVENT', `UID:${uid}`, `DTSTAMP:${now}`, `SUMMARY:${esc(summary)}`);
    if (t.kind === 'off') {
      lines.push(`DTSTART;VALUE=DATE:${d.date.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${addDays(d.date, 1).replace(/-/g, '')}`, 'TRANSP:TRANSPARENT');
    } else {
      const sm = hm(d.start ?? t.start);
      let em = hm(d.end ?? t.end);
      if (em <= sm) em += 1440;
      lines.push(`DTSTART;TZID=${tz}:${localStamp(at(d.date, sm))}`, `DTEND;TZID=${tz}:${localStamp(at(d.date, em))}`);
    }
    if (d.note) lines.push(`DESCRIPTION:${esc(d.note)}`);
    lines.push(`CATEGORIES:${esc(t.name)}`, 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

interface RawEvent {
  summary: string;
  start: { date: string; min: number | null } | null;
  end: { date: string; min: number | null } | null;
  description: string;
}

function parseDt(prop: string, value: string): { date: string; min: number | null } | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  if (!m[4]) return { date: `${m[1]}-${m[2]}-${m[3]}`, min: null };
  if (m[7]) {
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    const d = new Date(t);
    return { date: ymd(d), min: d.getHours() * 60 + d.getMinutes() };
  }
  void prop; // TZID times are taken as local (the roster's own time zone)
  return { date: `${m[1]}-${m[2]}-${m[3]}`, min: +m[4] * 60 + +m[5] };
}

function unescape(s: string) {
  return s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
}

export function parseIcs(text: string): RawEvent[] {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const out: RawEvent[] = [];
  let cur: RawEvent | null = null;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') cur = { summary: '', start: null, end: null, description: '' };
    else if (line === 'END:VEVENT') {
      if (cur && cur.start) out.push(cur);
      cur = null;
    } else if (cur) {
      const i = line.indexOf(':');
      if (i < 0) continue;
      const prop = line.slice(0, i);
      const val = line.slice(i + 1);
      const name = prop.split(';')[0].toUpperCase();
      if (name === 'SUMMARY') cur.summary = unescape(val);
      else if (name === 'DESCRIPTION') cur.description = unescape(val);
      else if (name === 'DTSTART') cur.start = parseDt(prop, val);
      else if (name === 'DTEND') cur.end = parseDt(prop, val);
    }
  }
  return out;
}

/** Turn calendar events into roster days. Summary's first word is matched to a shift code or name; otherwise times decide. */
export function icsToRoster(text: string, types: ShiftType[], now = Date.now()): { days: RosterDay[]; skipped: number } {
  const days = new Map<string, RosterDay>();
  let skipped = 0;
  for (const ev of parseIcs(text)) {
    const s = ev.start!;
    const first = ev.summary.split(/[\s·:,-]+/).filter(Boolean)[0] || '';
    let t = first ? typeForWord(first, types) : null;
    if (!t) t = types.find((x) => !x.deleted && ev.summary.toLowerCase().includes(x.name.toLowerCase())) || null;
    if (s.min == null) {
      // all-day event: only meaningful if it names an off / holiday type
      if (t && t.kind === 'off') days.set(s.date, { date: s.date, typeId: t.id, src: 'ics', updatedAt: now, note: ev.summary });
      else skipped++;
      continue;
    }
    const endMin = ev.end && ev.end.min != null ? (ev.end.date > s.date ? ev.end.min + 1440 : ev.end.min) : null;
    if (!t || t.kind === 'off') t = typeForTimes(s.min, endMin == null ? null : endMin % 1440, types);
    if (!t) {
      skipped++;
      continue;
    }
    const day: RosterDay = { date: s.date, typeId: t.id, src: 'ics', updatedAt: now };
    const st = toHm(s.min);
    const en = endMin == null ? null : endMin % 1440 === 0 && endMin > 0 ? '24:00' : toHm(endMin);
    if (st !== t.start || (en && en !== t.end)) {
      day.start = st;
      day.end = en || t.end;
    }
    days.set(s.date, day);
  }
  return { days: [...days.values()], skipped };
}
