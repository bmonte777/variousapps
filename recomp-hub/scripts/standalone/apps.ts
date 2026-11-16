// The standalone apps as "devices" in the tests, running their own code unchanged:
//   shiftClock(gh, name) — shiftclock/src/lib: settings, the roster store and sync.svelte.ts › syncNow
//   kettle(gh, name)     — kettle/src/lib: settings, the data store and sync.svelte.ts › syncNow
// Each device has its own copy of every module (loader.mjs › ?dev=) and its own localStorage, and
// talks to the same mock GitHub as the hub and LucidField's sync.js. Devices are driven one at a
// time (each call awaits its sync), so the shared globals below always point at the right one.

import { register } from 'node:module';
import type { MockGitHub } from '../lucidfield.ts';

register('./loader.mjs', import.meta.url);

// ---------------------------------------------------------------- browser globals, per device
class Mem {
  m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.m.has(k) ? this.m.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, String(v));
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  clear() {
    this.m.clear();
  }
}
const storages = new Map<string, Mem>();
let current = '';
const ls = new Proxy({} as Mem, {
  get(_t, p) {
    const s = storages.get(current)!;
    const v = (s as unknown as Record<string | symbol, unknown>)[p];
    return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(s) : v;
  },
});
const g = globalThis as unknown as Record<string, unknown>;
g.localStorage = ls;
try {
  Object.defineProperty(globalThis.navigator, 'onLine', { value: true, configurable: true });
} catch {
  g.navigator = { onLine: true, language: 'en' };
}
let mock: MockGitHub | null = null;
g.fetch = async (url: string, opts: { method?: string; body?: string } = {}) => {
  const r = await mock!.fetch(String(url), opts);
  return new Response(JSON.stringify(await r.json()), { status: r.status, headers: { 'content-type': 'application/json' } });
};

function use(name: string) {
  if (!storages.has(name)) storages.set(name, new Mem());
  current = name;
}

const SC = new URL('../../../shiftclock/src/lib/', import.meta.url).href;
const KT = new URL('../../../kettle/src/lib/', import.meta.url).href;
const TOKEN = 'ghp_' + 'x'.repeat(36);

// ---------------------------------------------------------------- the standalone ShiftClock
export async function shiftClock(gh: MockGitHub, name: string, gistId: string) {
  use(name);
  mock = gh;
  const q = `?dev=${encodeURIComponent(name)}`;
  const settings = await import(SC + 'settings.svelte.ts' + q);
  const data = await import(SC + 'data.svelte.ts' + q);
  const sync = await import(SC + 'sync.svelte.ts' + q);
  settings.patchLocal({ githubToken: TOKEN, gistId, deviceName: name });
  const at = <T>(fn: () => T): T => {
    use(name);
    mock = gh;
    return fn();
  };
  return {
    name,
    store: data.store as { days: Record<string, import('../../../shiftclock/src/lib/models.ts').RosterDay>; types: import('../../../shiftclock/src/lib/models.ts').ShiftType[]; setDay: (d: string, p: { typeId: string; start?: string; end?: string; note?: string }) => void; clearDay: (d: string) => void; upsertType: (t: import('../../../shiftclock/src/lib/models.ts').ShiftType) => void },
    synced: settings.synced as { plan: Record<string, unknown>; updatedAt: number },
    saveSynced: () => at(() => settings.saveSynced()),
    setDay: (d: string, p: { typeId: string; start?: string; end?: string; note?: string }) => at(() => data.store.setDay(d, p)),
    clearDay: (d: string) => at(() => data.store.clearDay(d)),
    upsertType: (t: import('../../../shiftclock/src/lib/models.ts').ShiftType) => at(() => data.store.upsertType(t)),
    async sync() {
      use(name);
      mock = gh;
      await sync.syncNow();
      return { status: sync.syncState.status as string, message: sync.syncState.message as string };
    },
  };
}

// ---------------------------------------------------------------- the standalone Kettle
export async function kettle(gh: MockGitHub, name: string, gistId: string) {
  use(name);
  mock = gh;
  const q = `?dev=${encodeURIComponent(name)}`;
  const settings = await import(KT + 'settings.svelte.ts' + q);
  const data = await import(KT + 'data.svelte.ts' + q);
  const sync = await import(KT + 'sync.svelte.ts' + q);
  Object.assign(settings.settings, { githubToken: TOKEN, gistId, deviceName: name });
  settings.saveSettings();
  await data.data.load();
  type Item = import('../../../kettle/src/lib/models.ts').AnyItem;
  return {
    name,
    data: data.data as { items: Item[]; raw(): Item[]; save<T extends Item>(i: T): Promise<T>; remove(id: string): Promise<void> },
    async save<T extends Item>(item: T) {
      use(name);
      return data.data.save(item) as Promise<T>;
    },
    async remove(id: string) {
      use(name);
      await data.data.remove(id);
    },
    async sync() {
      use(name);
      mock = gh;
      await sync.syncNow();
      return { status: sync.syncState.status as string, message: sync.syncState.message as string };
    },
  };
}

// ---------------------------------------------------------------- Recomp Hub (its real sync code)
const HUB = new URL('../../src/', import.meta.url).href;

/**
 * A Recomp Hub device: the app's own modules (src/), with the token and the three Gists Connect
 * found, running the app's sync for Shifts (ShiftClock Gist), Workouts (Kettle Gist) and Recomp
 * (LucidField Gist) — every write through the app's guard (src/lib/guard.ts via gistio.ts).
 */
export async function hub(gh: MockGitHub, name: string, gists: { shiftclock: string; kettle: string; lucidfield: string }) {
  use(name);
  mock = gh;
  const q = `?dev=${encodeURIComponent(name)}`;
  const settings = await import(HUB + 'lib/settings.svelte.ts' + q);
  settings.patchSettings({ githubToken: TOKEN, gists, deviceName: name, setupDone: true });
  const sc = await import(HUB + 'modules/shiftclock/lib/data.svelte.ts' + q);
  const scSync = await import(HUB + 'modules/shiftclock/lib/sync.svelte.ts' + q);
  const kt = await import(HUB + 'modules/kettle/lib/data.svelte.ts' + q);
  const ktSync = await import(HUB + 'modules/kettle/lib/sync.svelte.ts' + q);
  const rc = await import(HUB + 'modules/recomp/lib/store.svelte.ts' + q);
  const rcSync = await import(HUB + 'modules/recomp/lib/sync.svelte.ts' + q);
  const log = await import(HUB + 'modules/recomp/lib/log.ts' + q);
  await kt.data.load();
  const at = async <T>(fn: () => T | Promise<T>): Promise<T> => {
    use(name);
    mock = gh;
    return fn();
  };
  return {
    name,
    shifts: sc.store,
    kettle: kt.data,
    recomp: rc.recomp,
    log,
    storage: () => storages.get(name)!,
    setDay: (d: string, p: { typeId: string; start?: string; end?: string; note?: string }) => at(() => sc.store.setDay(d, p)),
    clearDay: (d: string) => at(() => sc.store.clearDay(d)),
    save: <T>(item: T) => at(() => kt.data.save(item)),
    remove: (id: string) => at(() => kt.data.remove(id)),
    edit: (fn: (r: typeof rc.recomp, l: typeof log) => void) => at(() => fn(rc.recomp, log)),
    async sync() {
      use(name);
      mock = gh;
      await scSync.syncNow();
      use(name);
      await ktSync.syncNow();
      use(name);
      await rcSync.syncNow();
      return { shifts: scSync.syncState.status as string, workouts: ktSync.syncState.status as string, recomp: rcSync.syncState.status as string, messages: [scSync.syncState.message, ktSync.syncState.message, rcSync.syncState.message] as string[] };
    },
  };
}
