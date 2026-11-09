import { fail, fmt, hms, num, pad, safe, sel, type Tool, type Out } from './util';

const G = 'Time and dates';

function parseDT(s: string): Date {
  const t = s.trim();
  if (!t) return fail('Enter a date and time.');
  if (/^-?\d{9,}(\.\d+)?$/.test(t)) {
    const n = Number(t);
    return new Date(Math.abs(n) >= 1e11 ? n : n * 1000);
  }
  const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(t) ? t : t.replace(' ', 'T') + 'Z');
  if (isNaN(d.getTime())) return fail('Could not read that date. Use 2026-11-09 14:30 or an epoch number.');
  return d;
}
const iso = (d: Date) => d.toISOString().replace('.000Z', 'Z');

export const jdOf = (d: Date) => d.getTime() / 86400000 + 2440587.5;
export const dateOfJD = (jd: number) => new Date((jd - 2440587.5) * 86400000);

export function isoWeek(d: Date): { year: number; week: number; dow: number } {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dow = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dow);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return { year: t.getUTCFullYear(), week: Math.ceil(((t.getTime() - y0.getTime()) / 86400000 + 1) / 7), dow };
}
export const dayOfYear = (d: Date) => Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / 86400000);

export function zones(): string[] {
  try {
    const f = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf;
    if (f) return f('timeZone');
  } catch { /* fall through */ }
  return ['UTC', 'Europe/Lisbon', 'Europe/London', 'Europe/Paris', 'Europe/Bucharest', 'America/New_York', 'America/Sao_Paulo', 'America/Los_Angeles', 'Asia/Tokyo', 'Asia/Kolkata', 'Asia/Shanghai', 'Australia/Sydney'];
}

function inZone(d: Date, tz: string): { text: string; offset: string } {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZoneName: 'longOffset' }).formatToParts(d);
    const g = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
    const off = g('timeZoneName').replace('GMT', 'UTC') || 'UTC';
    return { text: `${g('year')}-${g('month')}-${g('day')} ${g('hour')}:${g('minute')}:${g('second')}`, offset: off === 'UTC' ? 'UTC+00:00' : off };
  } catch { return fail(`Unknown time zone "${tz}".`); }
}
/** Interpret a wall-clock string in a zone → real instant. */
function wallToInstant(wall: string, tz: string): Date {
  const guess = parseDT(wall);
  let t = guess.getTime();
  for (let i = 0; i < 3; i++) {
    const z = inZone(new Date(t), tz).text;
    const back = new Date(z.replace(' ', 'T') + 'Z').getTime();
    t += guess.getTime() - back;
  }
  return new Date(t);
}

const now = () => new Date().toISOString().slice(0, 16).replace('T', ' ');

function calendarOut(d: Date, cal: string, label: string, locale: string): Out {
  try {
    const s = new Intl.DateTimeFormat(locale, { calendar: cal, dateStyle: 'full', timeZone: 'UTC' }).format(d);
    return { label, value: s };
  } catch { return { label, value: 'not supported on this device' }; }
}

export const timeTools: Tool[] = [
  {
    id: 'epoch', name: 'Unix time and ISO', group: G, blurb: 'Epoch seconds or milliseconds ↔ readable dates. Understands what you type.',
    fields: [{ id: 'text', label: 'Epoch or date (UTC)', kind: 'text', default: '1767225600', hint: 'e.g. 1767225600, 1767225600000, 2026-01-01 00:00' }],
    run: safe((v) => {
      const d = parseDT(v.text);
      const s = Math.floor(d.getTime() / 1000);
      return [
        { label: 'ISO 8601 (UTC)', value: iso(d) }, { label: 'Epoch seconds', value: String(s) }, { label: 'Epoch milliseconds', value: String(d.getTime()) },
        { label: 'Julian date', value: jdOf(d).toFixed(6) }, { label: 'Modified Julian date', value: (jdOf(d) - 2400000.5).toFixed(6) },
        { label: 'Excel serial (1900 system)', value: (jdOf(d) - 2415018.5).toFixed(6) }, { label: 'RFC 2822', value: d.toUTCString() },
        { label: 'Week and day', value: (() => { const w = isoWeek(d); return `${w.year}-W${pad(w.week)}-${w.dow}, day ${dayOfYear(d)} of the year`; })() },
      ];
    }),
  },
  {
    id: 'tz', name: 'Time zones', group: G, blurb: 'A moment in one zone, shown in several. Daylight saving is handled by your device.',
    fields: [
      { id: 'when', label: 'Date and time', kind: 'text', default: now(), hint: 'Wall-clock time in the zone below' },
      { id: 'from', label: 'In zone', kind: 'select', default: 'Europe/Lisbon', options: () => zones().map((z) => ({ value: z, label: z })) },
      { id: 'to', label: 'Also show', kind: 'select', default: 'America/New_York', options: () => zones().map((z) => ({ value: z, label: z })) },
    ],
    run: safe((v) => {
      const inst = wallToInstant(v.when, v.from);
      const list = [v.from, v.to, 'UTC', 'Europe/Lisbon', 'Europe/Bucharest', 'America/Sao_Paulo', 'Asia/Kolkata', 'Asia/Tokyo', 'Australia/Sydney'].filter((z, i, a) => a.indexOf(z) === i);
      return list.map((z) => { const r = inZone(inst, z); return { label: z, value: r.text, note: r.offset }; });
    }),
  },
  {
    id: 'julian', name: 'Julian date', group: G, blurb: 'Calendar date ↔ JD and MJD, for astronomy and logs.',
    fields: [
      { id: 'mode', label: 'Input is', kind: 'select', default: 'date', options: sel(['date', 'Calendar date (UTC)'], ['jd', 'Julian date'], ['mjd', 'Modified Julian date']) },
      { id: 'text', label: 'Value', kind: 'text', default: now() },
    ],
    run: safe((v, ctx) => {
      let d: Date;
      if (v.mode === 'date') d = parseDT(v.text);
      else { const x = Number(v.text.replace(',', '.')); if (!isFinite(x)) fail('Enter a number.'); d = dateOfJD(v.mode === 'jd' ? x : x + 2400000.5); }
      return [{ label: 'Calendar (UTC)', value: iso(d) }, { label: 'Julian date', value: jdOf(d).toFixed(6) }, { label: 'Modified JD', value: (jdOf(d) - 2400000.5).toFixed(6) }, { label: 'Day of year', value: String(dayOfYear(d)) }, { label: 'J2000 days', value: fmt(jdOf(d) - 2451545, ctx, 10) }];
    }),
  },
  {
    id: 'calendars', name: 'World calendars', group: G, blurb: 'Gregorian date in Hebrew, Islamic, Persian, Buddhist, Japanese, Chinese, Indian, Coptic and more.',
    fields: [{ id: 'text', label: 'Gregorian date', kind: 'text', default: now().slice(0, 10) }],
    run: safe((v) => {
      const d = parseDT(v.text);
      const cals: [string, string][] = [['gregory', 'Gregorian'], ['iso8601', 'ISO 8601'], ['hebrew', 'Hebrew'], ['islamic-umalqura', 'Islamic (Umm al-Qura)'], ['islamic-civil', 'Islamic (civil)'], ['persian', 'Persian (Solar Hijri)'], ['buddhist', 'Buddhist'], ['japanese', 'Japanese era'], ['roc', 'Minguo (Republic of China)'], ['chinese', 'Chinese'], ['indian', 'Indian national'], ['coptic', 'Coptic'], ['ethiopic', 'Ethiopian'], ['dangi', 'Korean (Dangi)']];
      return cals.map(([c, l]) => calendarOut(d, c, l, 'en'));
    }),
  },
  {
    id: 'datediff', name: 'Date difference and add', group: G, blurb: 'Days between two dates, or a date plus a span.',
    fields: [
      { id: 'a', label: 'Start date', kind: 'text', default: now().slice(0, 10) },
      { id: 'mode', label: 'Operation', kind: 'select', default: 'diff', options: sel(['diff', 'Difference to end date'], ['add', 'Add days, months, years']) },
      { id: 'b', label: 'End date', kind: 'text', default: '2026-12-25', when: { field: 'mode', in: ['diff'] } },
      { id: 'y', label: 'Years', kind: 'number', default: '0', when: { field: 'mode', in: ['add'] } },
      { id: 'm', label: 'Months', kind: 'number', default: '0', when: { field: 'mode', in: ['add'] } },
      { id: 'd', label: 'Days', kind: 'number', default: '30', when: { field: 'mode', in: ['add'] } },
    ],
    run: safe((v, ctx) => {
      const a = parseDT(v.a);
      if (v.mode === 'add') {
        const r = new Date(a);
        r.setUTCFullYear(r.getUTCFullYear() + num(v, 'y', 'years', ctx), r.getUTCMonth() + num(v, 'm', 'months', ctx), r.getUTCDate() + num(v, 'd', 'days', ctx));
        const w = isoWeek(r);
        return [{ label: 'Result', value: iso(r).slice(0, 10) }, { label: 'Weekday', value: new Intl.DateTimeFormat('en', { weekday: 'long', timeZone: 'UTC' }).format(r) }, { label: 'ISO week', value: `${w.year}-W${pad(w.week)}` }];
      }
      const b = parseDT(v.b);
      const ms = b.getTime() - a.getTime();
      const days = ms / 86400000;
      const [lo, hi] = ms < 0 ? [b, a] : [a, b];
      let y = hi.getUTCFullYear() - lo.getUTCFullYear(), m = hi.getUTCMonth() - lo.getUTCMonth(), dd = hi.getUTCDate() - lo.getUTCDate();
      if (dd < 0) { m--; dd += new Date(Date.UTC(hi.getUTCFullYear(), hi.getUTCMonth(), 0)).getUTCDate(); }
      if (m < 0) { y--; m += 12; }
      let bd = 0; const c = new Date(lo);
      while (c < hi && bd < 400000) { const w = c.getUTCDay(); if (w !== 0 && w !== 6) bd++; c.setUTCDate(c.getUTCDate() + 1); }
      return [
        { label: 'Days', value: fmt(days, ctx, 12) }, { label: 'Years, months, days', value: `${ms < 0 ? '−' : ''}${y} y ${m} m ${dd} d` },
        { label: 'Weeks', value: fmt(days / 7, ctx, 8) }, { label: 'Hours', value: fmt(days * 24, ctx, 12) }, { label: 'Working days (Mon–Fri)', value: String(bd), note: 'no public holidays' },
      ];
    }),
  },
  {
    id: 'clock', name: 'Clock time and decimal', group: G, blurb: 'h:mm:ss ↔ decimal hours, minutes and seconds. Also sexagesimal angles.',
    fields: [{ id: 'text', label: 'Time or number', kind: 'text', default: '3:20:15', hint: '3:20:15 · 3h 20m 15s · 3,3375 h' }],
    run: safe((v, ctx) => {
      const t = v.text.trim().toLowerCase().replace(',', '.');
      let secs: number;
      const colon = /^(-?)(\d+):(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/.exec(t);
      const units = /^(?:(\d+(?:\.\d+)?)\s*h)?\s*(?:(\d+(?:\.\d+)?)\s*m(?:in)?)?\s*(?:(\d+(?:\.\d+)?)\s*s(?:ec)?)?$/.exec(t);
      if (colon) secs = (colon[1] ? -1 : 1) * (Number(colon[2]) * 3600 + Number(colon[3]) * 60 + Number(colon[4] ?? 0));
      else if (units && t && /[hms]/.test(t)) secs = Number(units[1] ?? 0) * 3600 + Number(units[2] ?? 0) * 60 + Number(units[3] ?? 0);
      else if (/^-?\d+(\.\d+)?$/.test(t)) secs = Number(t) * 3600;
      else return fail('Use 3:20:15, 3h 20m 15s, or decimal hours like 3.3375.');
      return [{ label: 'h:mm:ss', value: hms(secs, 2) }, { label: 'Decimal hours', value: fmt(secs / 3600, ctx, 10) }, { label: 'Minutes', value: fmt(secs / 60, ctx, 10) }, { label: 'Seconds', value: fmt(secs, ctx, 10) }, { label: 'Days', value: fmt(secs / 86400, ctx, 10) }];
    }),
  },
];
