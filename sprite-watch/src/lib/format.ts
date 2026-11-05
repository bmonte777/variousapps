import { compassName } from './geo.ts';

const KM_PER_MI = 1.609344;

export function fmtDist(km: number, units: 'km' | 'mi'): string {
  return units === 'mi' ? `${Math.round(km / KM_PER_MI)} mi` : `${Math.round(km)} km`;
}

const hourFmt = new Intl.DateTimeFormat([], { hour: '2-digit', minute: '2-digit', hour12: false });
const dayFmt = new Intl.DateTimeFormat([], { weekday: 'short', day: 'numeric', month: 'short' });
const weekdayFmt = new Intl.DateTimeFormat([], { weekday: 'short' });

export const fmtHour = (t: number) => hourFmt.format(new Date(t * 1000));
export const fmtDay = (t: number) => dayFmt.format(new Date(t * 1000));
export const fmtWeekday = (t: number) => weekdayFmt.format(new Date(t * 1000));

export function fmtRange(start: number, end: number): string {
  const a = new Date(start * 1000);
  const b = new Date(end * 1000);
  const sameDay = a.toDateString() === b.toDateString();
  return sameDay
    ? `${fmtWeekday(start)} ${fmtHour(start)} – ${fmtHour(end)}`
    : `${fmtWeekday(start)} ${fmtHour(start)} – ${fmtWeekday(end)} ${fmtHour(end)}`;
}

export function fmtAgo(ms: number): string {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
}

export const fmtBearing = (deg: number) => `${compassName(deg)} · ${Math.round(deg)}°`;

export function skyLabel(sunAltDeg: number): string {
  if (sunAltDeg > 0) return 'Daylight';
  if (sunAltDeg > -6) return 'Civil twilight';
  if (sunAltDeg > -12) return 'Nautical twilight';
  if (sunAltDeg > -18) return 'Astronomical twilight';
  return 'Full dark';
}
