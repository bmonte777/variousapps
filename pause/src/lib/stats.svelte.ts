import type { ReminderId, ReminderOutcome } from './types';

export interface DayRecord {
  date: string;
  taken: number;
  skipped: number;
  snoozed: number;
  water: number;
  longestFocusSec: number;
}

export interface StatsState {
  version: 1;
  days: Record<string, DayRecord>;
}

const KEY = 'pause.stats.v1';
const MAX_DAYS = 90;

export function dayKey(at = Date.now()): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function emptyDay(date = dayKey()): DayRecord {
  return { date, taken: 0, skipped: 0, snoozed: 0, water: 0, longestFocusSec: 0 };
}

function loadStats(): StatsState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StatsState;
      if (parsed?.version === 1 && parsed.days) return parsed;
    }
  } catch {
    /* ignore a damaged local file */
  }
  return { version: 1, days: { [dayKey()]: emptyDay() } };
}

export const stats = $state<StatsState>(loadStats());

function trim(days: Record<string, DayRecord>): Record<string, DayRecord> {
  const keys = Object.keys(days).sort();
  while (keys.length > MAX_DAYS) {
    const oldest = keys.shift();
    if (oldest) delete days[oldest];
  }
  return days;
}

function persist() {
  try {
    trim(stats.days);
    localStorage.setItem(KEY, JSON.stringify($state.snapshot(stats)));
  } catch {
    /* local storage can be unavailable in a locked-down webview */
  }
}

export function today(at = Date.now()): DayRecord {
  const key = dayKey(at);
  if (!stats.days[key]) stats.days[key] = emptyDay(key);
  return stats.days[key];
}

export function observeFocus(seconds: number, at = Date.now()) {
  if (!Number.isFinite(seconds) || seconds < 0) return;
  const row = today(at);
  if (seconds > row.longestFocusSec) row.longestFocusSec = Math.floor(seconds);
  if (at - lastLiveSave > 15_000) {
    lastLiveSave = at;
    persist();
  }
}

let lastLiveSave = 0;

export function recordOutcome(
  outcome: ReminderOutcome,
  _kind: ReminderId,
  focusSec: number,
  waterDelta: number,
  at = Date.now(),
) {
  const row = today(at);
  if (Number.isFinite(focusSec) && focusSec > row.longestFocusSec) row.longestFocusSec = Math.floor(focusSec);
  if (outcome === 'taken') row.taken += 1;
  else if (outcome === 'skipped') row.skipped += 1;
  else if (outcome === 'snoozed') row.snoozed += 1;
  row.water = Math.max(0, row.water + Math.max(0, waterDelta));
  persist();
}

export function addWater(delta = 1, at = Date.now()) {
  const row = today(at);
  row.water = Math.max(0, row.water + delta);
  persist();
}

export function resetToday(at = Date.now()) {
  const key = dayKey(at);
  stats.days[key] = emptyDay(key);
  persist();
}

export function lastDays(count = 7, at = Date.now()): DayRecord[] {
  const rows: DayRecord[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(at);
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const key = dayKey(d.getTime());
    rows.push(stats.days[key] ? { ...stats.days[key] } : emptyDay(key));
  }
  return rows;
}

export function weekTotals(at = Date.now()) {
  const rows = lastDays(7, at);
  return rows.reduce(
    (acc, row) => {
      acc.taken += row.taken;
      acc.skipped += row.skipped;
      acc.water += row.water;
      acc.focus = Math.max(acc.focus, row.longestFocusSec);
      return acc;
    },
    { taken: 0, skipped: 0, water: 0, focus: 0 },
  );
}
