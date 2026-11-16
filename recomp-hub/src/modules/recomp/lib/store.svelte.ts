// The Recomp module's data on this device: the two LucidField keys, under the same names and in the
// same format as LucidField keeps them (recomp-log-v1 and recomp7-shop in localStorage). Nothing is
// saved until you change something, exactly like recomp.html, so a fresh install has nothing of its
// own and its first sync only pulls.

import { LOG_KEY, parseLog, parseShop, serializeLog, SHOP_KEY, type Log } from './log';

const META = 'recomphub.recomp.meta';

function lsGet(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function lsSet(k: string, v: string | null) {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* ignore */
  }
}

export interface SyncMeta {
  /** the Recomp values after the last sync (the merge base), as sync.js keeps it */
  base: Record<string, string>;
  /** the LucidField Gist the base belongs to (a new Gist starts from an empty base, as Connect does in LucidField) */
  gistId: string;
  last: number;
  /** you cleared the shopping list on this device since the last sync */
  shopCleared: boolean;
}

function loadMeta(): SyncMeta {
  try {
    const m = JSON.parse(lsGet(META) || '{}');
    return { base: m.base || {}, gistId: m.gistId || '', last: m.last || 0, shopCleared: !!m.shopCleared };
  } catch {
    return { base: {}, gistId: '', last: 0, shopCleared: false };
  }
}

type Listener = () => void;

class RecompStore {
  log: Log = $state(parseLog(lsGet(LOG_KEY)));
  shop: Record<string, number> = $state(parseShop(lsGet(SHOP_KEY)));
  /** bumps on every change, so derived views recompute */
  version = $state(0);
  meta: SyncMeta = loadMeta();
  private listeners: Listener[] = [];

  /** The raw values exactly as stored (null when this device has none). */
  raw(): Record<string, string | null> {
    return { [LOG_KEY]: lsGet(LOG_KEY), [SHOP_KEY]: lsGet(SHOP_KEY) };
  }

  onChange(f: Listener) {
    this.listeners.push(f);
  }
  private changed() {
    this.version++;
    for (const f of this.listeners) f();
  }

  saveLog() {
    lsSet(LOG_KEY, serializeLog($state.snapshot(this.log) as Log));
    this.changed();
  }

  /** recomp-plan.html: tick → saved[i] = 1, untick → delete saved[i]; the whole object is stored. */
  toggleShop(i: number, on: boolean) {
    if (on) this.shop[String(i)] = 1;
    else delete this.shop[String(i)];
    const empty = Object.keys(this.shop).length === 0;
    if (empty) this.setMeta({ shopCleared: true });
    else if (this.meta.shopCleared) this.setMeta({ shopCleared: false });
    lsSet(SHOP_KEY, JSON.stringify($state.snapshot(this.shop)));
    this.changed();
  }

  /** Clear all ticks. Recomp Hub stores an empty list so the clear reaches every device. */
  clearShop() {
    for (const k of Object.keys(this.shop)) delete this.shop[k];
    this.setMeta({ shopCleared: true });
    lsSet(SHOP_KEY, '{}');
    this.changed();
  }

  /** After a sync: store what the merge decided for this device and show it. */
  applyRemote(next: Record<string, string>) {
    if (LOG_KEY in next) {
      lsSet(LOG_KEY, next[LOG_KEY]);
      const l = parseLog(next[LOG_KEY]);
      this.log.settings = l.settings;
      this.log.days = l.days;
    }
    if (SHOP_KEY in next) {
      lsSet(SHOP_KEY, next[SHOP_KEY]);
      const s = parseShop(next[SHOP_KEY]);
      for (const k of Object.keys(this.shop)) delete this.shop[k];
      Object.assign(this.shop, s);
    }
    if (Object.keys(next).length) this.version++;
  }

  setMeta(p: Partial<SyncMeta>) {
    this.meta = { ...this.meta, ...p };
    lsSet(META, JSON.stringify(this.meta));
  }
}

export const recomp = new RecompStore();
