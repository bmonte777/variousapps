// Core data shapes. Pure TypeScript — also used by the Node test script.

export type ShiftKind = 'work' | 'off' | 'standby';

export interface ShiftType {
  id: string;
  code: string; // what appears on the roster, e.g. M, T, N, F
  name: string;
  start: string; // 'HH:MM'
  end: string; // 'HH:MM' ('24:00' allowed); end <= start means it ends the next day
  color: string;
  kind: ShiftKind; // work = plan around it; off = day off; standby = on call (shown, does not move sleep)
  updatedAt: number;
  deleted?: boolean;
}

export type DayFlag = 'swap' | 'overtime' | 'holiday';
export type DaySource = 'import' | 'paste' | 'manual' | 'pattern' | 'ics' | 'sync';

export interface RosterDay {
  date: string; // 'YYYY-MM-DD'
  typeId: string;
  start?: string; // overrides the type's times for this day
  end?: string;
  extra?: { start: string; end: string }; // overtime block on top of the shift
  flag?: DayFlag;
  was?: string; // typeId before a swap/holiday override
  note?: string;
  src?: DaySource;
  updatedAt: number;
  deleted?: boolean; // tombstone so a removal syncs
}

export const DEFAULT_TYPES: Omit<ShiftType, 'updatedAt'>[] = [
  { id: 'm', code: 'M', name: 'Morning', start: '08:00', end: '16:00', color: '#E0A030', kind: 'work' },
  { id: 't', code: 'T', name: 'Afternoon', start: '16:00', end: '24:00', color: '#D2643F', kind: 'work' },
  { id: 'n', code: 'N', name: 'Night', start: '00:00', end: '08:00', color: '#5A4BC4', kind: 'work' },
  { id: 'f', code: 'F', name: 'Day off', start: '00:00', end: '00:00', color: '#6F9F6A', kind: 'off' },
  { id: 'p', code: 'P', name: 'On call', start: '08:00', end: '17:00', color: '#8A8F99', kind: 'standby' },
  { id: 'h', code: 'H', name: 'Holiday', start: '00:00', end: '00:00', color: '#2E9A9A', kind: 'off' },
];

export function defaultTypes(now = Date.now()): ShiftType[] {
  return DEFAULT_TYPES.map((t) => ({ ...t, updatedAt: now - 1 }));
}

/** Every number the plan engine uses. All editable in Settings. */
export interface PlanSettings {
  sleepNeedMin: number; // main sleep on a normal night
  offBed: string; // anchor sleep on days off
  offWake: string;
  sleepInUntil: string; // the morning before a first night shift
  commuteMin: number;
  prepMin: number; // wake this long before leaving for an early shift
  windDownMin: number; // after getting home, before sleep
  dayBlockMin: number; // consistent day sleep between night shifts
  recoverySleepMin: number; // short sleep after the last night
  recoveryBedtime: string; // bedtime on the night→off recovery day
  napShortMin: number;
  napLongMin: number;
  napBufferMin: number; // awake this long after a nap before leaving
  longNapIfAwakeH: number; // 90-min nap when awake at least this long by nap time
  shortNapIfAwakeH: number; // 20-min nap when awake at least this long
  topUpIfAwakeH: number; // after the first-night afternoon nap, add a 20-min top-up when the gap is this long
  firstNightNap: 'afternoon' | 'pre-shift';
  afternoonNapStart: string;
  caffeineCutoffH: number;
  breakfastAfterWakeMin: number;
  lunchTime: string;
  dinnerTime: string;
  mealLeadMin: number; // main meal at least this long before a night shift
  snackStart: string; // planned night snack window
  snackEnd: string;
  noHeavyStart: string;
  noHeavyEnd: string;
  walkMin: number;
  walkDaysPerWeek: number;
  morningLightMin: number;
  brightLightShare: number; // share of a night shift (from its start) for bright light, 0–1
  quickReturnH: number; // less than this between shifts = quick return
  lat: number;
  lon: number;
  place: string;
}

export const DEFAULT_PLAN: PlanSettings = {
  sleepNeedMin: 450,
  offBed: '23:30',
  offWake: '07:30',
  sleepInUntil: '10:00',
  commuteMin: 30,
  prepMin: 45,
  windDownMin: 30,
  dayBlockMin: 420,
  recoverySleepMin: 180,
  recoveryBedtime: '22:30',
  napShortMin: 20,
  napLongMin: 90,
  napBufferMin: 30,
  longNapIfAwakeH: 10,
  shortNapIfAwakeH: 4,
  topUpIfAwakeH: 6,
  firstNightNap: 'afternoon',
  afternoonNapStart: '15:00',
  caffeineCutoffH: 6,
  breakfastAfterWakeMin: 30,
  lunchTime: '13:00',
  dinnerTime: '19:30',
  mealLeadMin: 150,
  snackStart: '01:00',
  snackEnd: '02:00',
  noHeavyStart: '00:00',
  noHeavyEnd: '06:00',
  walkMin: 105,
  walkDaysPerWeek: 5,
  morningLightMin: 30,
  brightLightShare: 0.5,
  quickReturnH: 11,
  lat: 38.7223,
  lon: -9.1393,
  place: 'Lisbon',
};

// ---------- plan output ----------

export type ItemKind =
  | 'sleep'
  | 'nap'
  | 'shift'
  | 'standby'
  | 'light'
  | 'sunglasses'
  | 'caffeine'
  | 'meal'
  | 'snack'
  | 'nomeal'
  | 'walk'
  | 'leave';

export type AlertKind =
  | 'wake'
  | 'napEnd'
  | 'bed'
  | 'napStart'
  | 'leave'
  | 'light'
  | 'sunglasses'
  | 'caffeine'
  | 'meal'
  | 'snack'
  | 'walk';

export interface PlanItem {
  id: string;
  kind: ItemKind;
  title: string;
  start: number; // epoch ms
  end?: number; // epoch ms (absent = a moment)
  why: string; // one line: why it's there
  alerts?: { kind: AlertKind; at: number; title: string; body: string }[];
}

export type Switchover = 'day-night' | 'night-off' | 'night-day' | 'quick-return';

export interface DayPlan {
  date: string;
  items: PlanItem[]; // items that start on this date, sorted
  shiftLabel: string; // e.g. "N · Night 00:00–08:00" or "Day off"
  typeId: string | null;
  switchover: Switchover | null;
  nightRun: { index: number; length: number } | null;
  recovery: boolean; // first day after a night run
  afterNight: boolean; // a night shift ended this morning
  walk: boolean;
  sunrise: number;
  sunset: number;
}
