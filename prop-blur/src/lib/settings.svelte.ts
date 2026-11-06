export type Mode = 'auto' | 'day' | 'night';

export interface Settings {
  theme: string;
  mode: Mode;
  sun: boolean;
}

const KEY = 'pbc.settings.v1';

const defaults: Settings = {
  theme: 'dial',
  mode: 'auto',
  sun: false,
};

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Settings>;
      return { ...defaults, ...parsed };
    }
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
