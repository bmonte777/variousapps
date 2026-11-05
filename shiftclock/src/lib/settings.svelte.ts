// Settings. "Local" ones stay on this device (theme choice, GitHub token, start with Windows).
// "Synced" ones (plan numbers, alerts, the saved import mapping) travel through the Gist.

import type { ImportMapping } from './importer.ts';
import { DEFAULT_PLAN, type AlertKind, type PlanSettings } from './models.ts';

export type Mode = 'auto' | 'day' | 'night';
export type AlertMode = 'off' | 'notify' | 'alarm';

export interface AlertPref {
  mode: AlertMode;
  lead: number; // minutes before
}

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

export interface SyncedSettings {
  plan: PlanSettings;
  alerts: Record<AlertKind, AlertPref>;
  mapping: ImportMapping | null;
  updatedAt: number;
}

export const ALERT_LABELS: Record<AlertKind, string> = {
  wake: 'Wake-up (end of main sleep)',
  napEnd: 'End of nap',
  bed: 'Time for bed',
  napStart: 'Start of nap',
  leave: 'Leave for work',
  light: 'Light (bright light / daylight)',
  sunglasses: 'Sunglasses on the way home',
  caffeine: 'Last caffeine',
  meal: 'Meals',
  snack: 'Planned night snack',
  walk: 'Walk',
};

export const DEFAULT_ALERTS: Record<AlertKind, AlertPref> = {
  wake: { mode: 'alarm', lead: 0 },
  napEnd: { mode: 'alarm', lead: 0 },
  bed: { mode: 'notify', lead: 15 },
  napStart: { mode: 'notify', lead: 0 },
  leave: { mode: 'notify', lead: 10 },
  light: { mode: 'notify', lead: 0 },
  sunglasses: { mode: 'notify', lead: 0 },
  caffeine: { mode: 'notify', lead: 0 },
  meal: { mode: 'notify', lead: 0 },
  snack: { mode: 'notify', lead: 0 },
  walk: { mode: 'notify', lead: 0 },
};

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

export function freshSynced(): SyncedSettings {
  return { plan: { ...DEFAULT_PLAN }, alerts: structuredClone(DEFAULT_ALERTS), mapping: null, updatedAt: 0 };
}

export function normaliseSynced(s: Partial<SyncedSettings> | null | undefined): SyncedSettings {
  const base = freshSynced();
  if (!s) return base;
  return {
    plan: { ...base.plan, ...(s.plan || {}) },
    alerts: { ...base.alerts, ...(s.alerts || {}) },
    mapping: s.mapping ?? null,
    updatedAt: s.updatedAt || 0,
  };
}

export const local: LocalSettings = $state({ ...localDefaults, ...(read<LocalSettings>(LKEY) || {}) });
export const synced: SyncedSettings = $state(normaliseSynced(read<SyncedSettings>(SKEY)));

export function saveLocal() {
  try {
    localStorage.setItem(LKEY, JSON.stringify($state.snapshot(local)));
  } catch {
    /* ignore */
  }
}

export function patchLocal(p: Partial<LocalSettings>) {
  Object.assign(local, p);
  saveLocal();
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
