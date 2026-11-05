export type ReminderId = 'eyes' | 'move' | 'water' | 'posture';
export type ReminderStyle = 'toast' | 'card' | 'break';
export type AppMode = 'auto' | 'day' | 'night';

export interface ReminderConfig {
  enabled: boolean;
  intervalMin: number;
  style: ReminderStyle;
  strict?: boolean;
}

export interface Settings {
  version: 1;
  theme: string;
  mode: AppMode;
  reminders: Record<ReminderId, ReminderConfig>;
  moveMinutes: number;
  waterGoal: number;
  idleResetMin: number;
  quietApps: string[];
  gentleApps: string[];
  respectDnd: boolean;
  hotkey: string;
  startWithWindows: boolean;
}

export interface ReminderMeta {
  id: ReminderId;
  label: string;
  short: string;
  title: string;
  instruction: string;
  icon: string;
  accent: string;
}

export const REMINDER_ORDER: ReminderId[] = ['eyes', 'move', 'water', 'posture'];

export const REMINDER_META: Record<ReminderId, ReminderMeta> = {
  eyes: {
    id: 'eyes',
    label: 'Eyes',
    short: 'Look far away',
    title: 'Look far away',
    instruction: 'Find something about 6 m away and let your eyes soften for 20 seconds.',
    icon: 'eye',
    accent: 'sky',
  },
  move: {
    id: 'move',
    label: 'Move',
    short: 'Stand up and move',
    title: 'Stand up and move',
    instruction: 'A short stretch for your neck, shoulders, wrists, back and hips.',
    icon: 'stretch',
    accent: 'clay',
  },
  water: {
    id: 'water',
    label: 'Water',
    short: 'Have a glass of water',
    title: 'Have a glass of water',
    instruction: 'Small sips are enough. Refill if your glass is empty.',
    icon: 'water',
    accent: 'water',
  },
  posture: {
    id: 'posture',
    label: 'Posture',
    short: 'Check your posture',
    title: 'Soften your posture',
    instruction: 'Feet flat. Shoulders soft. Screen near eye level. Let your jaw loosen.',
    icon: 'posture',
    accent: 'sage',
  },
};

export const DEFAULT_SETTINGS: Settings = {
  version: 1,
  theme: 'stillwater',
  mode: 'auto',
  reminders: {
    eyes: { enabled: true, intervalMin: 20, style: 'card' },
    move: { enabled: true, intervalMin: 50, style: 'break', strict: false },
    water: { enabled: true, intervalMin: 45, style: 'toast' },
    posture: { enabled: false, intervalMin: 30, style: 'card' },
  },
  moveMinutes: 3,
  waterGoal: 8,
  idleResetMin: 5,
  quietApps: ['FlightSimulator2024.exe', 'FlightSimulator.exe'],
  gentleApps: ['lightroom.exe', 'AffinityPhoto.exe', 'AffinityPhoto2.exe', 'NINA.exe'],
  respectDnd: true,
  hotkey: 'Ctrl+Alt+P',
  startWithWindows: true,
};

export const KNOWN_APPS: Record<string, string> = {
  'flightsimulator2024.exe': 'Microsoft Flight Simulator 2024',
  flightsimulator2024: 'Microsoft Flight Simulator 2024',
  'flightsimulator.exe': 'Microsoft Flight Simulator 2020',
  'lightroom.exe': 'Lightroom Classic',
  lightroomclassic: 'Lightroom Classic',
  'affinityphoto.exe': 'Affinity Photo',
  'affinityphoto2.exe': 'Affinity Photo 2',
  'nina.exe': 'NINA',
  'code.exe': 'Visual Studio Code',
  'chrome.exe': 'Google Chrome',
  'firefox.exe': 'Firefox',
  'msedge.exe': 'Microsoft Edge',
  'photoshop.exe': 'Adobe Photoshop',
};

export function cleanHotkey(value: string): string {
  const parts = value
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean);
  const mods = new Set<string>();
  let key = '';
  for (const raw of parts) {
    const p = raw.toLowerCase();
    if (['ctrl', 'control'].includes(p)) mods.add('Ctrl');
    else if (p === 'alt') mods.add('Alt');
    else if (p === 'shift') mods.add('Shift');
    else if (['win', 'meta', 'super'].includes(p)) mods.add('Super');
    else if (p.length === 1) key = p.toUpperCase();
    else if (/^f([1-9]|1[0-9]|2[0-4])$/.test(p)) key = p.toUpperCase();
    else if (p === 'space') key = 'Space';
    else if (p === 'escape' || p === 'esc') key = 'Escape';
    else if (p.startsWith('arrow')) key = p[0].toUpperCase() + p.slice(1);
    else key = raw[0].toUpperCase() + raw.slice(1);
  }
  const ordered = ['Ctrl', 'Alt', 'Shift', 'Super'].filter((m) => mods.has(m));
  return [...ordered, key].filter(Boolean).join('+') || DEFAULT_SETTINGS.hotkey;
}

export function formatClock(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m === 0) return `${r}s`;
  if (r === 0) return `${m}m`;
  return `${m}m ${String(r).padStart(2, '0')}s`;
}

export function formatFocus(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
}

export function intervalLabel(min: number): string {
  if (min < 60) return `every ${min} min`;
  if (min === 60) return 'every hour';
  if (min % 60 === 0) return `every ${min / 60} h`;
  return `every ${min} min`;
}

export function normalizeExe(name: string): string {
  const base = name.replace(/\\/g, '/').split('/').pop() || name;
  return base.trim().toLowerCase();
}

export function appLabel(exe: string): string {
  const known = KNOWN_APPS[normalizeExe(exe)];
  if (known) return known;
  return exe.replace(/\.exe$/i, '').replace(/[_-]+/g, ' ');
}
