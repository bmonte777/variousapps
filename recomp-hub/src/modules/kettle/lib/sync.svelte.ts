// Sync through a secret Gist, like Drone Logbook: one JSON file per kind of item
// (equipment, custom exercises, templates, programmes, sessions, body log, plans, walks).
// Newest change of each item wins; deletions travel as tombstones.
// Copied from the standalone Kettle: same files, same format, same merge. Recomp Hub changes: the
// hub's token and Gist (Settings › Sync › Connect), messages in English or Portuguese, and every
// write checked by src/lib/guard.ts.

import { data } from './data.svelte';
import { getMeta, setMeta } from './db';
import { GitHubError, readGist, tokenProblem, writeGist } from './github';
import type { AnyItem, Kind } from './models';
import { pull, push as planPush } from './syncplan.ts';
import { isOnline } from './platform';
import { L } from '../../../lib/tr.svelte';
import { settings } from './settings.svelte';

export const syncState = $state({
  status: 'idle' as 'idle' | 'syncing' | 'ok' | 'error' | 'offline' | 'off',
  message: '',
  lastSync: 0,
  lastPush: 0,
});

let running = false;
let again = false;
let debounce: ReturnType<typeof setTimeout> | null = null;

export function canSync() {
  return !!(settings.githubToken && settings.gistId);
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
    const remote = await pullAndMerge();
    await push(remote);
    await data.purgeTombstones();
    syncState.lastSync = Date.now();
    await setMeta('lastSync', syncState.lastSync);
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

async function pullAndMerge(): Promise<Map<Kind, Map<string, AnyItem>>> {
  const files = await readGist();
  // the standalone Kettle's merge, as pure code (syncplan.ts)
  const { toApply, remote } = pull(data.raw(), files);
  await data.applyRemote(toApply);
  return remote;
}

async function push(remote: Map<Kind, Map<string, AnyItem>>) {
  const { writes, cleared } = planPush(data.raw(), remote, { device: settings.deviceName });
  if (writes) {
    await writeGist(writes);
    syncState.lastPush = Date.now();
  }
  await data.clearDirty(cleared);
}

export function scheduleSync(ms = 4000) {
  if (!settings.syncAuto && ms > 0) return;
  if (debounce) clearTimeout(debounce);
  debounce = setTimeout(() => {
    debounce = null;
    syncNow();
  }, ms);
}

export async function startSync(onVisible: () => void) {
  syncState.lastSync = (await getMeta<number>('lastSync')) || 0;
  data.onChange(() => scheduleSync(5000));
  window.addEventListener('online', () => scheduleSync(1000));
  window.addEventListener('offline', () => {
    syncState.status = 'offline';
    syncState.message = L('Offline — changes are kept and sync later');
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      scheduleSync(800);
      onVisible();
    }
  });
  setInterval(() => {
    if (document.visibilityState === 'visible' && settings.syncAuto) syncNow();
  }, 4 * 60 * 1000);
  if (canSync()) syncNow();
  else syncState.status = 'off';
}
