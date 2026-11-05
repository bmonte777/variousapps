// Bruno's conventions: dd/mm/yyyy dates and 24-hour time, shown in local time.

const pad = (n: number) => String(n).padStart(2, '0');

export function toDate(v: string | number | Date | null | undefined): Date | null {
  if (v == null || v === '') return null;
  const d = v instanceof Date ? v : new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

/** 05/11/2026 */
export function fmtDate(v: string | number | Date | null | undefined): string {
  const d = toDate(v);
  return d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` : '—';
}

/** 21:47 */
export function fmtTime(v: string | number | Date | null | undefined): string {
  const d = toDate(v);
  return d ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : '—';
}

/** 05/11/2026 21:47 */
export function fmtDateTime(v: string | number | Date | null | undefined): string {
  const d = toDate(v);
  return d ? `${fmtDate(d)} ${fmtTime(d)}` : '—';
}

/** "3 h ago", "2 d ago", "just now" */
export function ago(v: string | number | Date | null | undefined, now = Date.now()): string {
  const d = toDate(v);
  if (!d) return '—';
  const s = Math.round((now - d.getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 45) return `${Math.floor(s / 86400)} d ago`;
  return fmtDate(d);
}

/** A plain calendar day "2026-12-31" (as stored) → Date at local midnight. */
export function dayToDate(day: string | null | undefined): Date | null {
  if (!day) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function dateToDay(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "31/12/2026" typed by the user → "2026-12-31"; also accepts 2026-12-31. */
export function parseDayInput(s: string): string | null {
  const t = s.trim();
  let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t);
  if (m) {
    const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    if (d.getDate() !== Number(m[1]) || d.getMonth() !== Number(m[2]) - 1) return null;
    return dateToDay(d);
  }
  m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (m) return t;
  return null;
}

/** Whole days from today (local) to that day; negative when past. */
export function daysUntil(day: string | null | undefined, now = new Date()): number | null {
  const d = dayToDate(day);
  if (!d) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((d.getTime() - today.getTime()) / 86400000);
}

export function daysWord(n: number | null): string {
  if (n == null) return '';
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  return n > 0 ? `in ${n} d` : `${-n} d ago`;
}

export function fmtBytes(n: number): string {
  if (!n) return '0 B';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function fmtMinutes(n: number): string {
  return `${Math.round(n).toLocaleString('en-GB')} min`;
}
