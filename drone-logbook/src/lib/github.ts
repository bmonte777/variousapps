import { blobToBase64, http, httpBytes, type HttpOptions } from './platform';
import { settings } from './settings.svelte';

const API = 'https://api.github.com';

export class GitHubError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function headers(extra: Record<string, string> = {}): Record<string, string> {
  return {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'DroneLogbook',
    ...(settings.githubToken ? { Authorization: `Bearer ${settings.githubToken.trim()}` } : {}),
    ...extra,
  };
}

async function gh(path: string, opts: HttpOptions = {}) {
  const res = await http(API + path, { ...opts, headers: { ...headers(), ...(opts.headers || {}) } });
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

// ---------------- Gist (all logbook entries) ----------------
export interface GistFile {
  filename: string;
  content?: string;
  truncated?: boolean;
  raw_url?: string;
}

export async function readGist(): Promise<Record<string, GistFile>> {
  const res = await gh(`/gists/${settings.gistId.trim()}`);
  const j = res.json<{ files: Record<string, GistFile> }>();
  const files = j.files || {};
  for (const f of Object.values(files)) {
    if (f.truncated && f.raw_url) {
      const r = await http(f.raw_url, { headers: { 'User-Agent': 'DroneLogbook' } });
      f.content = r.text;
      f.truncated = false;
    }
  }
  return files;
}

export async function writeGist(files: Record<string, string | null>) {
  const body: Record<string, { content: string } | null> = {};
  for (const [name, content] of Object.entries(files)) body[name] = content == null ? null : { content };
  await gh(`/gists/${settings.gistId.trim()}`, { method: 'PATCH', body: JSON.stringify({ files: body }), headers: { 'Content-Type': 'application/json' } });
}

// ---------------- Private data repo (tracks, logs, thumbnails) ----------------
function repoPath(path: string) {
  return `/repos/${settings.dataRepo.trim()}/contents/${path.split('/').map(encodeURIComponent).join('/')}`;
}

export async function repoFileSha(path: string): Promise<string | null> {
  try {
    const res = await gh(repoPath(path));
    return res.json<{ sha?: string }>().sha || null;
  } catch (e) {
    if (e instanceof GitHubError && e.status === 404) return null;
    throw e;
  }
}

export async function putRepoFile(path: string, data: Blob) {
  const content = await blobToBase64(data);
  const put = (sha?: string) =>
    gh(repoPath(path), {
      method: 'PUT',
      body: JSON.stringify({ message: `Drone Logbook: ${path}`, content, ...(sha ? { sha } : {}) }),
      headers: { 'Content-Type': 'application/json' },
      timeoutMs: 120000,
    });
  try {
    await put();
  } catch (e) {
    if (e instanceof GitHubError && (e.status === 422 || e.status === 409)) {
      const sha = await repoFileSha(path);
      if (sha) await put(sha);
      else throw e;
    } else throw e;
  }
}

export async function getRepoFile(path: string): Promise<Blob> {
  const res = await httpBytes(API + repoPath(path), headers({ Accept: 'application/vnd.github.raw+json' }));
  if (res.status < 200 || res.status >= 300) throw new GitHubError(res.status, `HTTP ${res.status}`);
  return new Blob([res.data as BlobPart]);
}

export async function deleteRepoFile(path: string) {
  const sha = await repoFileSha(path);
  if (!sha) return;
  await gh(repoPath(path), { method: 'DELETE', body: JSON.stringify({ message: `Drone Logbook: delete ${path}`, sha }), headers: { 'Content-Type': 'application/json' } });
}

export function tokenProblem(): string | null {
  const t = settings.githubToken.trim();
  const g = settings.gistId.trim();
  if (!t) return 'Add a GitHub token in Settings → Sync.';
  if (t === g || /^[0-9a-f]{32}$/i.test(t)) return 'The token box holds the Gist ID. The token starts with ghp_ or github_pat_.';
  if (!/^(ghp_|github_pat_|gho_)/.test(t)) return 'That does not look like a GitHub token (it starts with ghp_ or github_pat_).';
  if (!g) return 'Add the Gist ID in Settings → Sync.';
  if (!/^[0-9a-f]{20,40}$/i.test(g)) return 'The Gist ID is the long code at the end of the Gist link.';
  if (settings.dataRepo && !/^[\w.-]+\/[\w.-]+$/.test(settings.dataRepo.trim())) return 'Data repo must look like owner/name, e.g. bmonte777/drone-logbook-data.';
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
    if (scopes != null && settings.githubToken.startsWith('ghp_')) {
      const list = scopes.split(',').map((s) => s.trim());
      const missing = ['gist', 'repo'].filter((s) => !list.includes(s));
      if (missing.length) lines.push(`Token is missing the "${missing.join('" and "')}" tick.`);
    }
  } catch (e) {
    return e instanceof GitHubError && e.status === 401 ? 'GitHub rejected the token (expired or mistyped).' : `GitHub: ${(e as Error).message}`;
  }
  try {
    await readGist();
    lines.push('Gist: OK.');
  } catch (e) {
    lines.push(e instanceof GitHubError && e.status === 404 ? 'Gist not found — check the Gist ID.' : `Gist: ${(e as Error).message}`);
  }
  if (settings.dataRepo) {
    try {
      await gh(`/repos/${settings.dataRepo.trim()}`);
      lines.push('Data repo: OK.');
    } catch (e) {
      lines.push(e instanceof GitHubError && e.status === 404 ? 'Data repo not found — create it (private) on GitHub first.' : `Data repo: ${(e as Error).message}`);
    }
  } else lines.push('No data repo set — tracks will only be on this device.');
  return lines.join(' ');
}
