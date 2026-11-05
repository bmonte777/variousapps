// Local-time helpers. Conventions: 24-hour clock, dd/mm/yyyy, weeks start on Monday.

export const MIN = 60_000;
export const HOUR = 3_600_000;
export const DAY_MS = 86_400_000;

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const WEEKDAYS_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const pad = (n: number) => String(n).padStart(2, '0');

export function ymd(d: Date | number): string {
  const x = typeof d === 'number' ? new Date(d) : d;
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
}

export function parseYmd(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

let fixedNow: number | null = null;
/** Demo / screenshots only: pretend it's this moment. */
export function setFixedNow(t: number | null) {
  fixedNow = t;
}
export function nowMs(): number {
  return fixedNow ?? Date.now();
}

export function today(): string {
  return ymd(new Date(nowMs()));
}

export function addDays(s: string, n: number): string {
  const [y, m, d] = s.split('-').map(Number);
  return ymd(new Date(y, m - 1, d + n, 12));
}

export function diffDays(a: string, b: string): number {
  return Math.round((at(b, 720) - at(a, 720)) / DAY_MS);
}

/** 'HH:MM' → minutes after midnight ('24:00' → 1440). */
export function hm(s: string | undefined | null): number {
  if (!s) return 0;
  const m = /^(\d{1,2})(?::|h|\.)?(\d{2})?$/.exec(s.trim());
  if (!m) return 0;
  return Math.min(1440, Number(m[1]) * 60 + Number(m[2] || 0));
}

export function toHm(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

/** Epoch ms for local date + minutes (minutes may exceed 1440 or be negative). */
export function at(date: string, minutes: number): number {
  const [y, m, d] = date.split('-').map(Number);
  const h = Math.floor(minutes / 60);
  return new Date(y, m - 1, d, h, minutes - h * 60).getTime();
}

/** Minutes after local midnight of a timestamp. */
export function tod(t: number): number {
  const d = new Date(t);
  return d.getHours() * 60 + d.getMinutes();
}

export function fmtTime(t: number): string {
  const d = new Date(t);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fmtDate(s: string | number): string {
  const d = typeof s === 'number' ? new Date(s) : parseYmd(s);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function fmtShortDate(s: string): string {
  const d = parseYmd(s);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
}

/** 0 = Monday … 6 = Sunday */
export function weekday(s: string): number {
  return (parseYmd(s).getDay() + 6) % 7;
}

export function weekStart(s: string): string {
  return addDays(s, -weekday(s));
}

export function daysInMonth(year: number, month1: number): number {
  return new Date(year, month1, 0).getDate();
}

export function monthDays(year: number, month1: number): string[] {
  const n = daysInMonth(year, month1);
  return Array.from({ length: n }, (_, i) => `${year}-${pad(month1)}-${pad(i + 1)}`);
}

export function fmtDuration(ms: number): string {
  const m = Math.round(Math.abs(ms) / MIN);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r}` : `${h} h`;
}

export function rangeLabel(a: number, b?: number): string {
  return b != null && b !== a ? `${fmtTime(a)}–${fmtTime(b)}` : fmtTime(a);
}

/** Parse dd/mm/yyyy, d-m-yy, yyyy-mm-dd, and similar. Returns 'YYYY-MM-DD' or null. */
export function parseDateText(s: string, order: 'dmy' | 'mdy' = 'dmy'): string | null {
  const t = s.trim();
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(t);
  if (m) return valid(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(t);
  if (m) {
    let y = +m[3];
    if (y < 100) y += 2000;
    return order === 'mdy' ? valid(y, +m[1], +m[2]) : valid(y, +m[2], +m[1]);
  }
  return null;
}

function valid(y: number, mo: number, d: number): string | null {
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
  const x = new Date(y, mo - 1, d);
  if (x.getMonth() !== mo - 1) return null;
  return ymd(x);
}
