// LucidField's sync decisions as pure functions (no Svelte, no network, no localStorage), so the
// hub's sync and the tests run exactly the same code.
//
// The merge below is copied from LucidField's www/shared/sync.js unchanged (merge3, mergeObject,
// keyOf, index, mergeArray, mergeText and mergeIn's loop): each synced key is merged three ways —
// the version this device last downloaded (base), this device's (local) and the Gist's (remote).
// A side that did not change gives way to the side that did; additions and deletions from both
// sides are combined; list items with an "id" are merged field by field; plain rows edited on both
// sides keep both versions.
//
// Recomp Hub differences, all on the safe side:
//  - it only ever merges recomp-log-v1 and recomp7-shop. Every other key in lucidfield-sync.json
//    (Notebook, Navios, anything added later) stays exactly as downloaded, byte for byte;
//  - a lucidfield-sync.json that exists but cannot be read stops the sync (sync.js would start over
//    from an empty document and overwrite it).

import { RECOMP_KEYS } from '../../../lib/gistcheck.ts';

export const FILE = 'lucidfield-sync.json';
export const KEYS = RECOMP_KEYS; // ['recomp-log-v1', 'recomp7-shop']

export interface Entry {
  value: string;
  t: number;
  by: string;
}
export interface LucidDoc {
  version: number;
  keys: Record<string, Entry>;
  [other: string]: unknown;
}

export class UnreadableFile extends Error {}

// ---------------------------------------------------------------- merge (sync.js, unchanged)
type J = unknown;
type O = Record<string, J>;

export function eq(a: J, b: J): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
export function isObj(x: J): x is O {
  return !!x && typeof x === 'object' && !Array.isArray(x);
}

export function merge3(b: J, l: J, r: J): J {
  if (eq(l, r)) return l;
  if (eq(l, b)) return r;
  if (eq(r, b)) return l;
  if (Array.isArray(l) && Array.isArray(r)) return mergeArray(Array.isArray(b) ? b : [], l, r);
  if (isObj(l) && isObj(r)) return mergeObject(isObj(b) ? b : {}, l, r);
  if (typeof l === 'number' && typeof r === 'number') return Math.max(l, r);
  return l; // both changed: this device's edit wins
}

export function mergeObject(b: O, l: O, r: O): O {
  const out: O = {};
  const keys: Record<string, 1> = {};
  [b, l, r].forEach((o) => Object.keys(o).forEach((k) => (keys[k] = 1)));
  Object.keys(keys).forEach((k) => {
    const inB = k in b;
    const inL = k in l;
    const inR = k in r;
    if (inL && inR) {
      out[k] = merge3(inB ? b[k] : undefined, l[k], r[k]);
      return;
    }
    if (inL && !inR) {
      if (!inB || !eq(l[k], b[k])) out[k] = l[k];
      return;
    } // deleted remotely unless changed here
    if (inR && !inL) {
      if (!inB || !eq(r[k], b[k])) out[k] = r[k];
    }
  });
  return out;
}

export function keyOf(e: J): string {
  return isObj(e) && (typeof e.id === 'string' || typeof e.id === 'number') ? 'id:' + e.id : 'v:' + JSON.stringify(e);
}
function index(arr: J[]): Record<string, J> {
  const m: Record<string, J> = {};
  arr.forEach((e) => (m[keyOf(e)] = e));
  return m;
}

export function mergeArray(b: J[], l: J[], r: J[]): J[] {
  const B = index(b);
  const L = index(l);
  const R = index(r);
  const out: J[] = [];
  const placed: Record<string, 1> = {};
  r.forEach((e) => {
    const k = keyOf(e);
    if (!(k in L) && k in B) {
      // deleted on this device…
      if (eq(e, B[k])) return; // …and untouched remotely: drop
    }
    out.push(k in L ? merge3(k in B ? B[k] : undefined, L[k], e) : e);
    placed[k] = 1;
  });
  l.forEach((e, i) => {
    const k = keyOf(e);
    if (placed[k]) return;
    if (k in B && !(k in R) && eq(e, B[k])) return; // deleted remotely
    // added (or changed) here: place it after its predecessor in this device's order
    let at = 0;
    for (let j = i - 1; j >= 0; j--) {
      const pk = keyOf(l[j]);
      let pos = -1;
      for (let x = 0; x < out.length; x++)
        if (keyOf(out[x]) === pk) {
          pos = x;
          break;
        }
      if (pos >= 0) {
        at = pos + 1;
        break;
      }
    }
    out.splice(at, 0, e);
    placed[k] = 1;
  });
  return out;
}

export function mergeText(base: string | null | undefined, local: string | null | undefined, remote: string | null | undefined): string | null | undefined {
  if (local === remote) return local;
  if (local === null || local === undefined) return remote;
  if (remote === null || remote === undefined) return local;
  let b: J;
  let l: J;
  let r: J;
  try {
    l = JSON.parse(local);
    r = JSON.parse(remote);
  } catch {
    return local;
  }
  try {
    b = base ? JSON.parse(base) : undefined;
  } catch {
    b = undefined;
  }
  return JSON.stringify(merge3(b === undefined ? (Array.isArray(l) ? [] : {}) : b, l, r));
}

// ---------------------------------------------------------------- the Gist document
/** sync.js › readGist, except that unreadable text stops the sync instead of counting as empty. */
export function readDoc(text: string | null | undefined): LucidDoc {
  if (text == null || text === '') return { version: 1, keys: {} };
  let j: unknown;
  try {
    j = JSON.parse(text);
  } catch {
    throw new UnreadableFile('lucidfield-sync.json could not be read — it is left as it is');
  }
  if (!isObj(j)) throw new UnreadableFile('lucidfield-sync.json is not in LucidField’s format — it is left as it is');
  if (j.keys !== undefined && !isObj(j.keys)) throw new UnreadableFile('lucidfield-sync.json is not in LucidField’s format — it is left as it is');
  return j as LucidDoc;
}

/** sync.js › remoteValues: the Recomp values in a downloaded document. */
export function remoteValues(doc: LucidDoc): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  KEYS.forEach((k) => (out[k] = doc.keys && doc.keys[k] ? doc.keys[k].value : null));
  return out;
}

export interface MergeResult {
  /** The document to upload, or null when the Gist already matches. */
  doc: LucidDoc | null;
  /** What this device and the Gist hold after this round: the base for the next merge. */
  common: Record<string, string>;
  /** Values this device must store (only the keys that changed here). */
  localNext: Record<string, string>;
  changedHere: string[];
}

/**
 * sync.js › mergeIn for the two Recomp keys. `doc` is a freshly parsed copy of the downloaded file
 * (it is changed in place, exactly as sync.js does, so every other key keeps its place and bytes).
 */
export function mergeIn(doc: LucidDoc, base: Record<string, string | null | undefined>, local: Record<string, string | null>, opts: { device?: string; now?: number } = {}): MergeResult {
  doc.keys = doc.keys || {};
  let push = false;
  const now = opts.now ?? Date.now();
  const common: Record<string, string> = {};
  const localNext: Record<string, string> = {};
  const changedHere: string[] = [];
  KEYS.forEach((k) => {
    const l = local[k] ?? null;
    const remote = doc.keys[k] ? doc.keys[k].value : null;
    const merged = mergeText(base[k], l, remote);
    if (merged === null || merged === undefined) return;
    common[k] = merged;
    if (merged !== l) {
      localNext[k] = merged;
      if (changedHere.indexOf(k) < 0) changedHere.push(k);
    }
    if (merged !== remote) {
      doc.keys[k] = { value: merged, t: now, by: opts.device || 'device' };
      push = true;
    }
  });
  doc.version = 1;
  return { doc: push ? doc : null, common, localNext, changedHere };
}

/**
 * One whole round decided on plain data (what the tests run, and what the hub's sync does
 * between its download and its upload).
 */
export function planRound(text: string | null | undefined, base: Record<string, string | null | undefined>, local: Record<string, string | null>, opts: { device?: string; now?: number } = {}) {
  const doc = readDoc(text);
  const sent = remoteValues(doc);
  const res = mergeIn(doc, base, local, opts);
  return { ...res, sent, write: res.doc ? JSON.stringify(res.doc) : null };
}

/** Values after applying a round's localNext to this device's values. */
export function applyLocal(local: Record<string, string | null>, next: Record<string, string>): Record<string, string | null> {
  return { ...local, ...next };
}

// ---------------------------------------------------------------- one sync round
/** What a round needs from the outside world (the hub passes its Gist access and storage; the tests pass mocks). */
export interface RoundIO {
  /** read lucidfield-sync.json (or an earlier version of the Gist); every write is checked against the last read */
  read(sha?: string): Promise<{ text: string | null | undefined; version: string | null }>;
  /** upload the document; returns the Gist's history after the edit (newest first) */
  write(text: string, ctx: { base: Record<string, string | null | undefined>; local: Record<string, string | null> }): Promise<{ version: string }[]>;
  /** this device's Recomp values now */
  local(): Record<string, string | null>;
  /** store what the merge decided for this device */
  apply(next: Record<string, string>): void;
}

/**
 * sync.js › sync() for the Recomp keys: download, merge, upload when the Gist differs, then check
 * the Gist's history — if another device saved between our download and upload, its version is
 * merged back in (with what we downloaded as the base) and uploaded again, up to 3 times.
 * Resolves to the common values (the next base) and how many uploads were made.
 */
export async function runRound(io: RoundIO, base: Record<string, string | null | undefined>, opts: { device?: string; now?: () => number } = {}) {
  const now = opts.now ?? Date.now;
  const first = await io.read();
  const doc = readDoc(first.text);
  let sent = remoteValues(doc);
  let local = io.local();
  const res = mergeIn(doc, base, local, { device: opts.device, now: now() });
  io.apply(res.localNext);
  let common = { ...res.common };
  let uploads = 0;
  let out = res.doc;
  let ctxBase: Record<string, string | null | undefined> = base;
  let basedOn = first.version;
  for (let tries = 0; out; tries++) {
    const history = await io.write(JSON.stringify(out), { base: ctxBase, local });
    uploads++;
    const prev = history[1]?.version;
    if (!basedOn || !prev || prev === basedOn || tries >= 3) break;
    const old = await io.read(prev);
    const theirs = readDoc(old.text);
    local = io.local();
    const again = mergeIn(theirs, sent, local, { device: opts.device, now: now() });
    io.apply(again.localNext);
    common = { ...common, ...again.common };
    ctxBase = sent;
    sent = remoteValues(theirs);
    basedOn = prev;
    out = again.doc;
  }
  return { common, uploads };
}

