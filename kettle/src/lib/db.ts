import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { AnyItem } from './models';

interface Schema extends DBSchema {
  items: { key: string; value: AnyItem & { _dirty?: 1 }; indexes: { kind: string } };
  meta: { key: string; value: { key: string; value: unknown } };
}

let dbp: Promise<IDBPDatabase<Schema>> | null = null;

export function db() {
  return (dbp ||= openDB<Schema>('kettle', 1, {
    upgrade(d) {
      const items = d.createObjectStore('items', { keyPath: 'id' });
      items.createIndex('kind', 'kind');
      d.createObjectStore('meta', { keyPath: 'key' });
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
export async function setMeta(key: string, value: unknown) {
  await (await db()).put('meta', { key, value });
}
export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await (await db()).get('meta', key))?.value as T | undefined;
}
export async function wipeAll() {
  const d = await db();
  await d.clear('items');
  await d.clear('meta');
}
