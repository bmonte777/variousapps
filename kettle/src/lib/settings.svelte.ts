// Device-local settings. The GitHub token never leaves the device and is never in the code.

export type Mode = 'auto' | 'day' | 'night';

export interface Settings {
  theme: string;
  mode: Mode;
  githubToken: string;
  gistId: string;
  syncAuto: boolean;
  deviceName: string;
  shiftclockGistId: string;
  voice: boolean;
  voiceName: string;
  voiceRate: number;
  beeps: boolean;
  remind: boolean;
  remindLead: number; // minutes before
  sessionsPerWeek: number;
  walksPerWeek: number;
  walkMin: number;
  walkMax: number;
  sessionTime: string;
  walkTime: string;
  defaultMinutes: number;
  defaultPlace: 'home' | 'outdoors';
  lastGoal: string;
}

const KEY = 'kettle.settings.v1';

const defaults: Settings = {
  theme: 'chalk',
  mode: 'auto',
  githubToken: '',
  gistId: '',
  syncAuto: true,
  deviceName: '',
  shiftclockGistId: '',
  voice: true,
  voiceName: '',
  voiceRate: 1,
  beeps: true,
  remind: true,
  remindLead: 30,
  sessionsPerWeek: 3,
  walksPerWeek: 4,
  walkMin: 90,
  walkMax: 120,
  sessionTime: '18:30',
  walkTime: '10:00',
  defaultMinutes: 40,
  defaultPlace: 'home',
  lastGoal: 'circuit',
};

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...defaults, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return { ...defaults };
}

export const settings: Settings = $state(load());

export function saveSettings() {
  try {
    localStorage.setItem(KEY, JSON.stringify($state.snapshot(settings)));
  } catch {
    /* ignore */
  }
}

export function patchSettings(p: Partial<Settings>) {
  Object.assign(settings, p);
  saveSettings();
}
