// GitHub access for Recomp Hub (Phase 0).
// Reads are GETs. The one write is createGist(): it makes a NEW, empty Gist for an app that has
// none yet (in that app's own format). Nothing here edits or deletes an existing Gist
// (scripts/test.ts fails the build if PATCH, PUT or DELETE appears in this file).
// The writers (same files, same formats, same merge logic as the standalone apps) arrive in
// Phase 1 (ShiftClock, Kettle) and Phase 2 (LucidField / Recomp).

import { http } from './platform';

const API = 'https://api.github.com';

export class GitHubError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface GistFile {
  filename: string;
  size?: number;
  content?: string;
  truncated?: boolean;
  raw_url?: string;
}

export interface Gist {
  id: string;
  description: string | null;
  updated_at: string;
  files: Record<string, GistFile>;
  owner?: { login: string };
}

function headers(token: string): Record<string, string> {
  const h: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'RecompHub',
  };
  if (token.trim()) h.Authorization = `Bearer ${token.trim()}`;
  return h;
}

async function get(path: string, token: string) {
  return check(await http(path.startsWith('http') ? path : API + path, { headers: headers(token) }));
}

async function check(res: Awaited<ReturnType<typeof http>>) {
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      msg = res.json<{ message?: string }>().message || msg;
    } catch {
      /* ignore */
    }
    throw new GitHubError(res.status, msg);
  }
  return res;
}

export async function whoAmI(token: string): Promise<{ login: string; scopes: string[] | null }> {
  const res = await get('/user', token);
  const s = res.headers['x-oauth-scopes'];
  return { login: res.json<{ login: string }>().login, scopes: s == null ? null : s.split(',').map((x) => x.trim()).filter(Boolean) };
}

/** One Gist with its file list (contents inline unless GitHub truncated them). */
export async function getGist(id: string, token: string): Promise<Gist> {
  return (await get(`/gists/${encodeURIComponent(id.trim())}`, token)).json<Gist>();
}

/** The full text of a file GitHub truncated in the Gist listing (still a GET). */
export async function rawFile(f: GistFile, token: string): Promise<string | null> {
  if (!f.truncated) return f.content ?? null;
  if (!f.raw_url) return null;
  return (await get(f.raw_url, token)).text;
}

/** The token owner's Gists (newest first, up to 1000). Used by "Find my Gists". */
export async function listMyGists(token: string): Promise<Gist[]> {
  const out: Gist[] = [];
  for (let page = 1; page <= 10; page++) {
    const list = (await get(`/gists?per_page=100&page=${page}`, token)).json<Gist[]>();
    out.push(...list);
    if (list.length < 100) break;
  }
  return out;
}

/** Creates a new secret Gist. Used only for an app that has no Gist yet. */
export async function createGist(description: string, files: Record<string, string>, token: string): Promise<Gist> {
  const body = { description, public: false, files: Object.fromEntries(Object.entries(files).map(([n, content]) => [n, { content }])) };
  const res = await check(await http(API + '/gists', { method: 'POST', headers: { ...headers(token), 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
  return res.json<Gist>();
}
