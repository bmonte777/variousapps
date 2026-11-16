// The safety net under every Gist write (pure functions, no network, so the tests run them in Node).
//
//  1. Only the files the standalone app itself writes, in that app's Gist (no new Gist files, and
//     nothing at all goes to the LucidField Gist in Phase 1).
//  2. Valid JSON in the app's own format.
//  3. Never shrink and never empty: every roster day, shift type and Kettle item already in the
//     Gist must still be in what is written (a deletion travels as a tombstone, exactly as the
//     standalone apps do). Kettle tombstones older than 60 days may drop out, as Kettle purges them.
//  4. A write only follows a read of the same Gist in the same sync (pull before push).

import type { GistKind } from './gistcheck';

export const WRITABLE: Record<GistKind, string[]> = {
  shiftclock: ['shiftclock-sync.json', 'shiftclock-roster.json', 'shiftclock.json'],
  kettle: ['kettle.json', 'equipment.json', 'exercises.json', 'templates.json', 'programmes.json', 'sessions.json', 'body.json', 'plans.json', 'walks.json'],
  lucidfield: [],
};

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
export function checkWrite(kind: GistKind, name: string, before: string | undefined, after: string, now = Date.now()): string | null {
  if (!WRITABLE[kind].includes(name)) return kind === 'lucidfield' ? 'LucidField is not written until Phase 2' : 'not a file this app writes';
  const next = parse(after);
  if (next === undefined) return 'not valid JSON';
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
export function guardWrite(kind: GistKind, files: Record<string, string>, before: Record<string, string | undefined>, now = Date.now()) {
  for (const [name, text] of Object.entries(files)) {
    const why = checkWrite(kind, name, before[name], text, now);
    if (why) throw new GuardError(name, why);
  }
}
