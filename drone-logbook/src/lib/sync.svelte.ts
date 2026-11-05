import { data } from './data.svelte';
import { getBlob, getMeta, outboxAll, outboxBump, outboxDone, putBlob, queueOutbox, setMeta } from './db';
import { deleteRepoFile, getRepoFile, GitHubError, putRepoFile, readGist, tokenProblem, writeGist } from './github';
import { SYNC_FILES, type AnyItem, type Kind } from './models';
import { isOnline } from './platform';
import { settings } from './settings.svelte';

type Stored = AnyItem & { _dirty?: 1 };

export const syncState = $state({
  status: 'idle' as 'idle' | 'syncing' | 'ok' | 'error' | 'offline' | 'off',
  message: '',
  lastSync: 0,
  pendingUploads: 0,
});

let running = false;
let again = false;
let debounce: ReturnType<typeof setTimeout> | null = null;

export function canSync() {
  return !!(settings.githubToken && settings.gistId);
}

function strip(it: Stored): AnyItem {
  const { _dirty, ...rest } = it;
  void _dirty;
  return rest as AnyItem;
}

function parseFile(content: string | undefined): AnyItem[] {
  if (!content) return [];
  try {
    const j = JSON.parse(content);
    return Array.isArray(j) ? j : Array.isArray(j.items) ? j.items : [];
  } catch {
    return [];
  }
}

export async function syncNow(): Promise<void> {
  if (!canSync()) {
    syncState.status = 'off';
    syncState.message = 'Sync is off — add a token and Gist ID in Settings → Sync';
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
    const remote = await pullAndMerge();
    await push(remote);
    if (settings.dataRepo) await processOutbox();
    await data.purgeTombstones();
    syncState.lastSync = Date.now();
    await setMeta('lastSync', syncState.lastSync);
    syncState.status = 'ok';
    syncState.message = 'Up to date';
  } catch (e) {
    syncState.status = 'error';
    syncState.message =
      e instanceof GitHubError
        ? e.status === 401
          ? 'GitHub rejected the token — check Settings → Sync'
          : e.status === 404
            ? 'Gist or data repo not found — check Settings → Sync'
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

async function pullAndMerge(): Promise<Map<Kind, Map<string, AnyItem>>> {
  const files = await readGist();
  const byKind = new Map<Kind, Map<string, AnyItem>>();
  const toApply: AnyItem[] = [];
  const local = new Map(data.raw().map((i) => [i.id, i]));
  for (const kind of Object.keys(SYNC_FILES) as Kind[]) {
    const m = new Map<string, AnyItem>();
    for (const r of parseFile(files[SYNC_FILES[kind]]?.content)) {
      if (!r?.id) continue;
      m.set(r.id, r);
      const l = local.get(r.id);
      if (!l || r.updatedAt > l.updatedAt) toApply.push(r);
    }
    byKind.set(kind, m);
  }
  await data.applyRemote(toApply);
  return byKind;
}

async function push(remote: Map<Kind, Map<string, AnyItem>>) {
  const local = data.raw();
  const out: Record<string, string> = {};
  const cleared: string[] = [];
  for (const kind of Object.keys(SYNC_FILES) as Kind[]) {
    const mine = local.filter((i) => i.kind === kind);
    const theirs = remote.get(kind) || new Map();
    let changed = theirs.size !== mine.length;
    for (const it of mine) {
      const r = theirs.get(it.id);
      if (!r || it.updatedAt > r.updatedAt || it._dirty) changed = true;
    }
    if (changed) {
      out[SYNC_FILES[kind]] = JSON.stringify({ v: 1, kind, items: mine.map(strip) });
      for (const it of mine) if (it._dirty) cleared.push(it.id);
    }
  }
  if (Object.keys(out).length) {
    out['drone-logbook.json'] = JSON.stringify({ app: 'Drone Logbook', v: 1, updated: new Date().toISOString(), device: settings.deviceName || undefined }, null, 1);
    await writeGist(out);
  }
  await data.clearDirty(cleared);
}

// ---------------- large files: data repo ----------------
export async function queueBlobUpload(path: string) {
  await queueOutbox(path, 'put');
}
export async function queueBlobDelete(path: string) {
  await queueOutbox(path, 'delete');
}

const inflight = new Map<string, Promise<Blob | null>>();
export function fetchRemoteBlob(path: string): Promise<Blob | null> {
  const ex = inflight.get(path);
  if (ex) return ex;
  const p = (async () => {
    const local = await getBlob(path);
    if (local) return local;
    if (!canSync() || !settings.dataRepo || !isOnline()) return null;
    try {
      const b = await getRepoFile(path);
      await putBlob(path, b);
      return b;
    } catch {
      return null;
    }
  })();
  inflight.set(path, p);
  p.finally(() => setTimeout(() => inflight.delete(path), 100));
  return p;
}

async function processOutbox() {
  const items = (await outboxAll()).sort((a, b) => a.at - b.at);
  syncState.pendingUploads = items.length;
  for (const it of items) {
    try {
      if (it.op === 'put') {
        const blob = await getBlob(it.path);
        if (blob) await putRepoFile(it.path, blob);
      } else await deleteRepoFile(it.path);
      await outboxDone(it.path);
    } catch (e) {
      await outboxBump(it.path);
      if (it.tries > 8) await outboxDone(it.path);
      if (e instanceof GitHubError && (e.status === 401 || e.status === 404)) throw e;
    }
    syncState.pendingUploads = Math.max(0, syncState.pendingUploads - 1);
  }
}

export function scheduleSync(ms = 4000) {
  if (!settings.syncAuto && ms > 0) return;
  if (debounce) clearTimeout(debounce);
  debounce = setTimeout(() => {
    debounce = null;
    syncNow();
  }, ms);
}

export async function startSync(onOnline: () => void) {
  syncState.lastSync = (await getMeta<number>('lastSync')) || 0;
  syncState.pendingUploads = (await outboxAll()).length;
  data.onChange(() => scheduleSync(5000));
  window.addEventListener('online', () => {
    scheduleSync(1000);
    onOnline();
  });
  window.addEventListener('offline', () => {
    syncState.status = 'offline';
    syncState.message = 'Offline — changes are kept and sync later';
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      scheduleSync(800);
      onOnline();
    }
  });
  setInterval(() => {
    if (document.visibilityState === 'visible' && settings.syncAuto) syncNow();
  }, 4 * 60 * 1000);
  if (canSync()) syncNow();
  else syncState.status = 'off';
}
