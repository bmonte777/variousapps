// Saved walks and rides, on this device only (IndexedDB "recomphub-track"): the list in one store,
// the route points in another, so opening the list never loads every route.

import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Activity } from './activity';
import type { Pt } from './geo';

interface Schema extends DBSchema {
  acts: { key: string; value: Activity };
  routes: { key: string; value: { id: string; pts: Pt[] } };
}

let dbp: Promise<IDBPDatabase<Schema>> | null = null;

function db() {
  return (dbp ||= openDB<Schema>('recomphub-track', 1, {
    upgrade(d) {
      d.createObjectStore('acts', { keyPath: 'id' });
      d.createObjectStore('routes', { keyPath: 'id' });
    },
  }));
}

export async function allActs(): Promise<Activity[]> {
  return (await (await db()).getAll('acts')).sort((a, b) => b.startedAt - a.startedAt);
}
export async function putAct(a: Activity, pts?: Pt[]) {
  const tx = (await db()).transaction(['acts', 'routes'], 'readwrite');
  tx.objectStore('acts').put(a);
  if (pts) tx.objectStore('routes').put({ id: a.id, pts });
  await tx.done;
}
export async function getRoute(id: string): Promise<Pt[]> {
  return (await (await db()).get('routes', id))?.pts ?? [];
}
export async function deleteAct(id: string) {
  const tx = (await db()).transaction(['acts', 'routes'], 'readwrite');
  tx.objectStore('acts').delete(id);
  tx.objectStore('routes').delete(id);
  await tx.done;
}
