// Discover on the device: the Spoonacular key you pasted in Settings › Meals (kept here only), the
// quota meter, the search cache (nothing is fetched twice) and the search the Discover screen shows.
// The rules: lib/spoon.ts (search, quota, cache) and lib/draft.ts (rules check, nutrition).

import { http } from '../../../lib/platform';
import { checkDraft, type Checked } from './draft';
import { loadTable } from './foodsload';
import { mine } from './mine.svelte';
import { fetchInfo, hasIngredients, loadCache, NO_QUERY, quotaToday, search, spoonDraft, SPOON_CACHE_KEY, SPOON_KEY, type Http, type Quota, type SpoonError, type SpoonQuery, type SpoonRecipe } from './spoon';

interface Saved {
  key: string;
  quota: Quota | null;
}
function readSaved(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(SPOON_KEY) || '{}');
    return { key: typeof s.key === 'string' ? s.key : '', quota: s.quota && typeof s.quota.used === 'number' ? s.quota : null };
  } catch {
    return { key: '', quota: null };
  }
}
const appHttp: Http = async (url, opts) => {
  const r = await http(url, { headers: opts.headers, timeoutMs: 30000 });
  return { status: r.status, headers: r.headers, text: r.text };
};

export interface Result {
  r: SpoonRecipe;
  /** the rules check and our nutrition (null until the table has loaded) */
  c: Checked | null;
}

class DiscoverStore {
  key = $state(readSaved().key);
  quota: Quota | null = $state(readSaved().quota);
  q: SpoonQuery = $state({ ...NO_QUERY });
  results: Result[] = $state.raw([]);
  total = $state(0);
  busy = $state(false);
  error: SpoonError | null = $state(null);
  cached = $state(false);
  searched = $state(false);
  saving: string | null = $state(null);

  get hasKey() {
    return !!this.key.trim();
  }
  get today(): Quota {
    return quotaToday(this.quota);
  }
  private persist() {
    try {
      localStorage.setItem(SPOON_KEY, JSON.stringify({ key: this.key.trim(), quota: this.quota }));
    } catch {
      /* ignore */
    }
  }
  setKey(k: string) {
    this.key = k.trim();
    this.error = null;
    this.persist();
  }
  clearKey() {
    this.key = '';
    this.persist();
  }
  clearCache() {
    try {
      localStorage.removeItem(SPOON_CACHE_KEY);
    } catch {
      /* ignore */
    }
  }
  cacheSize(): number {
    try {
      return Object.keys(loadCache(localStorage.getItem(SPOON_CACHE_KEY))).length;
    } catch {
      return 0;
    }
  }

  /** Search (offset 0) or the next page. */
  async run(more = false) {
    if (this.busy) return;
    const q: SpoonQuery = { ...$state.snapshot(this.q), offset: more ? this.results.length : 0 };
    this.busy = true;
    this.error = null;
    try {
      const cache = loadCache(localStorage.getItem(SPOON_CACHE_KEY));
      const out = await search(appHttp, this.key, q, cache, this.quota);
      this.quota = out.quota;
      this.persist();
      if (out.cache !== cache) {
        try {
          localStorage.setItem(SPOON_CACHE_KEY, JSON.stringify(out.cache));
        } catch {
          /* the cache is a nicety */
        }
      }
      if (!out.ok) {
        this.error = out.error ?? 'failed';
        if (!more) this.results = [];
        return;
      }
      const t = await loadTable();
      const rows = out.results.map((r) => ({ r, c: hasIngredients(r) ? checkDraft(t, spoonDraft(r)) : null }));
      this.results = more ? [...this.results, ...rows.filter((x) => !this.results.some((y) => y.r.id === x.r.id))] : rows;
      this.total = out.total;
      this.cached = out.cached;
      this.searched = true;
      if (!more) this.q.offset = 0;
    } finally {
      this.busy = false;
    }
  }

  isSaved(id: number) {
    return mine.has(`sp-${id}`);
  }
  /** Save one result to your library (asks Spoonacular for the full recipe only if the search left its ingredients out). */
  async save(res: Result): Promise<string | null> {
    this.saving = String(res.r.id);
    try {
      let r = res.r;
      if (!hasIngredients(r)) {
        const info = await fetchInfo(appHttp, this.key, r.id, this.quota);
        this.quota = info.quota;
        this.persist();
        if (!info.ok || !info.recipe) {
          this.error = info.error ?? 'failed';
          return null;
        }
        r = info.recipe;
      }
      const t = await loadTable();
      const d = spoonDraft(r);
      const c = checkDraft(t, d);
      if (!c.ok) return null;
      return mine.put(c, d);
    } finally {
      this.saving = null;
    }
  }
}

export const discover = new DiscoverStore();
