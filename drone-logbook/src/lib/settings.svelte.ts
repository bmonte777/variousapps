// Device-local settings (keys and tokens never leave the device and are never in the code).

export type Mode = 'auto' | 'day' | 'night';
export type MapStyleId = 'theme' | 'positron' | 'voyager' | 'dark-matter';
export type ColorBy = 'height' | 'speed';
export type Units = 'metric' | 'imperial';

export interface Settings {
  theme: string;
  mode: Mode;
  mapStyle: MapStyleId;
  colorBy: ColorBy;
  units: Units;
  djiApiKey: string;
  githubToken: string;
  gistId: string;
  dataRepo: string; // owner/name of the private data repo
  syncAuto: boolean;
  uploadLogs: boolean; // keep a copy of original log files in the data repo
  siteRadiusM: number;
  deviceName: string;
  defaultChecklistId: string;
}

const KEY = 'dl.settings.v1';

const defaults: Settings = {
  theme: 'altimeter',
  mode: 'auto',
  mapStyle: 'theme',
  colorBy: 'height',
  units: 'metric',
  djiApiKey: '',
  githubToken: '',
  gistId: '',
  dataRepo: '',
  syncAuto: true,
  uploadLogs: true,
  siteRadiusM: 600,
  deviceName: '',
  defaultChecklistId: '',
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
