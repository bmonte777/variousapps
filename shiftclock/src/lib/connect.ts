// One-tap Connect (as in Recomp Hub): paste the GitHub token, tap Connect. ShiftClock finds its Gist
// on the account by its files — the one Recomp Hub created, or an older ShiftClock one — or creates
// it if there is none, fills in the Gist ID and syncs (pulling first). Same rules as Recomp Hub's
// src/lib/gistcheck.ts › gistKindOf / findGists / newGistFor, so both apps pick the same Gist.

import { http } from './platform';
import { local, saveLocal } from './settings.svelte';
import { DEFAULT_TYPES, type ShiftType } from './models.ts';

const API = 'https://api.github.com';

interface GistLite {
  id: string;
  description: string | null;
  files: Record<string, unknown>;
}

function headers(token: string): Record<string, string> {
  return { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'ShiftClock', Authorization: `Bearer ${token.trim()}` };
}

/** Which app a Gist belongs to, judged by its files (same as Recomp Hub). */
export function gistKindOf(files: Record<string, unknown>): 'shiftclock' | 'kettle' | 'lucidfield' | null {
  const n = new Set(Object.keys(files || {}));
  if (n.has('lucidfield-sync.json')) return 'lucidfield';
  if (n.has('shiftclock-sync.json') || n.has('shiftclock-roster.json') || n.has('shiftclock.json')) return 'shiftclock';
  const kettleKinds = ['equipment.json', 'exercises.json', 'templates.json', 'programmes.json', 'sessions.json', 'body.json', 'plans.json', 'walks.json'];
  if (n.has('kettle.json') || kettleKinds.filter((k) => n.has(k)).length >= 2) return 'kettle';
  return null;
}

export interface ConnectResult {
  ok: boolean;
  lines: string[];
}

async function call(path: string, token: string, init: { method?: 'GET' | 'POST'; body?: string } = {}) {
  const res = await http(API + path, { method: init.method || 'GET', body: init.body, headers: { ...headers(token), ...(init.body ? { 'Content-Type': 'application/json' } : {}) } });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      msg = res.json<{ message?: string }>().message || msg;
    } catch {
      /* ignore */
    }
    const e = new Error(msg) as Error & { status?: number };
    e.status = res.status;
    throw e;
  }
  return res;
}

/** Untouched default shift types lose to any saved version on the first pull, so they never replace a customised roster. */
export function softenDefaults(types: ShiftType[]): ShiftType[] {
  const def = new Map(DEFAULT_TYPES.map((t) => [t.id, JSON.stringify(t)]));
  return types.map((t) => {
    const { updatedAt, ...rest } = t;
    void updatedAt;
    return def.get(t.id) === JSON.stringify(rest) ? { ...t, updatedAt: 0 } : t;
  });
}

export async function connect(): Promise<ConnectResult> {
  const token = local.githubToken.trim();
  if (!token) return { ok: false, lines: ['Paste your GitHub token first.'] };
  if (/^[0-9a-f]{20,40}$/i.test(token)) return { ok: false, lines: ['That is a Gist ID. The token starts with ghp_ or github_pat_.'] };
  if (!/^(ghp_|github_pat_|gho_)/.test(token)) return { ok: false, lines: ['That does not look like a GitHub token (it starts with ghp_ or github_pat_).'] };
  const lines: string[] = [];
  try {
    const me = await call('/user', token);
    lines.push(`Signed in as ${me.json<{ login: string }>().login}.`);
    const scopes = me.headers['x-oauth-scopes'];
    if (scopes != null && token.startsWith('ghp_') && !scopes.split(',').map((s) => s.trim()).includes('gist')) return { ok: false, lines: [...lines, 'The token is missing the "gist" tick.'] };
    // newest first, as GitHub lists them; the first ShiftClock Gist wins (same as Recomp Hub)
    let found: string | null = null;
    for (let page = 1; page <= 10 && !found; page++) {
      const list = (await call(`/gists?per_page=100&page=${page}`, token)).json<GistLite[]>();
      found = list.find((g) => gistKindOf(g.files) === 'shiftclock')?.id ?? null;
      if (list.length < 100) break;
    }
    if (found) lines.push('Found your ShiftClock Gist.');
    else {
      const note = JSON.stringify({ app: 'ShiftClock', v: 1, updated: new Date().toISOString(), device: local.deviceName || 'ShiftClock' }, null, 1);
      const body = JSON.stringify({ description: 'ShiftClock sync', public: false, files: { 'shiftclock.json': { content: note } } });
      found = (await call('/gists', token, { method: 'POST', body })).json<{ id: string }>().id;
      lines.push('Created your ShiftClock Gist.');
    }
    local.gistId = found;
    saveLocal();
    lines.push('Connected — syncing now (your Gist is read first, nothing in it is lost).');
    return { ok: true, lines };
  } catch (e) {
    const st = (e as { status?: number }).status;
    lines.push(st === 401 ? 'GitHub rejected the token (expired or mistyped).' : `GitHub: ${(e as Error).message}`);
    return { ok: false, lines };
  }
}
