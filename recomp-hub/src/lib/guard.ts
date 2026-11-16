// The safety net under every Gist write (pure functions, no network, so the tests run them in Node).
//
//  1. Only the files the standalone app itself writes, in that app's Gist (no new Gist files). In the
//     LucidField Gist only lucidfield-sync.json, and in it only the two Recomp keys may change.
//  2. Valid JSON in the app's own format.
//  3. Never shrink and never empty: every roster day, shift type and Kettle item already in the
//     Gist must still be in what is written (a deletion travels as a tombstone, exactly as the
//     standalone apps do). Kettle tombstones older than 60 days may drop out, as Kettle purges them.
//  4. A write only follows a read of the same Gist in the same sync (pull before push).
//  5. LucidField (Phase 2): every key other than recomp-log-v1 and recomp7-shop (Notebook, Navios,
//     anything else) is exactly what was read; no key is added or removed; the Recomp log never
//     loses a day, a weight, a waist, a walk or a workout unless this device deleted it since the
//     last sync; the shopping list is never removed or emptied, unless you cleared it here.

import type { GistKind } from './gistcheck';

export const WRITABLE: Record<GistKind, string[]> = {
  shiftclock: ['shiftclock-sync.json', 'shiftclock-roster.json', 'shiftclock.json'],
  kettle: ['kettle.json', 'equipment.json', 'exercises.json', 'templates.json', 'programmes.json', 'sessions.json', 'body.json', 'plans.json', 'walks.json'],
  lucidfield: ['lucidfield-sync.json'],
};

/** What the guard needs to know about this device for a LucidField write. */
export interface LucidContext {
  /** the Recomp values this device last synced (the merge base) */
  base?: Record<string, string | null | undefined>;
  /** the Recomp values on this device when the merge ran */
  local?: Record<string, string | null | undefined>;
  /** you cleared the shopping list (or unticked its last item) on this device since the last sync */
  shopCleared?: boolean;
}

export class GuardError extends Error {
  file: string;
  reason: string;
  constructor(file: string, reason: string) {
    super(`${file}: ${reason}`);
    this.file = file;
    this.reason = reason;
  }
}

function parse(text: string | null | undefined): unknown {
  if (text == null || text === '') return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

interface ScDoc {
  v?: number;
  days?: { date: string }[];
  types?: { id: string }[];
  settings?: unknown;
}
interface RosterDoc {
  format?: string;
  version?: number;
  days?: unknown[];
}
interface KettleDoc {
  v?: number;
  kind?: string;
  items?: { id: string; deleted?: boolean; updatedAt?: number }[];
}

const KETTLE_KIND: Record<string, string> = {
  'equipment.json': 'equipment',
  'exercises.json': 'exercise',
  'templates.json': 'template',
  'programmes.json': 'programme',
  'sessions.json': 'session',
  'body.json': 'body',
  'plans.json': 'plan',
  'walks.json': 'walk',
};

const kettleItems = (j: unknown): KettleDoc['items'] => (Array.isArray(j) ? j : Array.isArray((j as KettleDoc)?.items) ? (j as KettleDoc).items : []) || [];

/**
 * Checks one file before it is written. `before` is the text read from the Gist in this sync
 * (undefined when the file does not exist yet). Returns null when the write is safe.
 */
export function checkWrite(kind: GistKind, name: string, before: string | undefined, after: string, now = Date.now(), ctx: LucidContext = {}): string | null {
  if (!WRITABLE[kind].includes(name)) return 'not a file this app writes';
  const next = parse(after);
  if (next === undefined) return 'not valid JSON';
  if (kind === 'lucidfield') return checkLucid(before, next, ctx);
  const prev = parse(before);

  if (name === 'shiftclock-sync.json') {
    const n = next as ScDoc;
    if (n.v !== 1 || !Array.isArray(n.days) || !Array.isArray(n.types) || !n.settings) return 'not in ShiftClock’s sync format';
    const p = prev as ScDoc | undefined;
    if (p && typeof p === 'object') {
      const days = new Set(n.days.map((d) => d.date));
      const types = new Set(n.types.map((t) => t.id));
      const lostDays = (p.days || []).filter((d) => !days.has(d.date)).length;
      const lostTypes = (p.types || []).filter((t) => !types.has(t.id)).length;
      if (lostDays || lostTypes) return `would drop ${lostDays} roster days and ${lostTypes} shift types`;
    }
    return null;
  }

  if (name === 'shiftclock-roster.json') {
    const n = next as RosterDoc;
    if (n.format !== 'shiftclock-roster' || n.version !== 1 || !Array.isArray(n.days)) return 'not in the shiftclock-roster format';
    const p = prev as RosterDoc | undefined;
    if (p && Array.isArray(p.days) && p.days.length > 0 && n.days.length === 0) return 'would empty the roster';
    return null;
  }

  const kk = KETTLE_KIND[name];
  if (kk) {
    const n = next as KettleDoc;
    if (n.v !== 1 || n.kind !== kk || !Array.isArray(n.items)) return 'not in Kettle’s format';
    const ids = new Set(n.items.map((i) => i.id));
    const cut = now - 60 * 86400000;
    const lost = (kettleItems(prev) || []).filter((i) => i?.id && !ids.has(i.id) && !(i.deleted && (i.updatedAt || 0) < cut)).length;
    if (lost) return `would drop ${lost} items`;
    return null;
  }

  // shiftclock.json / kettle.json: the "who wrote last" note
  if (typeof next !== 'object' || next === null || !(next as { app?: string }).app) return 'not an app note';
  return null;
}

/** Checks a whole write. Throws GuardError on the first unsafe file. */
export function guardWrite(kind: GistKind, files: Record<string, string>, before: Record<string, string | undefined>, now = Date.now(), ctx: LucidContext = {}) {
  for (const [name, text] of Object.entries(files)) {
    const why = checkWrite(kind, name, before[name], text, now, ctx);
    if (why) throw new GuardError(name, why);
  }
}

// ---------------------------------------------------------------- LucidField
const RECOMP = ['recomp-log-v1', 'recomp7-shop'];
type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

interface LogDay {
  w?: number;
  waist?: number;
  walks?: { id?: string }[];
  workouts?: { id?: string }[];
}
function logOf(value: string | null | undefined): { settings?: unknown; days: Record<string, LogDay> } | null {
  if (value == null) return null;
  const j = parse(value) as { settings?: unknown; days?: Record<string, LogDay> } | undefined;
  return j && isObj(j) && isObj(j.days) ? { settings: j.settings, days: j.days } : null;
}
/** Every piece of a log the guard protects: days, weights, waists, walks and workouts. */
function logParts(log: { days: Record<string, LogDay> } | null): Set<string> {
  const out = new Set<string>();
  if (!log) return out;
  for (const [k, d] of Object.entries(log.days)) {
    out.add('day:' + k);
    if (d && d.w != null) out.add('w:' + k);
    if (d && d.waist != null) out.add('waist:' + k);
    for (const x of Array.isArray(d?.walks) ? d.walks : []) if (x && x.id != null) out.add('walk:' + x.id);
    for (const x of Array.isArray(d?.workouts) ? d.workouts : []) if (x && x.id != null) out.add('work:' + x.id);
  }
  return out;
}

function checkLucid(before: string | undefined, nextJ: unknown, ctx: LucidContext): string | null {
  const next = nextJ as Obj;
  if (!isObj(next) || next.version !== 1 || !isObj(next.keys)) return 'not in LucidField’s sync format';
  let prev: Obj = { version: 1, keys: {} };
  if (before != null && before !== '') {
    const p = parse(before);
    if (!isObj(p)) return 'the Gist’s lucidfield-sync.json could not be read, so it is left as it is';
    prev = p;
  }
  const pk = (isObj(prev.keys) ? prev.keys : {}) as Record<string, Obj>;
  const nk = next.keys as Record<string, Obj>;

  // the document around the keys is unchanged
  for (const f of new Set([...Object.keys(prev), ...Object.keys(next)])) {
    if (f === 'keys' || f === 'version') continue;
    if (!same(prev[f], next[f])) return `would change "${f}" in lucidfield-sync.json`;
  }
  // every other key exactly as read; no key added or removed
  for (const k of Object.keys(pk)) {
    if (!(k in nk)) return `would remove the "${k}" data`;
    if (!RECOMP.includes(k) && !same(pk[k], nk[k])) return `would change the "${k}" data (only Recomp is Recomp Hub’s)`;
  }
  for (const k of Object.keys(nk)) if (!(k in pk) && !RECOMP.includes(k)) return `would add "${k}" (only Recomp is Recomp Hub’s)`;

  for (const k of RECOMP) {
    const e = nk[k];
    if (e === undefined) continue;
    if (!isObj(e) || typeof e.value !== 'string' || typeof e.t !== 'number' || typeof e.by !== 'string') return `"${k}" is not in LucidField’s format`;
    if (!isObj(parse(e.value))) return `"${k}" is not valid data`;
  }

  // the log never shrinks, except for what this device deleted since the last sync
  const before1 = logOf((pk['recomp-log-v1'] as { value?: string } | undefined)?.value);
  const after1 = logOf((nk['recomp-log-v1'] as { value?: string } | undefined)?.value);
  if (before1) {
    if (!after1) return 'would replace the Recomp log with something that is not a log';
    const base = logParts(logOf(ctx.base?.['recomp-log-v1']));
    const local = logParts(logOf(ctx.local?.['recomp-log-v1']));
    const kept = logParts(after1);
    const lost = [...logParts(before1)].filter((p) => !kept.has(p) && !(base.has(p) && !local.has(p)));
    if (lost.length) return `would drop ${lost.length} entries from the Recomp log`;
    if (before1.settings !== undefined && !isObj(after1.settings)) return 'would drop the Recomp targets';
  }

  // the shopping list is never emptied (unless you cleared it here)
  const shopB = parse((pk['recomp7-shop'] as { value?: string } | undefined)?.value) as Obj | undefined;
  const shopA = parse((nk['recomp7-shop'] as { value?: string } | undefined)?.value) as Obj | undefined;
  if (isObj(shopB) && Object.keys(shopB).length && isObj(shopA) && !Object.keys(shopA).length) {
    const clearedHere = !!ctx.shopCleared && ctx.local?.['recomp7-shop'] === '{}';
    if (!clearedHere) return 'would empty the shopping list';
  }
  return null;
}
