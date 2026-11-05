// Sync between Bruno's four devices through one secret Gist (hangar.json), like Drone Logbook.
// Synced: Quota entries, each device's pins and hidden apps, shared settings.
// Never synced: the GitHub token (each device keeps its own in secure storage).

import { GitHubError } from './core/github';
import { isOnline, platform } from './platform';
import { device, onSharedChange, patchDevice, saveShared, shared, type SharedSettings } from './settings.svelte';
import { store, type DevicePrefs, type QuotaEntry } from './store.svelte';
import { auth, ghAccount as gh } from './token.svelte';

const FILE = 'hangar.json';

interface SyncDoc {
  app: 'Hangar';
  v: 1;
  updated: string;
  settings: SharedSettings;
  quota: QuotaEntry[];
  devices: Record<string, DevicePrefs>;
}

export const syncState = $state({
  status: 'off' as 'idle' | 'syncing' | 'ok' | 'error' | 'offline' | 'off',
  message: 'Sync starts once a token is saved',
  lastSync: 0,
});

let running = false;
let again = false;
let timer: ReturnType<typeof setTimeout> | null = null;

export function canSync() {
  return auth.hasToken && !!device.gistId;
}

/** Looks for an existing Hangar Gist on the account; creates a secret one if asked. */
export async function findOrCreateGist(create: boolean): Promise<string | null> {
  const g = gh();
  const gists = await g.all<{ id: string; files: Record<string, unknown>; description: string | null }>('/gists', undefined, 5);
  const found = gists.find((x) => x.files && FILE in x.files);
  if (found) {
    patchDevice({ gistId: found.id });
    return found.id;
  }
  if (!create) return null;
  const doc = buildDoc();
  const res = await g.json<{ id: string }>('/gists', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ public: false, description: 'Hangar sync (secret) — Quota, pins and settings', files: { [FILE]: { content: JSON.stringify(doc, null, 1) } } }),
  });
  patchDevice({ gistId: res.id });
  return res.id;
}

function buildDoc(): SyncDoc {
  store.touchDevice();
  return {
    app: 'Hangar',
    v: 1,
    updated: new Date().toISOString(),
    settings: $state.snapshot(shared) as SharedSettings,
    quota: $state.snapshot(store.quota) as QuotaEntry[],
    devices: $state.snapshot(store.devices) as Record<string, DevicePrefs>,
  };
}

export async function syncNow(): Promise<void> {
  if (!canSync()) {
    syncState.status = 'off';
    syncState.message = auth.hasToken ? 'Sync is off — set it up in Settings › Sync' : 'Sync starts once a token is saved';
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
    const g = gh();
    const gist = await g.json<{ files: Record<string, { content?: string; truncated?: boolean; raw_url?: string }> }>(`/gists/${device.gistId.trim()}`);
    const f = gist.files?.[FILE];
    let text = f?.content || '';
    if (f?.truncated && f.raw_url) text = (await g.request(f.raw_url)).text;
    if (text) {
      const remote = JSON.parse(text) as SyncDoc;
      if (remote.settings && (remote.settings.updatedAt || 0) > (shared.updatedAt || 0)) {
        Object.assign(shared, remote.settings);
        saveShared(false);
      }
      store.applyRemote(remote.quota || [], remote.devices || {});
    }
    const doc = buildDoc();
    await g.json(`/gists/${device.gistId.trim()}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ files: { [FILE]: { content: JSON.stringify(doc, null, 1) } } }),
    });
    syncState.lastSync = Date.now();
    syncState.status = 'ok';
    syncState.message = 'Up to date';
  } catch (e) {
    syncState.status = 'error';
    syncState.message =
      e instanceof GitHubError
        ? e.status === 401
          ? 'GitHub turned the token down — check Settings › GitHub'
          : e.status === 404
            ? 'Sync Gist not found, or the token lacks the extra classic token with “gist” ticked (Settings › GitHub)'
            : e.status === 403
              ? 'The token lacks the extra classic token with “gist” ticked (Settings › GitHub)'
              : `GitHub: ${e.message}`
        : `Sync failed: ${(e as Error).message}`;
  } finally {
    running = false;
    if (again) {
      again = false;
      setTimeout(syncNow, 600);
    }
  }
}

export function scheduleSync(ms = 3000) {
  if (!device.syncAuto) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    syncNow();
  }, ms);
}

export function startSync() {
  store.onChange(() => scheduleSync(4000));
  onSharedChange(() => scheduleSync(2500));
  window.addEventListener('online', () => scheduleSync(1000));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') scheduleSync(800);
  });
  setInterval(() => {
    if (document.visibilityState === 'visible' && device.syncAuto) syncNow();
  }, 5 * 60 * 1000);
  if (canSync()) syncNow();
  else {
    syncState.status = 'off';
    syncState.message = auth.hasToken ? 'Sync is off — set it up in Settings › Sync' : 'Sync starts once a token is saved';
  }
  void platform;
}
