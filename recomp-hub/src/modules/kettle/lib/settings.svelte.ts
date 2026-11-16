// Device-local settings. The GitHub token never leaves the device and is never in the code.
// Recomp Hub: the look, Day/Night, the token, the Kettle Gist (found by Connect), the device name
// and auto-sync are the hub's own settings; the voice, reminder and planning ones are Kettle's.

import { saveSettings as saveHub, settings as hub } from '../../../lib/settings.svelte';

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

const own: Settings = $state(load());

const HUB_KEYS = ['theme', 'mode', 'githubToken', 'gistId', 'syncAuto', 'deviceName', 'shiftclockGistId'] as const;

export const settings = {} as Settings;
for (const k of Object.keys(defaults) as (keyof Settings)[]) {
  if ((HUB_KEYS as readonly string[]).includes(k)) continue;
  Object.defineProperty(settings, k, { get: () => own[k], set: (v) => ((own as unknown as Record<string, unknown>)[k] = v), enumerable: true });
}
Object.defineProperties(settings, {
  theme: { get: () => hub.theme, set: () => {}, enumerable: true },
  mode: { get: () => hub.mode, set: (v: Mode) => (hub.mode = v), enumerable: true },
  githubToken: { get: () => hub.githubToken, set: () => {}, enumerable: true },
  gistId: { get: () => hub.gists.kettle, set: () => {}, enumerable: true },
  syncAuto: { get: () => hub.syncAuto, set: (v: boolean) => (hub.syncAuto = v), enumerable: true },
  deviceName: { get: () => hub.deviceName, set: (v: string) => (hub.deviceName = v), enumerable: true },
  // the roster is read in memory from the Shifts module
  shiftclockGistId: { get: () => hub.gists.shiftclock, set: () => {}, enumerable: true },
});

export function saveSettings() {
  try {
    localStorage.setItem(KEY, JSON.stringify($state.snapshot(own)));
  } catch {
    /* ignore */
  }
}

export function patchSettings(p: Partial<Settings>) {
  Object.assign(settings, p);
  saveSettings();
  saveHub();
}
