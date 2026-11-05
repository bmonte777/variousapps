// Settings. "shared" ones sync between the four devices through the Gist; "device" ones stay here.
// The GitHub token is never in here: it lives in the device's secure storage (lib/token.ts).

import { uid, platform } from './platform';

export type Mode = 'auto' | 'day' | 'night';

export interface SharedSettings {
  theme: string;
  mode: Mode;
  themeWords: boolean; // show the theme's own words on status chips ("Boarding")
  shouldBePrivate: string[]; // repos that must not stay public
  includedMinutes: number;
  remindDays: number[]; // default reminder offsets for Quota entries
  checkHours: number; // background check interval
  updatedAt: number;
}

export interface DeviceSettings {
  deviceId: string;
  deviceName: string;
  gistId: string;
  login: string;
  syncAuto: boolean;
  notifyBuilds: boolean;
  closeToTray: boolean;
  showHidden: boolean;
  lastScan: number;
}

const SKEY = 'hangar.shared.v1';
const DKEY = 'hangar.device.v1';

const sharedDefaults: SharedSettings = {
  theme: 'shadow',
  mode: 'auto',
  themeWords: true,
  shouldBePrivate: [],
  includedMinutes: 2000,
  remindDays: [30, 7, 1],
  checkHours: 3,
  updatedAt: 0,
};

function load<T>(key: string, defaults: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return { ...defaults, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return { ...defaults };
}

export const shared: SharedSettings = $state(load(SKEY, sharedDefaults));
export const device: DeviceSettings = $state(
  load(DKEY, {
    deviceId: '',
    deviceName: '',
    gistId: '',
    login: '',
    syncAuto: true,
    notifyBuilds: true,
    closeToTray: true,
    showHidden: false,
    lastScan: 0,
  } as DeviceSettings),
);
if (!device.deviceId) device.deviceId = uid();
if (!device.deviceName) device.deviceName = platform === 'android' ? (window.innerWidth >= 760 ? 'Xiaomi Pad' : 'Phone') : 'Windows PC';

let onShared: (() => void) | null = null;
export function onSharedChange(fn: () => void) {
  onShared = fn;
}

export function saveShared(touch = true) {
  if (touch) shared.updatedAt = Date.now();
  try {
    localStorage.setItem(SKEY, JSON.stringify($state.snapshot(shared)));
  } catch {
    /* ignore */
  }
  if (touch) onShared?.();
}

export function saveDevice() {
  try {
    localStorage.setItem(DKEY, JSON.stringify($state.snapshot(device)));
  } catch {
    /* ignore */
  }
}
saveDevice();

export function patchShared(p: Partial<SharedSettings>) {
  Object.assign(shared, p);
  saveShared();
}

export function patchDevice(p: Partial<DeviceSettings>) {
  Object.assign(device, p);
  saveDevice();
}
