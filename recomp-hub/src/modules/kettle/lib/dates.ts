// Dates: dd/mm/yyyy and 24-hour time everywhere. Day keys are local yyyy-mm-dd strings.

const pad = (n: number) => String(n).padStart(2, '0');

export function dayKey(d: Date | number = new Date()): string {
  const x = typeof d === 'number' ? new Date(d) : d;
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
}

export function parseDay(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(key: string, n: number): string {
  const d = parseDay(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86400000);
}

/** Monday of the week containing the day. */
export function weekStart(key: string): string {
  const d = parseDay(key);
  const dow = (d.getDay() + 6) % 7; // Monday = 0
  return addDays(key, -dow);
}

export const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function dow(key: string): string {
  return DOW[(parseDay(key).getDay() + 6) % 7];
}

export function fmtDate(key: string | number | Date): string {
  const d = typeof key === 'string' ? parseDay(key) : new Date(key);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function fmtShort(key: string): string {
  const d = parseDay(key);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
}

export function fmtTime(t: number | Date): string {
  const d = new Date(t);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fmtDateTime(t: number): string {
  return `${fmtDate(t)} ${fmtTime(t)}`;
}

/** 95 → "1:35", 3725 → "1:02:05" */
export function fmtClock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h ? `${h}:${pad(m)}:${pad(r)}` : `${m}:${pad(r)}`;
}

export function fmtMinutes(min: number): string {
  if (min < 60) return `${Math.round(min)} min`;
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** "HH:MM" → minutes after midnight */
export function hm(s: string): number {
  const [h, m] = s.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function hmStr(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

/** Local "YYYY-MM-DDTHH:MM" → epoch ms */
export function localIsoToMs(s: string): number {
  const [d, t] = s.split('T');
  const day = parseDay(d);
  const [h, m] = (t || '00:00').split(':').map(Number);
  day.setHours(h || 0, m || 0, 0, 0);
  return day.getTime();
}

export function at(key: string, time: string): number {
  return localIsoToMs(`${key}T${time}`);
}
