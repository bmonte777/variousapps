import { data } from './data.svelte';
import type { Aircraft, Battery, Flight, Reminder } from './models';

export type Health = 'healthy' | 'watch' | 'retire' | 'new';

export interface BatteryPoint {
  t: number;
  flightId: string;
  dev: number;
  sag: number;
  ir: number;
  minCell: number;
  tempMin: number;
  startPct: number;
  endPct: number;
  durationS: number;
}

export interface BatteryReport {
  battery: Battery;
  flights: Flight[];
  cycles: number;
  cyclesSource: 'pack' | 'count';
  seconds: number;
  points: BatteryPoint[];
  status: Health;
  reasons: string[];
  lastUsed: number;
  recentDev: number;
  recentIr: number;
  baseIr: number;
}

export const LIMITS = {
  devWatch: 0.08,
  devRetire: 0.15,
  irWatch: 1.35,
  irRetire: 2.0,
  cyclesWatch: 250,
  cyclesRetire: 400,
  minCellWatch: 3.3,
  minCellRetire: 3.0,
};

const med = (a: number[]) => {
  const s = a.filter((v) => v > 0).sort((x, y) => x - y);
  if (!s.length) return 0;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function batteryReport(b: Battery): BatteryReport {
  const flights = data.flights.filter((f) => f.battery?.sn === b.sn).sort((a, c) => a.startTime - c.startTime);
  const points: BatteryPoint[] = flights.map((f) => ({
    t: f.startTime,
    flightId: f.id,
    dev: f.battery.maxCellDev || 0,
    sag: f.battery.sagV || 0,
    ir: f.battery.irMilliOhm || 0,
    minCell: f.battery.minCellV || 0,
    tempMin: f.battery.tempMin || 0,
    startPct: f.battery.startPct,
    endPct: f.battery.endPct,
    durationS: f.durationS,
  }));
  const reported = Math.max(0, ...flights.map((f) => f.battery.cycles || 0));
  const cycles = reported || flights.length;
  const seconds = flights.reduce((s, f) => s + f.durationS, 0);
  const recent = points.slice(-3);
  const first = points.slice(0, 3);
  const recentDev = med(recent.map((p) => p.dev));
  const recentIr = med(recent.map((p) => p.ir));
  const baseIr = med(first.map((p) => p.ir));
  const recentMinCell = Math.min(...recent.map((p) => p.minCell || 9));
  const reasons: string[] = [];
  let status: Health = flights.length ? 'healthy' : 'new';
  const bump = (s: Health) => {
    const order: Health[] = ['new', 'healthy', 'watch', 'retire'];
    if (order.indexOf(s) > order.indexOf(status)) status = s;
  };
  if (b.retired) {
    bump('retire');
    reasons.push('Marked as retired.');
  }
  if (recentDev >= LIMITS.devRetire) {
    bump('retire');
    reasons.push(`Cells drift ${(recentDev * 1000).toFixed(0)} mV apart under load (retire at ${LIMITS.devRetire * 1000} mV).`);
  } else if (recentDev >= LIMITS.devWatch) {
    bump('watch');
    reasons.push(`Cell gap ${(recentDev * 1000).toFixed(0)} mV under load (watch from ${LIMITS.devWatch * 1000} mV).`);
  }
  if (baseIr > 0 && recentIr > 0 && points.length >= 5) {
    const ratio = recentIr / baseIr;
    if (ratio >= LIMITS.irRetire) {
      bump('retire');
      reasons.push(`Voltage sag doubled since the first flights (×${ratio.toFixed(1)}).`);
    } else if (ratio >= LIMITS.irWatch) {
      bump('watch');
      reasons.push(`Voltage sag up ×${ratio.toFixed(2)} since the first flights — weaker in the cold.`);
    }
  }
  if (cycles >= LIMITS.cyclesRetire) {
    bump('retire');
    reasons.push(`${cycles} cycles.`);
  } else if (cycles >= LIMITS.cyclesWatch) {
    bump('watch');
    reasons.push(`${cycles} cycles.`);
  }
  if (recentMinCell < 9) {
    if (recentMinCell < LIMITS.minCellRetire) {
      bump('retire');
      reasons.push(`A cell fell to ${recentMinCell.toFixed(2)} V in flight.`);
    } else if (recentMinCell < LIMITS.minCellWatch) {
      bump('watch');
      reasons.push(`A cell dipped to ${recentMinCell.toFixed(2)} V in flight.`);
    }
  }
  if (status === 'healthy') reasons.push('Cells balanced and sag steady.');
  if (status === 'new') reasons.push('No flights logged with this pack yet.');
  return {
    battery: b,
    flights,
    cycles,
    cyclesSource: reported ? 'pack' : 'count',
    seconds,
    points,
    status,
    reasons,
    lastUsed: flights.length ? flights[flights.length - 1].startTime : 0,
    recentDev,
    recentIr,
    baseIr,
  };
}

export interface AircraftReport {
  aircraft: Aircraft;
  flights: number;
  seconds: number;
  propSeconds: number;
  motorSeconds: number;
  motorSecondsAll: number;
}

export function aircraftReport(a: Aircraft): AircraftReport {
  const fl = data.flights.filter((f) => f.aircraftSn === a.sn);
  const seconds = fl.reduce((s, f) => s + f.durationS, 0) + (a.baseHours || 0) * 3600;
  const propSeconds = fl.filter((f) => !a.propsResetAt || f.startTime >= a.propsResetAt).reduce((s, f) => s + (f.motorS || f.durationS), 0) + (a.propsResetAt ? 0 : (a.propsHoursBefore || 0) * 3600);
  const motorAll = fl.reduce((s, f) => s + (f.motorS || f.durationS), 0) + (a.baseHours || 0) * 3600;
  const motorSeconds = fl.filter((f) => !a.motorsResetAt || f.startTime >= a.motorsResetAt).reduce((s, f) => s + (f.motorS || f.durationS), 0) + (a.motorsResetAt ? 0 : (a.baseHours || 0) * 3600);
  return { aircraft: a, flights: fl.length, seconds, propSeconds, motorSeconds, motorSecondsAll: motorAll };
}

export function totalHours(aircraftSn?: string): number {
  const fl = aircraftSn ? data.flights.filter((f) => f.aircraftSn === aircraftSn) : data.flights;
  const base = aircraftSn ? data.aircraftBySn(aircraftSn)?.baseHours || 0 : data.aircraft.reduce((s, a) => s + (a.baseHours || 0), 0);
  return fl.reduce((s, f) => s + f.durationS, 0) / 3600 + base;
}

export interface ReminderState {
  reminder: Reminder;
  due: boolean;
  soon: boolean;
  label: string;
  progress: number; // 0..1
}

const DAY = 86400000;

export function nextDate(r: Reminder): number | null {
  if (r.mode !== 'date' || !r.dueDate) return null;
  return Date.parse(r.dueDate + 'T09:00:00');
}

export function reminderState(r: Reminder): ReminderState {
  if (r.mode === 'hours') {
    const every = r.everyHours || 10;
    const now = totalHours(r.aircraftSn || undefined);
    const since = now - (r.lastDoneHours || 0);
    const left = every - since;
    return {
      reminder: r,
      due: left <= 0,
      soon: left > 0 && left <= Math.max(1, every * 0.15),
      progress: Math.max(0, Math.min(1, since / every)),
      label: left <= 0 ? `Due — ${since.toFixed(1)} h since last done` : `${left.toFixed(1)} h of flying left`,
    };
  }
  const due = nextDate(r);
  if (due == null) return { reminder: r, due: false, soon: false, progress: 0, label: 'No date set' };
  const days = Math.ceil((due - Date.now()) / DAY);
  return {
    reminder: r,
    due: days <= 0,
    soon: days > 0 && days <= 7,
    progress: 0,
    label: days < 0 ? `Overdue by ${-days} day${days === -1 ? '' : 's'}` : days === 0 ? 'Due today' : `In ${days} day${days === 1 ? '' : 's'} (${new Date(due).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })})`,
  };
}

export function completeReminder(r: Reminder): Reminder {
  if (r.mode === 'hours') return { ...r, lastDoneHours: totalHours(r.aircraftSn || undefined), lastDoneAt: Date.now() };
  const cur = r.dueDate ? new Date(r.dueDate + 'T12:00:00') : new Date();
  const base = cur.getTime() < Date.now() ? new Date() : cur;
  const d = new Date(base);
  switch (r.repeat) {
    case 'weekly':
      d.setDate(d.getDate() + 7);
      break;
    case 'monthly':
      d.setMonth(d.getMonth() + 1);
      break;
    case 'quarterly':
      d.setMonth(d.getMonth() + 3);
      break;
    case 'yearly':
      d.setFullYear(d.getFullYear() + 1);
      break;
    default:
      return { ...r, lastDoneAt: Date.now(), deleted: false, dueDate: undefined };
  }
  const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { ...r, dueDate: iso, lastDoneAt: Date.now() };
}

export function dueReminders(): ReminderState[] {
  return data.reminders.map(reminderState).filter((s) => s.due || s.soon);
}
