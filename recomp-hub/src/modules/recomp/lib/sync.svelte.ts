// Recomp ↔ the LucidField Gist (lucidfield-sync.json), the way LucidField's www/shared/sync.js
// syncs it: download, three-way merge of each key (base = what this device last synced), upload
// when the Gist differs, then check the Gist's history — if another device saved in the moment
// between our download and our upload, its version is merged back in and uploaded again.
// The decisions are pure code (syncplan.ts); this file only moves data. Recomp Hub merges only
// recomp-log-v1 and recomp7-shop and leaves every other key exactly as it was; every upload goes
// through src/lib/guard.ts.

import { GitHubError } from '../../../lib/github';
import { gistIdFor, lastVersion, readGist, writeGist } from '../../../lib/gistio';
import { isOnline } from '../../../lib/platform';
import { settings } from '../../../lib/settings.svelte';
import { L } from '../../../lib/tr.svelte';
import { recomp } from './store.svelte';
import { FILE, runRound, UnreadableFile } from './syncplan';

export const syncState = $state({
  status: 'idle' as 'idle' | 'syncing' | 'ok' | 'error' | 'offline' | 'off',
  message: '',
  lastSync: recomp.meta.last,
  lastPush: 0,
});

let running: Promise<void> | null = null;
let again = false;
let timer: ReturnType<typeof setTimeout> | null = null;

export function canSync() {
  return !!(settings.githubToken.trim() && gistIdFor('lucidfield'));
}

function device() {
  return settings.deviceName.trim() || 'Recomp Hub';
}

async function round(): Promise<void> {
  // a different LucidField Gist starts from an empty base, as Connect does in LucidField
  const gid = gistIdFor('lucidfield');
  if (recomp.meta.gistId !== gid) recomp.setMeta({ base: {}, gistId: gid });
  // the round itself is pure code (syncplan.ts › runRound), the same the tests run
  const { common, uploads } = await runRound(
    {
      read: async (sha) => {
        const files = await readGist('lucidfield', sha);
        return { text: files[FILE]?.content, version: lastVersion('lucidfield') };
      },
      write: (text, ctx) => writeGist('lucidfield', { [FILE]: text }, { ...ctx, shopCleared: recomp.meta.shopCleared }),
      local: () => recomp.raw(),
      apply: (next) => recomp.applyRemote(next),
    },
    { ...recomp.meta.base },
    { device: device() },
  );
  if (uploads) syncState.lastPush = Date.now();
  // the common version: the base for the next merge (a cleared list is done once the Gist has it)
  recomp.setMeta({ base: common, last: Date.now(), shopCleared: recomp.meta.shopCleared && common['recomp7-shop'] !== '{}' });
}

export async function syncNow(): Promise<void> {
  if (!canSync()) {
    syncState.status = 'off';
    syncState.message = L('Sync is off — tap Connect in Settings › Sync');
    return;
  }
  if (!isOnline()) {
    syncState.status = 'offline';
    syncState.message = L('Offline — changes are kept and sync later');
    return;
  }
  if (running) {
    again = true;
    return running;
  }
  syncState.status = 'syncing';
  syncState.message = L('Syncing…');
  running = (async () => {
    try {
      await round();
      syncState.lastSync = recomp.meta.last;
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
          : e instanceof UnreadableFile
            ? L('Sync stopped: {0}', L('lucidfield-sync.json could not be read — it is left as it is'))
            : L('Sync stopped: {0}', (e as Error).message);
    } finally {
      running = null;
      if (again) {
        again = false;
        setTimeout(() => void syncNow(), 500);
      }
    }
  })();
  return running;
}

/** sync.js: any save schedules a sync a few seconds later. */
export function scheduleSync(ms = 4000) {
  if (!settings.syncAuto && ms > 0) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void syncNow();
  }, ms);
}

let started = false;
/** sync.js's triggers: after every change, when the app comes back, every 2 minutes while open. */
export function startRecompSync() {
  if (started) return;
  started = true;
  recomp.onChange(() => scheduleSync(4000));
  window.addEventListener('online', () => scheduleSync(1000));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') scheduleSync(800);
  });
  setInterval(() => {
    if (document.visibilityState === 'visible' && settings.syncAuto) void syncNow();
  }, 120_000);
  if (canSync()) void syncNow();
  else syncState.status = 'off';
}
