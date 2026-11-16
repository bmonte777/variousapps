// Read-only Gist check (Phase 0): which files each app's Gist should hold, and what was found.
// Pure functions, no network and no Svelte, so the tests run them in Node.
// File names are the ones the standalone apps use today:
//   ShiftClock  shiftclock/src/lib/sync.svelte.ts   (shiftclock-sync.json, shiftclock-roster.json, shiftclock.json)
//   Kettle      kettle/src/lib/models.ts SYNC_FILES (one file per kind) + kettle/src/lib/sync.svelte.ts (kettle.json)
//   LucidField  field-suite-android/www/shared/sync.js (lucidfield-sync.json: { version: 1, keys: { <key>: { value, t, by } } })

export type GistKind = 'shiftclock' | 'kettle' | 'lucidfield';
export const GIST_KINDS: GistKind[] = ['shiftclock', 'kettle', 'lucidfield'];

/** required: must be there. perKind: written only once that kind has data. optional: a note file. */
export type Need = 'required' | 'perKind' | 'optional';

export interface Expected {
  name: string;
  need: Need;
}

export const EXPECTED: Record<GistKind, Expected[]> = {
  shiftclock: [
    { name: 'shiftclock-sync.json', need: 'required' },
    { name: 'shiftclock-roster.json', need: 'required' },
    { name: 'shiftclock.json', need: 'optional' },
  ],
  kettle: [
    { name: 'kettle.json', need: 'required' },
    { name: 'equipment.json', need: 'perKind' },
    { name: 'exercises.json', need: 'perKind' },
    { name: 'templates.json', need: 'perKind' },
    { name: 'programmes.json', need: 'perKind' },
    { name: 'sessions.json', need: 'perKind' },
    { name: 'body.json', need: 'perKind' },
    { name: 'plans.json', need: 'perKind' },
    { name: 'walks.json', need: 'perKind' },
  ],
  lucidfield: [{ name: 'lucidfield-sync.json', need: 'required' }],
};

/** The only two LucidField keys Recomp Hub will ever touch (from Phase 2). */
export const RECOMP_KEYS = ['recomp-log-v1', 'recomp7-shop'];
/**
 * A new, empty Gist for an app that has none yet, in that app's own format. The LucidField one
 * is byte-for-byte what www/shared/sync.js creates (same description, so LucidField finds it).
 */
export function newGistFor(kind: GistKind, now = new Date()): { description: string; files: Record<string, string> } {
  const note = (app: string) => JSON.stringify({ app, v: 1, updated: now.toISOString(), device: 'Recomp Hub' }, null, 1);
  if (kind === 'shiftclock') return { description: 'ShiftClock sync', files: { 'shiftclock.json': note('ShiftClock') } };
  if (kind === 'kettle') return { description: 'Kettle sync', files: { 'kettle.json': note('Kettle') } };
  return { description: 'LucidField sync', files: { 'lucidfield-sync.json': JSON.stringify({ version: 1, keys: {} }) } };
}

/** The app's name for each Gist, as shown to the user. */
export const APP_NAME: Record<GistKind, string> = { shiftclock: 'ShiftClock', kettle: 'Kettle', lucidfield: 'LucidField' };

export interface Msg {
  key: string;
  vars?: Record<string, string | number>;
}

export interface FileRow {
  name: string;
  need: Need;
  present: boolean;
  size: number | null;
  /** i18n key for a problem or remark about this file */
  remark: string | null;
}

export type CheckState = 'ok' | 'warn' | 'error';

export interface CheckResult {
  kind: GistKind;
  state: CheckState;
  files: FileRow[];
  other: string[];
  notes: Msg[];
  at: number;
}

export interface GistLike {
  files: Record<string, { filename?: string; size?: number; content?: string; truncated?: boolean }>;
}

// ------------------------------------------------------------------ input checks
export function tokenProblem(token: string): string | null {
  const t = token.trim();
  if (!t) return 'err.noToken';
  if (/^[0-9a-f]{20,40}$/i.test(t)) return 'err.tokenIsId';
  if (!/^(ghp_|github_pat_|gho_)/.test(t)) return 'err.tokenBad';
  return null;
}

export function idProblem(id: string): string | null {
  const g = id.trim();
  if (!g) return 'err.noId';
  if (!/^[0-9a-f]{20,40}$/i.test(g)) return 'err.idBad';
  return null;
}

/** Accepts a pasted Gist link and keeps just the ID. */
export function cleanId(input: string): string {
  const s = input.trim();
  const m = /gist\.github(?:usercontent)?\.com\/(?:[^/]+\/)?([0-9a-f]{20,40})/i.exec(s);
  return m ? m[1] : s;
}

export function statusKey(status: number): string {
  if (status === 401) return 'err.401';
  if (status === 404) return 'err.404';
  if (status === 403 || status === 429) return 'err.403';
  return 'err.other';
}

// ------------------------------------------------------------------ analysis
function parseJson(text: string | undefined | null): { ok: boolean; value: unknown } {
  if (text == null) return { ok: true, value: undefined };
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, value: undefined };
  }
}

/**
 * Compares a Gist's files with what the app writes.
 * `fullText` holds the complete text of files GitHub truncated (fetched separately, by GET).
 */
export function analyseGist(kind: GistKind, gist: GistLike, fullText: Record<string, string> = {}, at = Date.now()): CheckResult {
  const names = Object.keys(gist.files || {});
  const files: FileRow[] = [];
  const notes: Msg[] = [];
  let state: CheckState = 'ok';
  const worse = (s: CheckState) => {
    if (s === 'error' || (s === 'warn' && state === 'ok')) state = s;
  };

  // a ShiftClock Gist that holds only shiftclock.json is new and empty: ready, not broken
  const emptySc = kind === 'shiftclock' && !!gist.files['shiftclock.json'] && !gist.files['shiftclock-sync.json'] && !gist.files['shiftclock-roster.json'];

  for (const e of EXPECTED[kind]) {
    const f = gist.files[e.name];
    const row: FileRow = { name: e.name, need: e.need, present: !!f, size: f?.size ?? null, remark: null };
    if (!f) {
      row.remark = e.need === 'perKind' || emptySc ? 'file.none' : 'file.missing';
      if (e.need === 'required' && !emptySc) worse('error');
    } else {
      const text = fullText[e.name] ?? (f.truncated ? null : f.content);
      if (text == null && f.truncated) row.remark = 'file.large';
      else if (!parseJson(text).ok) {
        row.remark = 'file.badJson';
        worse('error');
      }
    }
    files.push(row);
  }

  // Kettle: kettle.json is written with every push; a Gist with per-kind files but no kettle.json
  // is still Kettle's, so that only warrants a warning.
  if (kind === 'kettle' && !gist.files['kettle.json'] && files.some((r) => r.need === 'perKind' && r.present)) {
    state = 'warn';
  }

  if (kind === 'shiftclock') {
    const f = gist.files['shiftclock-roster.json'];
    const text = fullText['shiftclock-roster.json'] ?? f?.content;
    const j = parseJson(text).value as { format?: string; version?: number; days?: unknown[] } | undefined;
    if (j && j.format === 'shiftclock-roster' && Array.isArray(j.days)) notes.push({ key: 'note.rosterDays', vars: { n: j.days.length } });
  }

  if (kind === 'lucidfield') {
    const f = gist.files['lucidfield-sync.json'];
    const text = fullText['lucidfield-sync.json'] ?? (f && !f.truncated ? f.content : undefined);
    const doc = parseJson(text).value as { version?: number; keys?: Record<string, unknown> } | undefined;
    if (doc && typeof doc === 'object') {
      if (doc.version !== 1) {
        notes.push({ key: 'note.lfVersion', vars: { v: String(doc.version) } });
        worse('warn');
      }
      const keys = Object.keys(doc.keys || {});
      const recomp = RECOMP_KEYS.filter((k) => keys.includes(k));
      const others = keys.filter((k) => !RECOMP_KEYS.includes(k));
      if (recomp.length) notes.push({ key: 'note.recompKeys', vars: { keys: recomp.join(', ') } });
      else notes.push({ key: 'note.recompMissing', vars: { keys: RECOMP_KEYS.join(', ') } });
      if (others.length) notes.push({ key: 'note.otherKeys', vars: { keys: others.join(', ') } });
    }
  }

  // the ID of another app's Gist typed in this box
  const owner = gistKindOf(gist);
  if (owner && owner !== kind) {
    notes.unshift({ key: 'note.wrongApp', vars: { app: APP_NAME[owner], box: APP_NAME[kind] } });
    state = 'error';
  }
  if (emptySc) notes.push({ key: 'note.scEmpty' });

  const known = new Set(EXPECTED[kind].map((e) => e.name));
  return { kind, state, files, other: names.filter((n) => !known.has(n)).sort(), notes, at };
}

/** Which app a Gist belongs to, judged by its files (for "Find my Gists"). */
export function gistKindOf(gist: GistLike): GistKind | null {
  const n = new Set(Object.keys(gist.files || {}));
  if (n.has('lucidfield-sync.json')) return 'lucidfield';
  // a new ShiftClock Gist holds only shiftclock.json until ShiftClock's first sync
  if (n.has('shiftclock-sync.json') || n.has('shiftclock-roster.json') || n.has('shiftclock.json')) return 'shiftclock';
  if (n.has('kettle.json') || EXPECTED.kettle.filter((e) => e.need === 'perKind').filter((e) => n.has(e.name)).length >= 2) return 'kettle';
  return null;
}

/**
 * Picks one Gist per app from a list (newest first, as GitHub returns them).
 * LucidField's own lookup also requires the description "LucidField sync", so that wins when present.
 */
export function findGists(list: (GistLike & { id: string; description?: string | null })[]): Partial<Record<GistKind, string>> {
  const out: Partial<Record<GistKind, string>> = {};
  for (const g of list) {
    const k = gistKindOf(g);
    if (!k) continue;
    if (k === 'lucidfield' && g.description === 'LucidField sync' && out.lucidfield && !list.find((x) => x.id === out.lucidfield)?.description?.startsWith('LucidField')) {
      out.lucidfield = g.id;
      continue;
    }
    if (!out[k]) out[k] = g.id;
  }
  return out;
}
