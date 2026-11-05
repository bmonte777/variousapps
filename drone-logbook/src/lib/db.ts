import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { AnyItem } from './models';

export interface PendingLog {
  hash: string;
  fileName: string;
  bytes: Uint8Array;
  addedAt: number;
  reason: 'needs-key' | 'offline' | 'error';
  message: string;
  version?: number;
}

export interface OutboxEntry {
  path: string;
  op: 'put' | 'delete';
  at: number;
  tries: number;
}

interface Schema extends DBSchema {
  items: { key: string; value: AnyItem & { _dirty?: 1 }; indexes: { kind: string } };
  blobs: { key: string; value: { path: string; blob: Blob; at: number } };
  pending: { key: string; value: PendingLog };
  keychains: { key: string; value: { hash: string; keychains: unknown; at: number } };
  meta: { key: string; value: { key: string; value: unknown } };
  outbox: { key: string; value: OutboxEntry };
}

let dbp: Promise<IDBPDatabase<Schema>> | null = null;

export function db() {
  return (dbp ||= openDB<Schema>('drone-logbook', 1, {
    upgrade(d) {
      const items = d.createObjectStore('items', { keyPath: 'id' });
      items.createIndex('kind', 'kind');
      d.createObjectStore('blobs', { keyPath: 'path' });
      d.createObjectStore('pending', { keyPath: 'hash' });
      d.createObjectStore('keychains', { keyPath: 'hash' });
      d.createObjectStore('meta', { keyPath: 'key' });
      d.createObjectStore('outbox', { keyPath: 'path' });
    },
  }));
}

export async function allItems() {
  return (await db()).getAll('items');
}
export async function putItems(items: (AnyItem & { _dirty?: 1 })[]) {
  const tx = (await db()).transaction('items', 'readwrite');
  for (const it of items) tx.store.put(it);
  await tx.done;
}
export async function deleteItems(ids: string[]) {
  const tx = (await db()).transaction('items', 'readwrite');
  for (const id of ids) tx.store.delete(id);
  await tx.done;
}

export async function putBlob(path: string, blob: Blob) {
  await (await db()).put('blobs', { path, blob, at: Date.now() });
}
export async function getBlob(path: string): Promise<Blob | null> {
  return (await (await db()).get('blobs', path))?.blob || null;
}
export async function delBlob(path: string) {
  await (await db()).delete('blobs', path);
}
export async function allBlobPaths(): Promise<string[]> {
  return (await (await db()).getAllKeys('blobs')) as string[];
}

export async function putPending(p: PendingLog) {
  await (await db()).put('pending', p);
}
export async function allPending() {
  return (await db()).getAll('pending');
}
export async function delPending(hash: string) {
  await (await db()).delete('pending', hash);
}
export async function hasPending(hash: string) {
  return !!(await (await db()).getKey('pending', hash));
}

export async function putKeychains(hash: string, keychains: unknown) {
  await (await db()).put('keychains', { hash, keychains, at: Date.now() });
}
export async function getKeychains(hash: string) {
  return (await (await db()).get('keychains', hash))?.keychains ?? null;
}

export async function setMeta(key: string, value: unknown) {
  await (await db()).put('meta', { key, value });
}
export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await (await db()).get('meta', key))?.value as T | undefined;
}

export async function queueOutbox(path: string, op: 'put' | 'delete') {
  await (await db()).put('outbox', { path, op, at: Date.now(), tries: 0 });
}
export async function outboxAll() {
  return (await db()).getAll('outbox');
}
export async function outboxDone(path: string) {
  await (await db()).delete('outbox', path);
}
export async function outboxBump(path: string) {
  const d = await db();
  const e = await d.get('outbox', path);
  if (e) await d.put('outbox', { ...e, tries: e.tries + 1 });
}

export async function wipeAll() {
  const d = await db();
  for (const s of ['items', 'blobs', 'pending', 'keychains', 'meta', 'outbox'] as const) await d.clear(s);
}
