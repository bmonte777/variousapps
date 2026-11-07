import { http, type HttpOptions } from './platform';
import { settings } from './settings.svelte';

const API = 'https://api.github.com';

export class GitHubError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

function headers(withToken = true): Record<string, string> {
  return {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'Kettle',
    ...(withToken && settings.githubToken ? { Authorization: `Bearer ${settings.githubToken.trim()}` } : {}),
  };
}

async function gh(path: string, opts: HttpOptions = {}, withToken = true) {
  const res = await http(API + path, { ...opts, headers: { ...headers(withToken), ...(opts.headers || {}) } });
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

export interface GistFile {
  filename: string;
  content?: string;
  truncated?: boolean;
  raw_url?: string;
}

/** Any gist by ID. Secret gists can be read by ID; the token is used when there is one. */
export async function readGistById(id: string): Promise<Record<string, GistFile>> {
  const withToken = !!settings.githubToken.trim();
  let res;
  try {
    res = await gh(`/gists/${id.trim()}`, {}, withToken);
  } catch (e) {
    // a token without the gist scope can still read without it
    if (withToken && e instanceof GitHubError && e.status === 401) res = await gh(`/gists/${id.trim()}`, {}, false);
    else throw e;
  }
  const files = res.json<{ files: Record<string, GistFile> }>().files || {};
  for (const f of Object.values(files)) {
    if (f.truncated && f.raw_url) {
      const r = await http(f.raw_url, { headers: { 'User-Agent': 'Kettle' } });
      f.content = r.text;
      f.truncated = false;
    }
  }
  return files;
}

export function readGist() {
  return readGistById(settings.gistId);
}

export async function writeGist(files: Record<string, string | null>) {
  const body: Record<string, { content: string } | null> = {};
  for (const [name, content] of Object.entries(files)) body[name] = content == null ? null : { content };
  await gh(`/gists/${settings.gistId.trim()}`, { method: 'PATCH', body: JSON.stringify({ files: body }), headers: { 'Content-Type': 'application/json' } });
}

export function tokenProblem(): string | null {
  const t = settings.githubToken.trim();
  const g = settings.gistId.trim();
  if (!t) return 'Add a GitHub token in Settings → Sync.';
  if (t === g || /^[0-9a-f]{32}$/i.test(t)) return 'The token box holds the Gist ID. The token starts with ghp_ or github_pat_.';
  if (!/^(ghp_|github_pat_|gho_)/.test(t)) return 'That does not look like a GitHub token (it starts with ghp_ or github_pat_).';
  if (!g) return 'Add the Gist ID in Settings → Sync.';
  if (!/^[0-9a-f]{20,40}$/i.test(g)) return 'The Gist ID is the long code at the end of the Gist link.';
  return null;
}

export async function checkAccess(): Promise<string> {
  const prob = tokenProblem();
  if (prob) return prob;
  const lines: string[] = [];
  try {
    const res = await gh('/user');
    lines.push(`Signed in as ${res.json<{ login: string }>().login}.`);
    const scopes = res.headers['x-oauth-scopes'];
    if (scopes != null && settings.githubToken.startsWith('ghp_') && !scopes.split(',').map((s) => s.trim()).includes('gist')) lines.push('Token is missing the "gist" tick.');
  } catch (e) {
    return e instanceof GitHubError && e.status === 401 ? 'GitHub rejected the token (expired or mistyped).' : `GitHub: ${(e as Error).message}`;
  }
  try {
    await readGist();
    lines.push('Gist: OK.');
  } catch (e) {
    lines.push(e instanceof GitHubError && e.status === 404 ? 'Gist not found — check the Gist ID.' : `Gist: ${(e as Error).message}`);
  }
  return lines.join(' ');
}
