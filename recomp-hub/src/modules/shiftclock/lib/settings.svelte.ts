// Settings. "Local" ones stay on this device. In Recomp Hub the look, Day/Night, the GitHub token,
// the Gist (found by Connect), the device name and auto-sync are the hub's own settings; the rest
// is ShiftClock's. "Synced" ones (plan numbers, alerts, the saved import mapping) travel through
// the Gist exactly as in the standalone app.

import { saveSettings as saveHub, settings as hub } from '../../../lib/settings.svelte';
import type { PlanSettings } from './models.ts';
import { normaliseSynced, type SyncedSettings } from './syncedsettings.ts';

export { ALERT_LABELS, DEFAULT_ALERTS, freshSynced, normaliseSynced, type AlertMode, type AlertPref, type SyncedSettings } from './syncedsettings.ts';

export type Mode = 'auto' | 'day' | 'night';

export interface LocalSettings {
  theme: string;
  mode: Mode;
  githubToken: string;
  gistId: string;
  syncAuto: boolean;
  deviceName: string;
  autostart: boolean;
  setupSeen: boolean;
}

const LKEY = 'sc.local.v1';
const SKEY = 'sc.synced.v1';

const localDefaults: LocalSettings = {
  theme: 'melatonin',
  mode: 'auto',
  githubToken: '',
  gistId: '',
  syncAuto: true,
  deviceName: '',
  autostart: false,
  setupSeen: false,
};

function read<T>(key: string): Partial<T> | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Partial<T>) : null;
  } catch {
    return null;
  }
}

const own = $state({ ...localDefaults, ...(read<LocalSettings>(LKEY) || {}) });

/** ShiftClock's local settings; the hub-wide ones come from Recomp Hub's settings. */
export const local: LocalSettings = {
  get theme() { return hub.theme; },
  set theme(_v: string) { /* the look is chosen in Settings › Look */ },
  get mode() { return hub.mode; },
  set mode(v: Mode) { hub.mode = v; },
  get githubToken() { return hub.githubToken; },
  set githubToken(_v: string) { /* Settings › Sync › Connect */ },
  get gistId() { return hub.gists.shiftclock; },
  set gistId(_v: string) { /* found by Connect */ },
  get syncAuto() { return hub.syncAuto; },
  set syncAuto(v: boolean) { hub.syncAuto = v; },
  get deviceName() { return hub.deviceName; },
  set deviceName(v: string) { hub.deviceName = v; },
  get autostart() { return own.autostart; },
  set autostart(v: boolean) { own.autostart = v; },
  get setupSeen() { return own.setupSeen; },
  set setupSeen(v: boolean) { own.setupSeen = v; },
};
export const synced: SyncedSettings = $state(normaliseSynced(read<SyncedSettings>(SKEY)));

export function saveLocal() {
  try {
    localStorage.setItem(LKEY, JSON.stringify($state.snapshot(own)));
  } catch {
    /* ignore */
  }
}

export function patchLocal(p: Partial<LocalSettings>) {
  Object.assign(local, p);
  saveLocal();
  saveHub();
}

let onSyncedChange: (() => void) | null = null;
export function onSyncedChanged(fn: () => void) {
  onSyncedChange = fn;
}

export function saveSynced(touch = true) {
  if (touch) synced.updatedAt = Date.now();
  try {
    localStorage.setItem(SKEY, JSON.stringify($state.snapshot(synced)));
  } catch {
    /* ignore */
  }
  if (touch) onSyncedChange?.();
}

export function patchPlan(p: Partial<PlanSettings>) {
  Object.assign(synced.plan, p);
  saveSynced();
}

export function replaceSynced(s: SyncedSettings) {
  const n = normaliseSynced(s);
  synced.plan = n.plan;
  synced.alerts = n.alerts;
  synced.mapping = n.mapping;
  synced.updatedAt = n.updatedAt;
  saveSynced(false);
}
