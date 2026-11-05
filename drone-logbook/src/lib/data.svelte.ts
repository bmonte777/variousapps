import { gunzipSync, gzipSync, strFromU8, strToU8 } from 'fflate';
import { allItems, deleteItems, getBlob, putBlob, putItems } from './db';
import type { Aircraft, AnyItem, Battery, CheckRun, Checklist, Flight, Gear, Kind, Media, Reminder, Site, TagDef, Track } from './models';
import { uid } from './models';

type Stored = AnyItem & { _dirty?: 1 };

class DataStore {
  items: Stored[] = $state([]);
  loaded = $state(false);
  private listeners = new Set<() => void>();

  flights = $derived((this.items.filter((i) => i.kind === 'flight' && !i.deleted) as Flight[]).sort((a, b) => b.startTime - a.startTime));
  batteries = $derived(this.items.filter((i) => i.kind === 'battery' && !i.deleted) as Battery[]);
  aircraft = $derived(this.items.filter((i) => i.kind === 'aircraft' && !i.deleted) as Aircraft[]);
  gear = $derived((this.items.filter((i) => i.kind === 'gear' && !i.deleted) as Gear[]).sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name)));
  reminders = $derived(this.items.filter((i) => i.kind === 'reminder' && !i.deleted) as Reminder[]);
  checklists = $derived(this.items.filter((i) => i.kind === 'checklist' && !i.deleted) as Checklist[]);
  checkruns = $derived((this.items.filter((i) => i.kind === 'checkrun' && !i.deleted) as CheckRun[]).sort((a, b) => b.startedAt - a.startedAt));
  media = $derived(this.items.filter((i) => i.kind === 'media' && !i.deleted) as Media[]);
  sites = $derived(this.items.filter((i) => i.kind === 'site' && !i.deleted) as Site[]);
  tags = $derived(this.items.filter((i) => i.kind === 'tag' && !i.deleted) as TagDef[]);

  async load() {
    this.items = await allItems();
    this.loaded = true;
  }

  raw(): Stored[] {
    return $state.snapshot(this.items) as Stored[];
  }

  get<T extends AnyItem>(id: string | undefined): T | undefined {
    if (!id) return undefined;
    return this.items.find((i) => i.id === id && !i.deleted) as T | undefined;
  }

  byHash(hash: string): Flight | undefined {
    return this.items.find((i) => i.kind === 'flight' && (i as Flight).hash === hash) as Flight | undefined;
  }

  onChange(fn: () => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit() {
    for (const fn of this.listeners) fn();
  }

  /** Save (create or update) — stamps updatedAt and marks for sync. */
  async save<T extends AnyItem>(item: T): Promise<T> {
    return (await this.saveMany([item]))[0];
  }

  async saveMany<T extends AnyItem>(list: T[]): Promise<T[]> {
    const now = Date.now();
    const out: Stored[] = list.map((it) => {
      const plain = JSON.parse(JSON.stringify(it)) as Stored;
      plain.createdAt ||= now;
      plain.updatedAt = Math.max(now, (plain.updatedAt || 0) + 1);
      plain._dirty = 1;
      return plain;
    });
    await putItems(out);
    const map = new Map(this.items.map((i, idx) => [i.id, idx]));
    const next = [...this.items];
    for (const it of out) {
      const idx = map.get(it.id);
      if (idx == null) next.push(it);
      else next[idx] = it;
    }
    this.items = next;
    this.emit();
    return out as unknown as T[];
  }

  async remove(id: string) {
    const it = this.items.find((i) => i.id === id);
    if (!it) return;
    await this.save({ ...(JSON.parse(JSON.stringify(it)) as AnyItem), deleted: true });
  }

  /** Items arriving from sync: keep their timestamps, do not mark dirty. */
  async applyRemote(list: AnyItem[]) {
    if (!list.length) return;
    await putItems(list);
    const map = new Map(this.items.map((i, idx) => [i.id, idx]));
    const next = [...this.items];
    for (const it of list) {
      const idx = map.get(it.id);
      if (idx == null) next.push(it);
      else next[idx] = it;
    }
    this.items = next;
  }

  async clearDirty(ids: string[]) {
    if (!ids.length) return;
    const set = new Set(ids);
    const changed: Stored[] = [];
    this.items = this.items.map((i) => {
      if (set.has(i.id) && i._dirty) {
        const { _dirty, ...rest } = i;
        void _dirty;
        changed.push(rest as Stored);
        return rest as Stored;
      }
      return i;
    });
    await putItems(changed);
  }

  /** Tombstones older than 60 days are removed for good. */
  async purgeTombstones() {
    const cut = Date.now() - 60 * 86400000;
    const dead = this.items.filter((i) => i.deleted && i.updatedAt < cut && !i._dirty).map((i) => i.id);
    if (!dead.length) return;
    await deleteItems(dead);
    const set = new Set(dead);
    this.items = this.items.filter((i) => !set.has(i.id));
  }

  // ---------- helpers that create items ----------
  newItem<K extends Kind>(kind: K, extra: Record<string, unknown>): AnyItem {
    return { id: uid(kind.slice(0, 2) + '_'), kind, createdAt: 0, updatedAt: 0, ...extra } as AnyItem;
  }

  mediaFor(flightId: string): Media[] {
    return this.media.filter((m) => m.flightId === flightId).sort((a, b) => a.takenAt - b.takenAt);
  }

  batteryBySn(sn: string): Battery | undefined {
    return this.batteries.find((b) => b.sn === sn);
  }
  aircraftBySn(sn: string): Aircraft | undefined {
    return this.aircraft.find((a) => a.sn === sn);
  }
  tagColor(name: string): string {
    return this.tags.find((t) => t.name.toLowerCase() === name.toLowerCase())?.color || '';
  }
}

export const data = new DataStore();

// ---------------- Tracks ----------------
const trackCache = new Map<string, Track>();

export function encodeTrack(t: Track): Blob {
  return new Blob([gzipSync(strToU8(JSON.stringify(t)), { level: 6 }) as BlobPart], { type: 'application/gzip' });
}

export async function decodeTrackBlob(b: Blob): Promise<Track> {
  const u = new Uint8Array(await b.arrayBuffer());
  const raw = u[0] === 0x1f && u[1] === 0x8b ? gunzipSync(u) : u;
  return JSON.parse(strFromU8(raw)) as Track;
}

export async function storeTrack(path: string, t: Track) {
  trackCache.set(path, t);
  await putBlob(path, encodeTrack(t));
}

export async function loadTrack(f: Flight): Promise<Track | null> {
  const hit = trackCache.get(f.trackPath);
  if (hit) return hit;
  let b = await getBlob(f.trackPath);
  if (!b) {
    const { fetchRemoteBlob } = await import('./sync.svelte');
    b = await fetchRemoteBlob(f.trackPath);
  }
  if (!b) return null;
  const t = await decodeTrackBlob(b);
  trackCache.set(f.trackPath, t);
  if (trackCache.size > 40) trackCache.delete(trackCache.keys().next().value as string);
  return t;
}
