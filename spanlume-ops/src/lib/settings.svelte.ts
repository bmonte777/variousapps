// App settings, kept in localStorage (small, read before first paint for the theme).
export interface Settings {
  theme: 'day' | 'night' | 'auto';
  uiLang: 'en' | 'pt';
  mode: 'field' | 'office';
  siteUrl: string; // https://spanlume.pt
  wpUser: string;
  appPassword: string; // WordPress Application Password
  djiKey: string; // DJI Open API key for encrypted flight records
  tsdkPath: string; // Windows: path to dji_irp.exe
  operator: string; // company line on reports
  operatorNo: string; // ANAC operator number
  rpic: string;
  thermographer: string;
  uploadLimitMB: number; // files above this are linked, not uploaded
  airframeBaseMin: number; // airframe minutes before the app
  airframeSn: string;
  emissivity: number;
  distance: number;
  humidity: number;
  reflected: number;
}

const KEY = 'spanlume-ops-settings';

const defaults: Settings = {
  theme: 'auto',
  uiLang: 'en',
  mode: 'field',
  siteUrl: '',
  wpUser: '',
  appPassword: '',
  djiKey: '',
  tsdkPath: '',
  operator: 'Spanlume',
  operatorNo: '[ANAC operator number]',
  rpic: 'Bruno Monte',
  thermographer: 'Bruno Monte',
  uploadLimitMB: 256,
  airframeBaseMin: 0,
  airframeSn: '',
  emissivity: 0.85,
  distance: 25,
  humidity: 60,
  reflected: 20,
};

function load(): Settings {
  try {
    return { ...defaults, ...(JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<Settings>) };
  } catch {
    return { ...defaults };
  }
}

export const settings = $state<Settings>(load());

export function saveSettings() {
  localStorage.setItem(KEY, JSON.stringify(settings));
}

export function connected(): boolean {
  return !!(settings.siteUrl && settings.wpUser && settings.appPassword);
}
