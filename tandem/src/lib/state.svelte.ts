// App-wide state: settings (saved on this PC), connected devices, open tabs and transfers.
import { api, listen, type DeviceInfo, type DeviceRow, type Folders, type MirrorOptions, type TransferStatus } from './api';
import { MirrorSession } from './mirror.svelte';
import type { ThemeId } from './themes';

export type Quality = 'fast' | 'balanced' | 'sharp' | 'smooth' | 'custom';
export type SortKey = 'name' | 'date' | 'size' | 'type' | 'custom';
export type TabView = 'screen' | 'split' | 'files';

export const QUALITY: Record<Exclude<Quality, 'custom'>, { label: string; note: string; maxSize: number; bitRate: number; maxFps: number }> = {
  fast: { label: 'Fast', note: '1280 px · 8 Mbit/s · 60 fps — lowest delay, lightest on the PC', maxSize: 1280, bitRate: 8_000_000, maxFps: 60 },
  balanced: { label: 'Balanced', note: '1920 px · 12 Mbit/s · 60 fps — sharp text, still very quick', maxSize: 1920, bitRate: 12_000_000, maxFps: 60 },
  sharp: { label: 'Sharp', note: 'Full resolution · 24 Mbit/s · 60 fps — for photos and fine detail', maxSize: 0, bitRate: 24_000_000, maxFps: 60 },
  smooth: { label: 'Smooth 120', note: '1600 px · 16 Mbit/s · 120 fps — for 120 Hz+ screens like the Pad 7', maxSize: 1600, bitRate: 16_000_000, maxFps: 120 },
};

export interface Settings {
  theme: ThemeId;
  mode: 'day' | 'night' | 'auto';
  quality: Quality;
  custom: { maxSize: number; bitRate: number; maxFps: number };
  audio: boolean;
  audioOnDevice: boolean;
  stayAwake: boolean;
  showTouches: boolean;
  screenOffOnStart: boolean;
  powerOffOnClose: boolean;
  rightClick: 'back' | 'menu' | 'none';
  middleClick: 'home' | 'recents' | 'none';
  folders: { screenshots: string; recordings: string; downloads: string };
  files: { view: 'grid' | 'list'; iconSize: number; sort: SortKey; desc: boolean; foldersFirst: boolean; showHidden: boolean; thumbnails: boolean };
  nicknames: Record<string, string>;
  defaultView: TabView;
  filesWidth: number;
}

const DEFAULTS: Settings = {
  theme: 'bench',
  mode: 'auto',
  quality: 'balanced',
  custom: { maxSize: 1920, bitRate: 12_000_000, maxFps: 60 },
  audio: true,
  audioOnDevice: false,
  stayAwake: true,
  showTouches: false,
  screenOffOnStart: false,
  powerOffOnClose: false,
  rightClick: 'back',
  middleClick: 'home',
  folders: { screenshots: '', recordings: '', downloads: '' },
  files: { view: 'grid', iconSize: 96, sort: 'name', desc: false, foldersFirst: true, showHidden: false, thumbnails: true },
  nicknames: {},
  defaultView: 'split',
  filesWidth: 440,
};

function load(): Settings {
  try {
    const raw = localStorage.getItem('tandem.settings');
    if (!raw) return structuredClone(DEFAULTS);
    const s = JSON.parse(raw);
    return {
      ...DEFAULTS,
      ...s,
      custom: { ...DEFAULTS.custom, ...s.custom },
      folders: { ...DEFAULTS.folders, ...s.folders },
      files: { ...DEFAULTS.files, ...s.files },
      nicknames: { ...s.nicknames },
    };
  } catch {
    return structuredClone(DEFAULTS);
  }
}

export const settings = $state<Settings>(load());

export function saveSettings() {
  try {
    localStorage.setItem('tandem.settings', JSON.stringify($state.snapshot(settings)));
  } catch {
    /* storage unavailable */
  }
}

export function mirrorOptions(): MirrorOptions {
  const q = settings.quality === 'custom' ? settings.custom : QUALITY[settings.quality];
  return {
    maxSize: q.maxSize,
    bitRate: q.bitRate,
    maxFps: q.maxFps,
    audio: settings.audio,
    audioOnDevice: settings.audioOnDevice,
    stayAwake: settings.stayAwake,
    showTouches: settings.showTouches,
    powerOffOnClose: settings.powerOffOnClose,
  };
}

// ------------------------------------------------------------------ custom icon order

export function loadOrder(serial: string, dir: string): string[] {
  try {
    return JSON.parse(localStorage.getItem(`tandem.order.${serial}.${dir}`) ?? '[]');
  } catch {
    return [];
  }
}

export function saveOrder(serial: string, dir: string, names: string[]) {
  try {
    localStorage.setItem(`tandem.order.${serial}.${dir}`, JSON.stringify(names));
  } catch {
    /* storage unavailable */
  }
}

// ------------------------------------------------------------------ devices, tabs, transfers

export interface Tab {
  serial: string;
  view: TabView;
  session: MirrorSession | null;
  dir: string;
}

export interface Toast {
  id: number;
  text: string;
  tone: 'info' | 'ok' | 'error';
  action?: { label: string; run: () => void };
}

export const app = $state({
  devices: [] as DeviceRow[],
  infos: {} as Record<string, DeviceInfo>,
  tabs: [] as Tab[],
  active: 'home' as string,
  transfers: [] as TransferStatus[],
  toasts: [] as Toast[],
  folders: { pictures: '', videos: '', downloads: '' } as Folders,
  engine: { adbFound: true, serverFound: true, scrcpy: '', appVersion: '' },
  settingsOpen: false,
  foreignAdb: [] as string[],
  fullscreen: false,
  onTop: false,
});

let toastId = 1;
export function toast(text: string, tone: Toast['tone'] = 'info', action?: Toast['action']) {
  const id = toastId++;
  app.toasts.push({ id, text, tone, action });
  setTimeout(() => dismissToast(id), tone === 'error' ? 9000 : 5000);
}
export function dismissToast(id: number) {
  const i = app.toasts.findIndex((t) => t.id === id);
  if (i >= 0) app.toasts.splice(i, 1);
}

export function deviceName(serial: string): string {
  const nick = settings.nicknames[serial];
  if (nick) return nick;
  const info = app.infos[serial];
  if (info?.marketingName) return info.marketingName;
  const row = app.devices.find((d) => d.serial === serial);
  if (info?.model) return `${info.manufacturer} ${info.model}`.trim();
  return row?.model || serial;
}

export function isTablet(serial: string): boolean {
  const s = app.infos[serial]?.screen;
  if (!s) return false;
  const [w, h] = s.split('x').map(Number);
  if (!w || !h) return false;
  const ratio = Math.max(w, h) / Math.min(w, h);
  return ratio < 1.8;
}

export const folderFor = (kind: 'screenshots' | 'recordings' | 'downloads') =>
  settings.folders[kind] ||
  (kind === 'screenshots' ? app.folders.pictures : kind === 'recordings' ? app.folders.videos : app.folders.downloads);

const infoInFlight = new Set<string>();
export async function refreshInfo(serial: string) {
  if (infoInFlight.has(serial)) return;
  infoInFlight.add(serial);
  try {
    app.infos[serial] = await api.deviceInfo(serial);
  } catch {
    /* device busy or gone */
  } finally {
    infoInFlight.delete(serial);
  }
}

export function openTab(serial: string, view: TabView, mirror: boolean) {
  let tab = app.tabs.find((t) => t.serial === serial);
  if (!tab) {
    app.tabs.push({ serial, view, session: null, dir: '/sdcard' });
    tab = app.tabs[app.tabs.length - 1];
  } else {
    tab.view = view;
  }
  app.active = serial;
  if (mirror) startMirror(tab);
}

export function startMirror(tab: Tab) {
  if (tab.session && (tab.session.state === 'live' || tab.session.state === 'starting')) return;
  const s = new MirrorSession(tab.serial, mirrorOptions());
  s.onFirstFrame = () => {
    if (settings.screenOffOnStart) s.setScreenOff(true);
  };
  tab.session = s;
  if (tab.view === 'files') tab.view = 'split';
}

export async function stopMirror(tab: Tab) {
  const s = tab.session;
  tab.session = null;
  if (s) await s.stop();
}

export async function closeTab(serial: string) {
  const i = app.tabs.findIndex((t) => t.serial === serial);
  if (i < 0) return;
  const tab = app.tabs[i];
  await stopMirror(tab);
  app.tabs.splice(i, 1);
  if (app.active === serial) app.active = app.tabs[Math.max(0, i - 1)]?.serial ?? 'home';
}

export async function initApp() {
  app.engine = await api.engineInfo();
  api.foreignAdb().then((l) => (app.foreignAdb = l)).catch(() => {});
  app.folders = await api.defaultFolders();
  const onDevices = (list: DeviceRow[]) => {
    const before = new Set(app.devices.filter((d) => d.state === 'device').map((d) => d.serial));
    app.devices = list;
    for (const d of list) {
      if (d.state === 'device' && (!before.has(d.serial) || !app.infos[d.serial])) refreshInfo(d.serial);
    }
    // A device that left: end its mirroring but keep the tab, so it resumes on reconnect.
    for (const tab of app.tabs) {
      const online = list.some((d) => d.serial === tab.serial && d.state === 'device');
      if (!online && tab.session && tab.session.state !== 'ended' && tab.session.state !== 'error') {
        tab.session.stop();
        tab.session = null;
      }
    }
  };
  await listen<DeviceRow[]>('devices', onDevices);
  onDevices(await api.devices());
  await listen<TransferStatus>('transfer', (t) => {
    const i = app.transfers.findIndex((x) => x.id === t.id);
    if (i >= 0) app.transfers[i] = t;
    else app.transfers.unshift(t);
    if (t.state === 'done' && t.kind === 'upload' && t.media.length) {
      app.tabs.find((tab) => tab.serial === t.serial)?.session?.scanFiles(t.media);
    }
    if (t.state === 'error') toast(`${t.kind === 'upload' ? 'Copy to device' : 'Copy to PC'} failed: ${t.error}`, 'error');
  });
  // Battery and storage now and then.
  setInterval(() => {
    for (const d of app.devices) if (d.state === 'device') refreshInfo(d.serial);
  }, 60_000);
}
