import { openDB, type IDBPDatabase } from 'idb';

// One IndexedDB database. Every store is keyed by `id` (ReportMeta by `jobId`).
export const STORES = ['jobs', 'permissions', 'runs', 'flights', 'batteries', 'readings', 'photos', 'findings', 'reports', 'queue'] as const;
export type StoreName = (typeof STORES)[number];

let dbp: Promise<IDBPDatabase> | null = null;

export function db(): Promise<IDBPDatabase> {
  if (!dbp) {
    dbp = openDB('spanlume-ops', 1, {
      upgrade(d) {
        for (const s of STORES) {
          if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: s === 'reports' ? 'jobId' : 'id' });
        }
        if (!d.objectStoreNames.contains('blobs')) d.createObjectStore('blobs');
      },
    });
  }
  return dbp;
}

export async function all<T>(store: StoreName): Promise<T[]> {
  return (await db()).getAll(store) as Promise<T[]>;
}

export async function put<T>(store: StoreName, value: T): Promise<void> {
  await (await db()).put(store, $snapshot(value));
}

export async function del(store: StoreName, key: string): Promise<void> {
  await (await db()).delete(store, key);
}

export async function putBlob(id: string, blob: Blob): Promise<void> {
  await (await db()).put('blobs', blob, id);
}

export async function getBlob(id: string): Promise<Blob | undefined> {
  return (await db()).get('blobs', id) as Promise<Blob | undefined>;
}

export async function delBlob(id: string): Promise<void> {
  await (await db()).delete('blobs', id);
}

/** Svelte state proxies cannot be structured-cloned; store plain copies. */
function $snapshot<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

/** Whole-database backup as one JSON (blobs as data URLs). */
export async function exportAll(): Promise<string> {
  const d = await db();
  const out: Record<string, unknown> = { app: 'spanlume-ops', v: 1, at: new Date().toISOString() };
  for (const s of STORES) out[s] = await d.getAll(s);
  const keys = (await d.getAllKeys('blobs')) as string[];
  const blobs: Record<string, string> = {};
  for (const k of keys) {
    const b = (await d.get('blobs', k)) as Blob;
    blobs[k] = await new Promise<string>((res) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result));
      r.readAsDataURL(b);
    });
  }
  out.blobs = blobs;
  return JSON.stringify(out);
}

export async function importAll(json: string): Promise<void> {
  const data = JSON.parse(json) as Record<string, unknown>;
  if (data.app !== 'spanlume-ops') throw new Error('This file is not a Spanlume Ops backup');
  const d = await db();
  for (const s of STORES) {
    const rows = (data[s] as unknown[]) || [];
    const tx = d.transaction(s, 'readwrite');
    await tx.store.clear();
    for (const r of rows) await tx.store.put(r);
    await tx.done;
  }
  const blobs = (data.blobs as Record<string, string>) || {};
  const tx = d.transaction('blobs', 'readwrite');
  await tx.store.clear();
  for (const [k, url] of Object.entries(blobs)) await tx.store.put(await (await fetch(url)).blob(), k);
  await tx.done;
}
