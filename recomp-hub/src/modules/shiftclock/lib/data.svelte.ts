// Roster days and shift types, kept on the device (localStorage) and merged through the Gist.

import { buildPlan, type EngineInput } from './engine.ts';
import { defaultTypes, type DayPlan, type RosterDay, type ShiftType } from './models.ts';
import { synced } from './settings.svelte';
import { addDays } from './time.ts';

const DKEY = 'sc.days.v1';
const TKEY = 'sc.types.v1';

function load<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

class Store {
  days: Record<string, RosterDay> = $state(load<Record<string, RosterDay>>(DKEY) || {});
  // Recomp Hub: a fresh install's default shift types are stamped 0, so the types already in the
  // Gist always win the first pull (the defaults never overwrite a customised roster).
  types: ShiftType[] = $state(load<ShiftType[]>(TKEY) || defaultTypes(1));
  version = $state(0);
  dirty = false;
  private listeners: (() => void)[] = [];

  liveTypes = $derived(this.types.filter((t) => !t.deleted));
  typeMap = $derived(Object.fromEntries(this.types.map((t) => [t.id, t])) as Record<string, ShiftType>);

  onChange(fn: () => void) {
    this.listeners.push(fn);
  }

  private persist(changed = true) {
    try {
      localStorage.setItem(DKEY, JSON.stringify($state.snapshot(this.days)));
      localStorage.setItem(TKEY, JSON.stringify($state.snapshot(this.types)));
    } catch {
      /* ignore */
    }
    this.version++;
    planCache.clear();
    if (changed) {
      this.dirty = true;
      for (const fn of this.listeners) fn();
    }
  }

  day(date: string): RosterDay | null {
    const d = this.days[date];
    return d && !d.deleted ? d : null;
  }

  setDay(date: string, patch: Partial<RosterDay> & { typeId: string }) {
    const prev = this.day(date);
    const next: RosterDay = { ...(prev || {}), ...patch, date, updatedAt: Date.now(), deleted: undefined };
    for (const k of Object.keys(next) as (keyof RosterDay)[]) if (next[k] === undefined) delete next[k];
    this.days[date] = next;
    this.persist();
  }

  clearDay(date: string) {
    if (!this.days[date]) return;
    this.days[date] = { date, typeId: '', deleted: true, updatedAt: Date.now() };
    this.persist();
  }

  setDays(list: RosterDay[]) {
    const now = Date.now();
    for (const d of list) this.days[d.date] = { ...d, updatedAt: d.updatedAt || now };
    this.persist();
  }

  clearRange(from: string, to: string) {
    const now = Date.now();
    for (let d = from; d <= to; d = addDays(d, 1)) if (this.days[d] && !this.days[d].deleted) this.days[d] = { date: d, typeId: '', deleted: true, updatedAt: now };
    this.persist();
  }

  upsertType(t: ShiftType) {
    const i = this.types.findIndex((x) => x.id === t.id);
    const next = { ...t, updatedAt: Date.now() };
    if (i >= 0) this.types[i] = next;
    else this.types.push(next);
    this.persist();
  }

  deleteType(id: string) {
    const i = this.types.findIndex((x) => x.id === id);
    if (i < 0) return;
    this.types[i] = { ...this.types[i], deleted: true, updatedAt: Date.now() };
    this.persist();
  }

  /** Merge newer records from another device. */
  applyRemote(days: RosterDay[], types: ShiftType[]): boolean {
    let changed = false;
    for (const r of days) {
      const l = this.days[r.date];
      if (!l || r.updatedAt > l.updatedAt) {
        this.days[r.date] = r;
        changed = true;
      }
    }
    for (const r of types) {
      const i = this.types.findIndex((x) => x.id === r.id);
      if (i < 0) {
        this.types.push(r);
        changed = true;
      } else if (r.updatedAt > this.types[i].updatedAt) {
        this.types[i] = r;
        changed = true;
      }
    }
    if (changed) this.persist(false);
    return changed;
  }

  /** Recomp Hub: take the result of a sync pull (syncplan.ts › applyRemote, the same merge as above). */
  adoptMerged(days: Record<string, RosterDay>, types: ShiftType[]) {
    this.days = days;
    this.types = types;
    this.persist(false);
  }

  input(): EngineInput {
    return { days: this.days, types: this.typeMap, plan: synced.plan };
  }

  replaceAll(days: Record<string, RosterDay>, types: ShiftType[]) {
    this.days = days;
    this.types = types;
    this.persist();
  }
}

export const store = new Store();

// ---------- plan cache ----------
const planCache = new Map<string, DayPlan[]>();
let planKey = '';

/** Plans for from..to; recomputed when the roster or plan settings change. */
export function plansFor(from: string, to: string): DayPlan[] {
  void store.version;
  const key = `${store.version}|${JSON.stringify(synced.plan)}`;
  if (key !== planKey) {
    planCache.clear();
    planKey = key;
  }
  const k = `${from}|${to}`;
  let p = planCache.get(k);
  if (!p) {
    p = buildPlan(store.input(), from, to);
    planCache.set(k, p);
    if (planCache.size > 40) planCache.delete(planCache.keys().next().value!);
  }
  return p;
}
