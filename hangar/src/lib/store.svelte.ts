// Synced data: Quota entries and each device's pins / hidden apps. Settings live in settings.svelte.ts.
// Key values are never stored: Quota keeps names, plans, limits and dates only.

import { dateToDay } from './core/dates';
import { platform, uid } from './platform';
import { device, shared } from './settings.svelte';

export type QuotaKind = 'service' | 'github-token' | 'domain' | 'hosting';

export interface QuotaEntry {
  id: string;
  kind: QuotaKind;
  name: string;
  usedBy: string; // which of Bruno's apps use it
  plan: string; // plan or free tier
  limits: string; // "10 requests/min", "500/day"
  renews: string; // yyyy-mm-dd — renewal or expiry
  renewKind: 'renews' | 'expires' | 'pauses';
  cost: string; // free text: "Free", "€12/year"
  dashboard: string; // URL
  notes: string;
  remindDays: number[]; // [30, 7, 1]
  auto?: boolean; // filled in by Hangar (GitHub token)
  updatedAt: number;
  deleted?: boolean;
}

export interface DevicePrefs {
  name: string;
  platform: string;
  pins: string[];
  hidden: string[];
  seenAt: number;
  updatedAt: number;
}

const QKEY = 'hangar.quota.v1';
const DKEY = 'hangar.devices.v1';
const SEEDED = 'hangar.quota.seeded';

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T;
  } catch {
    /* ignore */
  }
  return fallback;
}

class Store {
  quota: QuotaEntry[] = $state(load<QuotaEntry[]>(QKEY, []));
  devices: Record<string, DevicePrefs> = $state(load<Record<string, DevicePrefs>>(DKEY, {}));
  private listeners: (() => void)[] = [];

  liveQuota = $derived(this.quota.filter((q) => !q.deleted));
  me = $derived(
    this.devices[device.deviceId] || { name: device.deviceName, platform, pins: [], hidden: [], seenAt: 0, updatedAt: 0 },
  );

  onChange(fn: () => void) {
    this.listeners.push(fn);
  }

  private changed() {
    this.persist();
    for (const f of this.listeners) f();
  }

  persist() {
    try {
      localStorage.setItem(QKEY, JSON.stringify($state.snapshot(this.quota)));
      localStorage.setItem(DKEY, JSON.stringify($state.snapshot(this.devices)));
    } catch {
      /* ignore */
    }
  }

  // ---------------- quota
  upsertQuota(e: Partial<QuotaEntry> & { id?: string }): QuotaEntry {
    const now = Date.now();
    const i = e.id ? this.quota.findIndex((q) => q.id === e.id) : -1;
    if (i >= 0) {
      this.quota[i] = { ...this.quota[i], ...e, updatedAt: now };
      this.changed();
      return this.quota[i];
    }
    const n: QuotaEntry = {
      id: e.id || uid(),
      kind: 'service',
      name: '',
      usedBy: '',
      plan: '',
      limits: '',
      renews: '',
      renewKind: 'renews',
      cost: '',
      dashboard: '',
      notes: '',
      remindDays: [...shared.remindDays],
      ...e,
      updatedAt: now,
    };
    this.quota.push(n);
    this.changed();
    return n;
  }

  deleteQuota(id: string) {
    const q = this.quota.find((x) => x.id === id);
    if (!q) return;
    q.deleted = true;
    q.updatedAt = Date.now();
    this.changed();
  }

  /** The starter list, once per account (synced, so other devices do not add it again). */
  seedQuota() {
    let seeded = false;
    try {
      seeded = localStorage.getItem(SEEDED) === '1';
    } catch {
      /* ignore */
    }
    if (seeded || this.quota.length) return;
    for (const s of STARTER) this.upsertQuota({ ...s, id: 'seed-' + (s.name || 'x').toLowerCase().replace(/[^a-z0-9]+/g, '-') });
    try {
      localStorage.setItem(SEEDED, '1');
    } catch {
      /* ignore */
    }
  }

  /** GitHub tokens Hangar has seen: one entry each, kept up to date automatically. */
  noteToken(login: string, expiresIso: string | null) {
    const id = `gh-token-${device.deviceId}`;
    const ex = this.quota.find((q) => q.id === id);
    const day = expiresIso ? dateToDay(new Date(expiresIso)) : '';
    const patch: Partial<QuotaEntry> = {
      id,
      kind: 'github-token',
      name: `GitHub token (${device.deviceName})`,
      usedBy: 'Hangar',
      plan: 'Fine-grained personal access token',
      limits: '5,000 API requests/hour',
      renews: day,
      renewKind: 'expires',
      cost: 'Free',
      dashboard: 'https://github.com/settings/personal-access-tokens',
      notes: expiresIso ? `Expiry read from GitHub (${login}).` : `GitHub reports no expiry date for this token (${login}).`,
      auto: true,
    };
    if (ex && ex.renews === patch.renews && ex.name === patch.name && !ex.deleted) return;
    this.upsertQuota(ex ? { ...patch, notes: ex.notes && !ex.notes.startsWith('Expiry read') && !ex.notes.startsWith('GitHub reports') ? ex.notes : patch.notes, remindDays: ex.remindDays, deleted: false } : patch);
  }

  // ---------------- device prefs
  private mine(): DevicePrefs {
    if (!this.devices[device.deviceId]) {
      this.devices[device.deviceId] = { name: device.deviceName, platform, pins: [], hidden: [], seenAt: Date.now(), updatedAt: Date.now() };
    }
    return this.devices[device.deviceId];
  }

  togglePin(appId: string) {
    const m = this.mine();
    m.pins = m.pins.includes(appId) ? m.pins.filter((x) => x !== appId) : [...m.pins, appId];
    m.updatedAt = Date.now();
    this.changed();
  }

  toggleHidden(appId: string) {
    const m = this.mine();
    m.hidden = m.hidden.includes(appId) ? m.hidden.filter((x) => x !== appId) : [...m.hidden, appId];
    m.updatedAt = Date.now();
    this.changed();
  }

  renameDevice(name: string) {
    const m = this.mine();
    m.name = name;
    m.updatedAt = Date.now();
    this.changed();
  }

  touchDevice() {
    const m = this.mine();
    m.seenAt = Date.now();
    m.name = device.deviceName;
    m.platform = platform;
    this.persist();
  }

  applyRemote(quota: QuotaEntry[], devices: Record<string, DevicePrefs>) {
    const map = new Map(this.quota.map((q) => [q.id, q]));
    for (const r of quota) {
      const l = map.get(r.id);
      if (!l || r.updatedAt > l.updatedAt) map.set(r.id, r);
    }
    // forget tombstones older than 60 days
    const cutoff = Date.now() - 60 * 86400000;
    this.quota = [...map.values()].filter((q) => !(q.deleted && q.updatedAt < cutoff));
    for (const [id, d] of Object.entries(devices || {})) {
      const l = this.devices[id];
      if (!l || d.updatedAt > l.updatedAt) this.devices[id] = d;
    }
    this.persist();
  }
}

export const store = new Store();

// The starter list Bruno asked for. Details to be corrected by him; key values are never stored.
const STARTER: Partial<QuotaEntry>[] = [
  { name: 'football-data.org', usedBy: 'Bet Predictor', plan: 'Free tier', limits: '10 requests/min · 12 competitions', renewKind: 'renews', cost: 'Free', dashboard: 'https://www.football-data.org/client/home', notes: 'API token sent by email at sign-up.' },
  { name: 'Highlightly', usedBy: 'Bet Predictor', plan: 'Free (Basic)', limits: '', renewKind: 'renews', cost: 'Free', dashboard: 'https://highlightly.net/', notes: 'Football data and highlights API.' },
  { name: 'aisstream.io', usedBy: '', plan: 'Free', limits: 'One WebSocket stream per key', renewKind: 'renews', cost: 'Free', dashboard: 'https://aisstream.io/apikeys', notes: 'Live ship positions (AIS).' },
  { name: 'CARTO', usedBy: 'Drone Logbook (basemaps)', plan: 'Basemaps', limits: '', renewKind: 'renews', cost: '', dashboard: 'https://app.carto.com/', notes: '' },
  { name: 'OpenSky Network', usedBy: '', plan: 'Registered user', limits: '4,000 API credits/day', renewKind: 'renews', cost: 'Free', dashboard: 'https://opensky-network.org/my-opensky', notes: 'Anonymous use is limited to 400 credits/day.' },
  { name: 'Supabase', usedBy: '', plan: 'Free tier', limits: '500 MB database · 2 active projects', renewKind: 'pauses', cost: 'Free', dashboard: 'https://supabase.com/dashboard/projects', notes: 'Free projects pause after 7 days without activity — set the date to 7 days after the last use.' },
  { name: 'DJI developer (Open API key)', usedBy: 'Drone Logbook', plan: 'Developer app key', limits: '', renewKind: 'renews', cost: 'Free', dashboard: 'https://developer.dji.com/user/apps', notes: 'Used to decrypt flight records.' },
  { kind: 'hosting', name: 'Email and web hosting', usedBy: '', plan: '', limits: '', renewKind: 'renews', cost: '', dashboard: '', notes: 'Add the provider, plan and renewal date.' },
  { kind: 'domain', name: 'Domain renewal', usedBy: '', plan: '', limits: '', renewKind: 'expires', cost: '', dashboard: '', notes: 'One entry per domain: duplicate this one for each.' },
];
