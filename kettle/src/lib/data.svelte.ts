import { allItems, deleteItems, putItems } from './db';
import { BUILTIN } from './exercises';
import type { AnyItem, BodyEntry, CustomExercise, EquipmentSet, Exercise, Kind, PlanEntry, Programme, SessionLog, Template, WalkLog } from './models';
import { emptyEquipment, uid } from './models';
import type { HistoryEntry } from './progression';

type Stored = AnyItem & { _dirty?: 1 };

const live = <T extends AnyItem>(items: Stored[], kind: Kind) => items.filter((i) => i.kind === kind && !i.deleted) as unknown as T[];

function customToExercise(c: CustomExercise): Exercise {
  const { kind, createdAt, updatedAt, deleted, ...rest } = c;
  void kind;
  void createdAt;
  void updatedAt;
  void deleted;
  return { ...rest, custom: true } as Exercise;
}

class DataStore {
  items: Stored[] = $state([]);
  loaded = $state(false);
  private listeners = new Set<() => void>();

  equipment: EquipmentSet = $derived((this.items.find((i) => i.kind === 'equipment' && !i.deleted) as EquipmentSet | undefined) ?? emptyEquipment());
  custom = $derived(live<CustomExercise>(this.items, 'exercise'));
  library: Exercise[] = $derived([...BUILTIN, ...this.custom.map(customToExercise)]);
  libById = $derived(new Map(this.library.map((e) => [e.id, e])));
  templates = $derived(live<Template>(this.items, 'template').sort((a, b) => b.updatedAt - a.updatedAt));
  programmes = $derived(live<Programme>(this.items, 'programme').sort((a, b) => Number(b.active) - Number(a.active) || b.updatedAt - a.updatedAt));
  sessions = $derived(live<SessionLog>(this.items, 'session').sort((a, b) => b.startedAt - a.startedAt));
  body = $derived(live<BodyEntry>(this.items, 'body').sort((a, b) => (a.date < b.date ? 1 : -1)));
  plans = $derived(live<PlanEntry>(this.items, 'plan').sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1)));
  walks = $derived(live<WalkLog>(this.items, 'walk').sort((a, b) => (a.date < b.date ? 1 : -1)));
  activeProgramme = $derived(this.programmes.find((p) => p.active));

  /** Every logged exercise entry, newest first, by exercise id — the input to progression. */
  history: Map<string, HistoryEntry[]> = $derived.by(() => {
    const m = new Map<string, HistoryEntry[]>();
    for (const s of this.sessions)
      for (const e of s.entries) {
        if (!m.has(e.exId)) m.set(e.exId, []);
        m.get(e.exId)!.push({ at: s.startedAt, entry: e });
      }
    return m;
  });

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

  onChange(fn: () => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit() {
    for (const fn of this.listeners) fn();
  }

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

  async removeMany(ids: string[]) {
    const list = this.items.filter((i) => ids.includes(i.id)).map((i) => ({ ...(JSON.parse(JSON.stringify(i)) as AnyItem), deleted: true }));
    if (list.length) await this.saveMany(list);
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
    this.emit();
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
    // plain copies for IndexedDB: the items are Svelte state, and a state proxy inside an item (a
    // session's entries, the equipment's lists) cannot be stored ("could not be cloned")
    await putItems(changed.map((c) => $state.snapshot(c) as Stored));
  }

  async purgeTombstones() {
    const cut = Date.now() - 60 * 86400000;
    const dead = this.items.filter((i) => i.deleted && i.updatedAt < cut && !i._dirty).map((i) => i.id);
    if (!dead.length) return;
    await deleteItems(dead);
    const set = new Set(dead);
    this.items = this.items.filter((i) => !set.has(i.id));
  }

  newId(prefix: string) {
    return uid(prefix + '_');
  }

  async saveEquipment(eq: EquipmentSet) {
    await this.save({ ...eq, id: 'equipment', kind: 'equipment' });
  }
}

export const data = new DataStore();
