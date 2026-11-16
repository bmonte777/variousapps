// Sync through a secret Gist (pattern from drone-logbook). Copied from the standalone ShiftClock:
// same files, same format, same per-record merge. Recomp Hub changes: the hub's token and Gist
// (Settings › Sync › Connect), messages in English or Portuguese, writes checked by
// src/lib/guard.ts, and a device with nothing of its own yet never writes (it only pulls).
// Files in the Gist:
//   shiftclock-sync.json     — roster days + shift types + synced settings, with timestamps (merged per record)
//   shiftclock-roster.json   — the roster in the documented, simple format for other apps (Kettle)
//   shiftclock.json          — who wrote last, when

import { store } from './data.svelte';
import { GitHubError, readGist, tokenProblem, writeGist } from './github';
import type { RosterDay, ShiftType } from './models.ts';
import { isOnline } from './platform';
import { L } from '../../../lib/tr.svelte';
import { local, normaliseSynced, replaceSynced, synced, type SyncedSettings } from './settings.svelte';

import { hasOwnData as hasOwn, planSync, ROSTER_FILE, SYNC_FILE } from './syncplan.ts';

export { ROSTER_FILE, SYNC_FILE };

export const syncState = $state({
  status: 'idle' as 'idle' | 'syncing' | 'ok' | 'error' | 'offline' | 'off',
  message: '',
  lastSync: Number(localStorage.getItem('sc.lastSync') || 0),
  lastPush: Number(localStorage.getItem('sc.lastPush') || 0),
});

/** True once this device holds something of its own: a roster day, an edited shift type or edited settings. */
export function hasOwnData(): boolean {
  return hasOwn(store.days, store.types, synced);
}

let running = false;
let again = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let settingsPushedAt = Number(localStorage.getItem('sc.settingsPushed') || 0);

export function canSync() {
  return !!(local.githubToken && local.gistId);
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
    syncState.message = L('Sync is off — tap Connect in Settings › Sync');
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
    syncState.message = L('Offline — changes are kept and sync later');
    return;
  }
  if (running) {
    again = true;
    return;
  }
  running = true;
  syncState.status = 'syncing';
  syncState.message = L('Syncing…');
  try {
    const files = await readGist();
    // the standalone ShiftClock's pull-then-push, as pure code (syncplan.ts), run on this device's data
    const plan = planSync(
      { days: $state.snapshot(store.days) as Record<string, RosterDay>, types: $state.snapshot(store.types) as ShiftType[], settings: $state.snapshot(synced) as SyncedSettings, dirty: store.dirty },
      files,
      { normalise: (x) => normaliseSynced(x as Partial<SyncedSettings>), device: local.deviceName },
    );
    // pull
    if (plan.changed) store.adoptMerged(plan.days, plan.types);
    if (plan.remoteSettings) replaceSynced(plan.remoteSettings as SyncedSettings);
    // push
    if (plan.writes) {
      await writeGist(plan.writes);
      store.dirty = false;
      syncState.lastPush = Date.now();
      localStorage.setItem('sc.lastPush', String(syncState.lastPush));
      settingsPushedAt = synced.updatedAt;
      localStorage.setItem('sc.settingsPushed', String(settingsPushedAt));
    }
    syncState.lastSync = Date.now();
    localStorage.setItem('sc.lastSync', String(syncState.lastSync));
    syncState.status = 'ok';
    syncState.message = L('Up to date');
  } catch (e) {
    syncState.status = 'error';
    syncState.message =
      e instanceof GitHubError
        ? e.status === 401
          ? L('GitHub rejected the token — check Settings › Sync')
          : e.status === 404
            ? L('Gist not found — tap Connect in Settings › Sync')
            : `GitHub: ${e.message}`
        : L('Sync stopped: {0}', (e as Error).message);
  } finally {
    running = false;
    if (again) {
      again = false;
      setTimeout(syncNow, 500);
    }
  }
}
