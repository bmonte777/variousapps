// Kettle's sync decisions as pure functions (no Svelte, no network), so the hub's sync and the tests
// run exactly the same code. The logic is the standalone Kettle's (kettle/src/lib/sync.svelte.ts),
// unchanged: one JSON file per kind, the newest change of each item wins, deletions travel as
// tombstones, and a kind's file is written only when something in it changed.
// Recomp Hub adds one safety rule: a file that exists but cannot be read stops the sync (it is
// never overwritten).

import { SYNC_FILES, type AnyItem, type Kind } from './models.ts';

export type Stored = AnyItem & { _dirty?: 1 };
export const NOTE_FILE = 'kettle.json';

export class UnreadableFile extends Error {}

/** sync.svelte.ts › parseFile (plus: unreadable text is an error, not "empty"). */
export function parseFile(content: string | undefined, name = ''): AnyItem[] {
  if (!content) return [];
  let j: unknown;
  try {
    j = JSON.parse(content);
  } catch {
    throw new UnreadableFile(`${name || 'A Kettle file'} could not be read — it is left as it is`);
  }
  return Array.isArray(j) ? (j as AnyItem[]) : Array.isArray((j as { items?: unknown }).items) ? ((j as { items: AnyItem[] }).items) : [];
}

function strip(it: Stored): AnyItem {
  const { _dirty, ...rest } = it;
  void _dirty;
  return rest as AnyItem;
}

/** sync.svelte.ts › pullAndMerge: the remote items newer than (or missing from) this device. */
export function pull(local: Stored[], files: Record<string, { content?: string } | undefined>): { toApply: AnyItem[]; remote: Map<Kind, Map<string, AnyItem>> } {
  const byKind = new Map<Kind, Map<string, AnyItem>>();
  const toApply: AnyItem[] = [];
  const mine = new Map(local.map((i) => [i.id, i]));
  for (const kind of Object.keys(SYNC_FILES) as Kind[]) {
    const m = new Map<string, AnyItem>();
    for (const r of parseFile(files[SYNC_FILES[kind]]?.content, SYNC_FILES[kind])) {
      if (!r?.id) continue;
      m.set(r.id, r);
      const l = mine.get(r.id);
      if (!l || r.updatedAt > l.updatedAt) toApply.push(r);
    }
    byKind.set(kind, m);
  }
  return { toApply, remote: byKind };
}

/** data.svelte.ts › applyRemote on a plain list: remote items replace or join the local ones. */
export function applyItems(local: Stored[], list: AnyItem[]): Stored[] {
  const map = new Map(local.map((i, idx) => [i.id, idx]));
  const next = [...local];
  for (const it of list) {
    const idx = map.get(it.id);
    if (idx == null) next.push(it);
    else next[idx] = it;
  }
  return next;
}

/** sync.svelte.ts › push: the files to write (null for none) and the items whose "changed here" mark clears. */
export function push(local: Stored[], remote: Map<Kind, Map<string, AnyItem>>, opts: { device?: string; now?: Date } = {}): { writes: Record<string, string> | null; cleared: string[] } {
  const out: Record<string, string> = {};
  const cleared: string[] = [];
  for (const kind of Object.keys(SYNC_FILES) as Kind[]) {
    const mine = local.filter((i) => i.kind === kind);
    const theirs = remote.get(kind) || new Map();
    let changed = theirs.size !== mine.length;
    for (const it of mine) {
      const r = theirs.get(it.id);
      if (!r || it.updatedAt > r.updatedAt || it._dirty) changed = true;
    }
    if (changed) {
      out[SYNC_FILES[kind]] = JSON.stringify({ v: 1, kind, items: mine.map(strip) });
      for (const it of mine) if (it._dirty) cleared.push(it.id);
    }
  }
  if (!Object.keys(out).length) return { writes: null, cleared };
  out[NOTE_FILE] = JSON.stringify({ app: 'Kettle', v: 1, updated: (opts.now ?? new Date()).toISOString(), device: opts.device || undefined }, null, 1);
  return { writes: out, cleared };
}

/** One whole sync, decided on plain data (what the tests run). */
export function planSync(local: Stored[], files: Record<string, { content?: string } | undefined>, opts: { device?: string; now?: Date } = {}) {
  const { toApply, remote } = pull(local, files);
  const merged = applyItems(local, toApply);
  const { writes, cleared } = push(merged, remote, opts);
  return { toApply, merged, writes, cleared };
}
