// Test harness around LucidField's own code (copies in tests/lucidfield/, from
// bmonte777/field-suite-android www/ at commit 1527302):
//  - device(): LucidField's www/shared/sync.js running in a sandbox with its own localStorage, talking
//    to a mock GitHub Gist API (so the tests can sync "LucidField devices" and Recomp Hub together);
//  - page(): one of LucidField's pages (recomp.html, recomp-plan.html, notebook.html, navios.html)
//    running in jsdom with a given localStorage, so its own code reads and writes the data.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { JSDOM } from 'jsdom';

const here = dirname(fileURLToPath(import.meta.url));
export const LF_DIR = join(here, '../tests/lucidfield');
export const lfFile = (name: string) => readFileSync(join(LF_DIR, name), 'utf8');

// ---------------------------------------------------------------- mock GitHub (Gists only)
interface MockGist {
  id: string;
  description: string;
  versions: { version: string; files: Record<string, string> }[]; // oldest first
}

export class MockGitHub {
  gists = new Map<string, MockGist>();
  private n = 0;
  /** runs once, between the next GET of a Gist and the PATCH that follows it (another device saving) */
  beforeNextPatch: (() => void) | null = null;
  writes = 0;

  create(description: string, files: Record<string, string>): string {
    const id = (++this.n).toString(16).padStart(20, 'a');
    this.gists.set(id, { id, description, versions: [{ version: 'v' + this.n + '-0', files: { ...files } }] });
    return id;
  }
  current(id: string): Record<string, string> {
    const g = this.gists.get(id)!;
    return g.versions[g.versions.length - 1].files;
  }
  /** Saves a new version as another device would (no checks). */
  put(id: string, files: Record<string, string>) {
    const g = this.gists.get(id)!;
    g.versions.push({ version: `${id.slice(-4)}-${g.versions.length}`, files: { ...this.current(id), ...files } });
  }
  private json(g: MockGist, upto = g.versions.length) {
    const v = g.versions.slice(0, upto);
    const files = v[v.length - 1].files;
    return {
      id: g.id,
      description: g.description,
      files: Object.fromEntries(Object.entries(files).map(([name, content]) => [name, { filename: name, content, size: content.length, truncated: false }])),
      history: v.map((x) => ({ version: x.version })).reverse(),
    };
  }
  /** fetch() as sync.js uses it. */
  fetch = async (url: string, opts: { method?: string; body?: string } = {}) => {
    const u = new URL(url);
    const method = (opts.method || 'GET').toUpperCase();
    const parts = u.pathname.split('/').filter(Boolean); // gists, id, sha
    const res = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body });
    if (parts[0] !== 'gists') return res(404, { message: 'Not Found' });
    if (parts.length === 1 && method === 'GET') return res(200, [...this.gists.values()].map((g) => this.json(g)));
    if (parts.length === 1 && method === 'POST') {
      const b = JSON.parse(opts.body!);
      const id = this.create(b.description, Object.fromEntries(Object.entries(b.files as Record<string, { content: string }>).map(([k, v]) => [k, v.content])));
      return res(201, this.json(this.gists.get(id)!));
    }
    const g = this.gists.get(parts[1]);
    if (!g) return res(404, { message: 'Not Found' });
    if (parts.length === 3) {
      const i = g.versions.findIndex((v) => v.version === parts[2]);
      return i < 0 ? res(404, { message: 'Not Found' }) : res(200, this.json(g, i + 1));
    }
    if (method === 'GET') return res(200, this.json(g));
    if (method === 'PATCH') {
      if (this.beforeNextPatch) {
        const f = this.beforeNextPatch;
        this.beforeNextPatch = null;
        f();
      }
      const b = JSON.parse(opts.body!);
      const files: Record<string, string> = {};
      for (const [k, v] of Object.entries(b.files as Record<string, { content: string } | null>)) if (v) files[k] = v.content;
      this.put(g.id, files);
      this.writes++;
      return res(200, this.json(g));
    }
    return res(405, {});
  };
}

// ---------------------------------------------------------------- sync.js in a sandbox
class MemStorage {
  private m = new Map<string, string>();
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
  dump() {
    return Object.fromEntries(this.m);
  }
}

export interface LucidDevice {
  sync(): Promise<{ changedHere: string[]; error?: string }>;
  connect(token: string, device: string): Promise<unknown>;
  mergeText(b: string | null | undefined, l: string | null | undefined, r: string | null | undefined): string | null | undefined;
  merge3(b: unknown, l: unknown, r: unknown): unknown;
  storage: MemStorage;
  meta(): Record<string, unknown>;
}

/** A LucidField device: www/shared/sync.js with its own localStorage, syncing through `gh`. */
export function device(gh: MockGitHub, values: Record<string, string> = {}): LucidDevice {
  const Storage = class extends MemStorage {};
  const storage = new Storage();
  for (const [k, v] of Object.entries(values)) storage.setItem(k, v);
  const ctx: Record<string, unknown> = { Storage, localStorage: storage, fetch: gh.fetch, setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, console };
  ctx.window = ctx;
  vm.createContext(ctx);
  // sync.js picks `window` when it exists; here that is the sandbox itself
  vm.runInContext(lfFile('sync.js'), ctx, { filename: 'sync.js' });
  const LS = (ctx as { LucidSync: Record<string, (...a: unknown[]) => unknown> }).LucidSync;
  return {
    sync: () => LS.sync() as Promise<{ changedHere: string[] }>,
    connect: (token, dev) => LS.connect(token, dev) as Promise<unknown>,
    mergeText: (b, l, r) => LS.mergeText(b, l, r) as string,
    merge3: (b, l, r) => LS.merge3(b, l, r),
    storage,
    meta: () => LS.meta() as Record<string, unknown>,
  };
}

// ---------------------------------------------------------------- LucidField pages in jsdom
export interface Page {
  window: Window & typeof globalThis;
  $(id: string): HTMLInputElement;
  storage(): Record<string, string>;
  close(): void;
}

/** Runs one of LucidField's pages with the given localStorage. */
export async function page(name: string, values: Record<string, string> = {}, settle = 50): Promise<Page> {
  const html = lfFile(name).replace(/<script src="[^"]*"[^>]*><\/script>/g, '');
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    url: `https://lucidfield.local/apps/${name}`,
    pretendToBeVisual: true,
    beforeParse(w) {
      for (const [k, v] of Object.entries(values)) w.localStorage.setItem(k, v);
      // jsdom draws nothing: give pages a do-nothing canvas and matchMedia
      (w.HTMLCanvasElement.prototype as unknown as { getContext: () => unknown }).getContext = () => new Proxy({}, { get: () => () => ({}) });
      w.matchMedia ||= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as unknown as typeof w.matchMedia;
      (w as unknown as { scrollTo: () => void }).scrollTo = () => {};
    },
  });
  await new Promise((r) => setTimeout(r, settle));
  const w = dom.window as unknown as Window & typeof globalThis;
  return {
    window: w,
    $: (id) => w.document.getElementById(id) as HTMLInputElement,
    storage: () => {
      const out: Record<string, string> = {};
      for (let i = 0; i < w.localStorage.length; i++) {
        const k = w.localStorage.key(i)!;
        out[k] = w.localStorage.getItem(k)!;
      }
      return out;
    },
    close: () => dom.window.close(),
  };
}

/** Types into an input of a LucidField page and fires its change event, as a person would. */
export function type(p: Page, id: string, value: string, ev = 'change') {
  const el = p.$(id);
  el.value = value;
  el.dispatchEvent(new p.window.Event(ev, { bubbles: true }));
}
export function click(p: Page, id: string) {
  p.$(id).dispatchEvent(new p.window.MouseEvent('click', { bubbles: true }));
}
