// Sync through a secret Gist (pattern from drone-logbook).
// Files in the Gist:
//   shiftclock-sync.json     — roster days + shift types + synced settings, with timestamps (merged per record)
//   shiftclock-roster.json   — the roster in the documented, simple format for other apps (Kettle)
//   shiftclock.json          — who wrote last, when

import { store } from './data.svelte';
import { GitHubError, readGist, tokenProblem, writeGist } from './github';
import type { RosterDay, ShiftType } from './models.ts';
import { isOnline } from './platform';
import { buildRosterFile } from './rosterfile';
import { local, normaliseSynced, replaceSynced, synced, type SyncedSettings } from './settings.svelte';

export const SYNC_FILE = 'shiftclock-sync.json';
export const ROSTER_FILE = 'shiftclock-roster.json';

export const syncState = $state({
  status: 'idle' as 'idle' | 'syncing' | 'ok' | 'error' | 'offline' | 'off',
  message: '',
  lastSync: Number(localStorage.getItem('sc.lastSync') || 0),
});

let running = false;
let again = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let settingsPushedAt = Number(localStorage.getItem('sc.settingsPushed') || 0);

export function canSync() {
  return !!(local.githubToken && local.gistId);
}

interface SyncDoc {
  v: 1;
  days: RosterDay[];
  types: ShiftType[];
  settings: SyncedSettings;
}

/** Queue a sync a few seconds after a change. */
export function syncSoon(delay = 4000) {
  if (!canSync() || !local.syncAuto) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => syncNow(), delay);
}

export async function syncNow(): Promise<void> {
  if (!canSync()) {
    syncState.status = 'off';
    syncState.message = 'Sync is off — add a token and Gist ID in Settings › Sync';
    return;
  }
  const prob = tokenProblem();
  if (prob) {
    syncState.status = 'error';
    syncState.message = prob;
    return;
  }
  if (!isOnline()) {
    syncState.status = 'offline';
    syncState.message = 'Offline — changes are kept and sync later';
    return;
  }
  if (running) {
    again = true;
    return;
  }
  running = true;
  syncState.status = 'syncing';
  syncState.message = 'Syncing…';
  try {
    const files = await readGist();
    let remote: SyncDoc | null = null;
    try {
      remote = files[SYNC_FILE]?.content ? (JSON.parse(files[SYNC_FILE].content!) as SyncDoc) : null;
    } catch {
      remote = null;
    }
    // pull
    if (remote) {
      store.applyRemote(remote.days || [], remote.types || []);
      const rs = normaliseSynced(remote.settings);
      if (rs.updatedAt > synced.updatedAt) replaceSynced(rs);
    }
    // push when anything here is newer or missing there
    const rDays = new Map((remote?.days || []).map((d) => [d.date, d.updatedAt]));
    const rTypes = new Map((remote?.types || []).map((t) => [t.id, t.updatedAt]));
    const localDays = Object.values(store.days);
    const needDays = localDays.some((d) => (rDays.get(d.date) ?? -1) < d.updatedAt) || rDays.size !== localDays.length;
    const needTypes = store.types.some((t) => (rTypes.get(t.id) ?? -1) < t.updatedAt) || rTypes.size !== store.types.length;
    const needSettings = !remote || synced.updatedAt > (remote.settings?.updatedAt || 0);
    const needRoster = !files[ROSTER_FILE] || store.dirty;
    if (needDays || needTypes || needSettings || needRoster) {
      const doc: SyncDoc = { v: 1, days: $state.snapshot(localDays) as RosterDay[], types: $state.snapshot(store.types) as ShiftType[], settings: $state.snapshot(synced) as SyncedSettings };
      const roster = buildRosterFile(store.input(), store.types);
      await writeGist({
        [SYNC_FILE]: JSON.stringify(doc),
        [ROSTER_FILE]: JSON.stringify(roster, null, 1),
        'shiftclock.json': JSON.stringify({ app: 'ShiftClock', v: 1, updated: new Date().toISOString(), device: local.deviceName || undefined }, null, 1),
      });
      store.dirty = false;
      settingsPushedAt = synced.updatedAt;
      localStorage.setItem('sc.settingsPushed', String(settingsPushedAt));
    }
    syncState.lastSync = Date.now();
    localStorage.setItem('sc.lastSync', String(syncState.lastSync));
    syncState.status = 'ok';
    syncState.message = 'Up to date';
  } catch (e) {
    syncState.status = 'error';
    syncState.message =
      e instanceof GitHubError
        ? e.status === 401
          ? 'GitHub rejected the token — check Settings › Sync'
          : e.status === 404
            ? 'Gist not found — check Settings › Sync'
            : `GitHub: ${e.message}`
        : `Sync failed: ${(e as Error).message}`;
  } finally {
    running = false;
    if (again) {
      again = false;
      setTimeout(syncNow, 500);
    }
  }
}
