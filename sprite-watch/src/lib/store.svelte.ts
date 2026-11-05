import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { fetchForecast } from './forecast.ts';
import { analyze, findWindows } from './model.ts';
import { applyTheme, themeById, type MapStyleId, type Palette } from './themes.ts';
import type { Analysis, Forecast, Window } from './types.ts';

export type Mode = 'auto' | 'day' | 'night';
export type Units = 'km' | 'mi';

export interface Site {
  id: string;
  name: string;
  lat: number;
  lon: number;
}

export interface Settings {
  theme: string;
  mode: Mode;
  mapStyle: 'auto' | MapStyleId;
  units: Units;
  radiusKm: number;
  horizonH: number;
  model: string;
  /** score from which an hour counts as a good window */
  goodFrom: number;
  sites: Site[];
  siteId: string;
}

const SETTINGS_KEY = 'sw.settings.v1';
const FORECAST_KEY = 'sw.forecast.v1';

const defaults: Settings = {
  theme: 'ionosphere',
  mode: 'auto',
  mapStyle: 'auto',
  units: 'km',
  radiusKm: 450,
  horizonH: 48,
  model: 'best_match',
  goodFrom: 35,
  sites: [{ id: 'lisbon', name: 'Lisbon', lat: 38.7223, lon: -9.1393 }],
  siteId: 'lisbon',
};

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const s = { ...defaults, ...JSON.parse(raw) } as Settings;
      if (!s.sites?.length) s.sites = defaults.sites;
      if (!s.sites.some((x) => x.id === s.siteId)) s.siteId = s.sites[0].id;
      return s;
    }
  } catch {
    /* start fresh */
  }
  return structuredClone(defaults);
}

export const settings: Settings = $state(loadSettings());

export function saveSettings(): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify($state.snapshot(settings)));
  } catch {
    /* storage full or blocked */
  }
}

/** The forecast is big and replaced as a whole, so it is held as shallow (raw) state. */
class Data {
  forecast = $state.raw<Forecast | null>(null);
  analysis = $state.raw<Analysis | null>(null);
  windows = $state.raw<Window[]>([]);
}
export const data = new Data();

export const live = $state({
  loading: false,
  error: '',
  /** index of the hour the screens are showing */
  hour: 0,
  systemDark: typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches,
  palette: null as Palette | null,
});

export type Tab = 'tonight' | 'map' | 'timeline' | 'guide' | 'settings';

export const ui = $state({ tab: 'tonight' as Tab, sites: false });

export function hourIndexAt(t: number): number {
  const times = data.forecast?.times ?? [];
  const i = times.indexOf(t);
  return i < 0 ? 0 : i;
}

export function currentSite(): Site {
  return settings.sites.find((s) => s.id === settings.siteId) ?? settings.sites[0];
}

export function isNight(): boolean {
  return settings.mode === 'auto' ? live.systemDark : settings.mode === 'night';
}

export function restyle(): void {
  live.palette = applyTheme(themeById(settings.theme), isNight());
}

export function mapStyleId(): MapStyleId {
  if (settings.mapStyle !== 'auto') return settings.mapStyle;
  return isNight() ? 'dark-matter' : 'positron';
}

function adopt(fc: Forecast): void {
  data.forecast = fc;
  data.analysis = analyze(fc);
  data.windows = findWindows(data.analysis, settings.goodFrom);
  live.hour = Math.min(live.hour, fc.times.length - 1);
}

/** Re-scores the loaded forecast (after changing the "good window" threshold) without a download. */
export function rescore(): void {
  if (data.analysis) data.windows = findWindows(data.analysis, settings.goodFrom);
}

interface Cached {
  key: string;
  forecast: Forecast;
}

const cacheKey = () => {
  const s = currentSite();
  return [s.lat.toFixed(3), s.lon.toFixed(3), settings.radiusKm, settings.model].join('|');
};

function loadCache(): Forecast | null {
  try {
    const raw = localStorage.getItem(FORECAST_KEY);
    if (!raw) return null;
    const c = JSON.parse(raw) as Cached;
    if (c.key === cacheKey() && c.forecast.times.length) return c.forecast;
  } catch {
    /* ignore */
  }
  return null;
}

function saveCache(fc: Forecast): void {
  try {
    localStorage.setItem(FORECAST_KEY, JSON.stringify({ key: cacheKey(), forecast: fc } satisfies Cached));
  } catch {
    /* too big or blocked — the next start simply downloads again */
  }
}

export async function refresh(): Promise<void> {
  if (live.loading) return;
  live.loading = true;
  live.error = '';
  try {
    const s = currentSite();
    const fc = await fetchForecast({ lat: s.lat, lon: s.lon }, settings.radiusKm, settings.horizonH, settings.model);
    adopt(fc);
    live.hour = 0;
    saveCache(fc);
  } catch (e) {
    live.error = e instanceof Error ? e.message : 'Could not load the forecast';
  } finally {
    live.loading = false;
  }
}

/** Show the saved forecast straight away, then update it if it is getting old. */
export async function boot(): Promise<void> {
  restyle();
  const cached = loadCache();
  if (cached) {
    // drop hours that have already passed
    const now = Math.floor(Date.now() / 1000) - 3599;
    const first = Math.max(0, cached.times.findIndex((t) => t >= now));
    const trimmed: Forecast = {
      ...cached,
      times: cached.times.slice(first),
      cells: cached.cells.map((c) => ({
        cape: c.cape.slice(first),
        li: c.li.slice(first),
        precip: c.precip.slice(first),
        showers: c.showers.slice(first),
        total: c.total.slice(first),
        low: c.low.slice(first),
        mid: c.mid.slice(first),
        high: c.high.slice(first),
      })),
    };
    if (trimmed.times.length > 6) adopt(trimmed);
  }
  if (!data.forecast || Date.now() - data.forecast.fetchedAt > 30 * 60 * 1000) await refresh();
}

export function selectSite(id: string): void {
  if (settings.siteId === id) return;
  settings.siteId = id;
  saveSettings();
  data.forecast = null;
  data.analysis = null;
  data.windows = [];
  void refresh();
}

export function addSite(site: Omit<Site, 'id'>, select = true): void {
  const id = `s${Date.now().toString(36)}`;
  settings.sites.push({ id, ...site });
  saveSettings();
  if (select) selectSite(id);
}

export function removeSite(id: string): void {
  if (settings.sites.length <= 1) return;
  const wasCurrent = settings.siteId === id;
  settings.sites = settings.sites.filter((s) => s.id !== id);
  if (wasCurrent) {
    settings.siteId = settings.sites[0].id;
    saveSettings();
    data.forecast = null;
    data.analysis = null;
    void refresh();
  } else saveSettings();
}

export function changeAndRefresh(): void {
  saveSettings();
  data.forecast = null;
  data.analysis = null;
  data.windows = [];
  void refresh();
}

/** Uses the phone's location as a saved site called "My location" (it is replaced each time). */
export async function useMyLocation(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    let perm = await Geolocation.checkPermissions();
    if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') perm = await Geolocation.requestPermissions();
    if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
      throw new Error('Location permission was not granted');
    }
  }
  const pos = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 20000 });
  const lat = Math.round(pos.coords.latitude * 1000) / 1000;
  const lon = Math.round(pos.coords.longitude * 1000) / 1000;
  const existing = settings.sites.find((s) => s.id === 'gps');
  if (existing) {
    existing.lat = lat;
    existing.lon = lon;
    settings.siteId = 'gps';
    changeAndRefresh();
  } else {
    settings.sites.push({ id: 'gps', name: 'My location', lat, lon });
    selectSite('gps');
  }
}

export function watchSystemTheme(): void {
  if (typeof matchMedia === 'undefined') return;
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    live.systemDark = e.matches;
    restyle();
  });
}
