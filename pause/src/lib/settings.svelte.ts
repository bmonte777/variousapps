import {
  DEFAULT_SETTINGS,
  REMINDER_ORDER,
  cleanHotkey,
  normalizeExe,
  type AppMode,
  type ReminderConfig,
  type ReminderId,
  type ReminderStyle,
  type Settings,
} from './config';

const KEY = 'pause.settings.v1';

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function uniqueExes(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = normalizeExe(trimmed);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

function validStyle(value: unknown, fallback: ReminderStyle): ReminderStyle {
  return value === 'toast' || value === 'card' || value === 'break' ? value : fallback;
}

function load(): Settings {
  const defaults = structuredClone(DEFAULT_SETTINGS);
  let raw: Partial<Settings> | null = null;
  try {
    const text = localStorage.getItem(KEY);
    if (text) raw = JSON.parse(text) as Partial<Settings>;
  } catch {
    raw = null;
  }
  if (!raw || typeof raw !== 'object') return defaults;

  const reminders = {} as Record<ReminderId, ReminderConfig>;
  for (const id of REMINDER_ORDER) {
    const incoming = raw.reminders?.[id];
    const base = defaults.reminders[id];
    reminders[id] = {
      enabled: typeof incoming?.enabled === 'boolean' ? incoming.enabled : base.enabled,
      intervalMin: clamp(Number(incoming?.intervalMin ?? base.intervalMin), 1, 240),
      style: validStyle(incoming?.style, base.style),
      strict: id === 'move' ? Boolean(incoming?.strict ?? base.strict) : undefined,
    };
  }

  return {
    version: 1,
    theme: typeof raw.theme === 'string' && raw.theme ? raw.theme : defaults.theme,
    mode: raw.mode === 'auto' || raw.mode === 'day' || raw.mode === 'night' ? raw.mode : defaults.mode,
    reminders,
    moveMinutes: clamp(Number(raw.moveMinutes ?? defaults.moveMinutes), 2, 5),
    waterGoal: clamp(Number(raw.waterGoal ?? defaults.waterGoal), 1, 20),
    idleResetMin: clamp(Number(raw.idleResetMin ?? defaults.idleResetMin), 1, 60),
    quietApps: uniqueExes(raw.quietApps?.length ? raw.quietApps : defaults.quietApps),
    gentleApps: uniqueExes(raw.gentleApps?.length ? raw.gentleApps : defaults.gentleApps),
    respectDnd: typeof raw.respectDnd === 'boolean' ? raw.respectDnd : defaults.respectDnd,
    hotkey: typeof raw.hotkey === 'string' ? cleanHotkey(raw.hotkey) : defaults.hotkey,
    startWithWindows:
      typeof raw.startWithWindows === 'boolean' ? raw.startWithWindows : defaults.startWithWindows,
  };
}

export const settings = $state<Settings>(load());
let saveTimer: ReturnType<typeof setTimeout> | null = null;

export function saveSettings(immediate = false) {
  const write = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify($state.snapshot(settings)));
    } catch {
      /* ignore */
    }
  };
  if (immediate) {
    write();
    return;
  }
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(write, 120);
}

export function patchSettings(patch: Partial<Settings>) {
  Object.assign(settings, patch);
  saveSettings();
}

export function setMode(mode: AppMode) {
  settings.mode = mode;
  saveSettings();
}

export function setTheme(id: string) {
  settings.theme = id;
  saveSettings();
}

export function updateReminder(id: ReminderId, patch: Partial<ReminderConfig>) {
  Object.assign(settings.reminders[id], patch);
  saveSettings();
}

export function setWaterGoal(n: number) {
  settings.waterGoal = clamp(n, 1, 20);
  saveSettings();
}

export function setMoveMinutes(n: number) {
  settings.moveMinutes = clamp(n, 2, 5);
  saveSettings();
}

export function setIdleResetMin(n: number) {
  settings.idleResetMin = clamp(n, 1, 60);
  saveSettings();
}

export function setHotkey(value: string) {
  settings.hotkey = cleanHotkey(value);
  saveSettings();
}

export function addAppToList(which: 'quietApps' | 'gentleApps', exe: string) {
  const clean = exe.trim();
  if (!clean) return;
  const key = normalizeExe(clean);
  if (settings[which].some((item) => normalizeExe(item) === key)) return;
  settings[which] = [...settings[which], clean];
  saveSettings();
}

export function removeAppFromList(which: 'quietApps' | 'gentleApps', exe: string) {
  const key = normalizeExe(exe);
  settings[which] = settings[which].filter((item) => normalizeExe(item) !== key);
  saveSettings();
}

export function resetSettings() {
  Object.assign(settings, structuredClone(DEFAULT_SETTINGS));
  saveSettings(true);
}
