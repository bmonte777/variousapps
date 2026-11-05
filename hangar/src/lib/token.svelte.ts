// The GitHub token: kept in the device's secure storage only (Android Keystore / Windows
// Credential Manager). Never synced, never written to the Gist or to localStorage.

import { GitHub, GitHubError } from './core/github';
import { http, secureGet, secureSet } from './platform';
import { device, patchDevice } from './settings.svelte';

const KEY = 'github_token';

export const auth = $state({
  loaded: false,
  hasToken: false,
  login: '',
  expires: null as string | null,
  status: '' as string,
  ok: false,
});

let token = '';

export async function loadToken() {
  try {
    token = (await secureGet(KEY)) || '';
  } catch {
    token = '';
  }
  auth.hasToken = !!token;
  auth.login = device.login;
  auth.loaded = true;
}

export function gh(): GitHub {
  return new GitHub(http, token);
}

export function tokenProblem(t: string): string | null {
  const v = t.trim();
  if (!v) return 'Paste the token first.';
  if (/^[0-9a-f]{32}$/i.test(v)) return 'That looks like a Gist ID. The token starts with github_pat_ (or ghp_).';
  if (!/^(github_pat_|ghp_|gho_)/.test(v)) return 'That does not look like a GitHub token — it starts with github_pat_ (or ghp_).';
  return null;
}

export async function saveToken(t: string): Promise<string> {
  const v = t.trim();
  const prob = tokenProblem(v);
  if (prob) throw new Error(prob);
  const test = new GitHub(http, v);
  let login = '';
  try {
    login = (await test.json<{ login: string }>('/user')).login;
  } catch (e) {
    throw new Error(e instanceof GitHubError && e.status === 401 ? 'GitHub turned this token down — it is mistyped, expired or revoked.' : `Could not reach GitHub: ${(e as Error).message}`);
  }
  await secureSet(KEY, v);
  token = v;
  auth.hasToken = true;
  auth.login = login;
  auth.expires = test.rate.tokenExpires;
  patchDevice({ login });
  return login;
}

export async function forgetToken() {
  await secureSet(KEY, '');
  token = '';
  auth.hasToken = false;
  auth.ok = false;
  auth.status = 'No token on this device';
}

export interface AccessCheck {
  label: string;
  ok: boolean | null;
  detail: string;
}

/** Tries each thing Hangar needs (all read-only) and says which token permission is missing. */
export async function checkAccess(): Promise<AccessCheck[]> {
  const g = gh();
  const out: AccessCheck[] = [];
  const tryIt = async (label: string, fn: () => Promise<string>, need: string) => {
    try {
      out.push({ label, ok: true, detail: await fn() });
    } catch (e) {
      const s = e instanceof GitHubError ? e.status : 0;
      out.push({ label, ok: false, detail: s === 403 || s === 404 ? `Missing permission: ${need}` : (e as Error).message });
    }
  };
  await tryIt('Account', async () => {
    const u = await g.json<{ login: string }>('/user');
    auth.login = u.login;
    patchDevice({ login: u.login });
    return `Signed in as ${u.login}`;
  }, 'the token is not valid');
  auth.expires = g.rate.tokenExpires;
  let firstPrivate = '';
  await tryIt('Repositories (public and private)', async () => {
    const r = await g.json<{ full_name: string; private: boolean }[]>('/user/repos?affiliation=owner&per_page=100');
    const priv = r.filter((x) => x.private);
    firstPrivate = priv[0]?.full_name || r[0]?.full_name || '';
    return `${r.length} repos, ${priv.length} private`;
  }, 'Repository access › All repositories');
  if (firstPrivate) {
    await tryIt('Releases and files', async () => {
      await g.json(`/repos/${firstPrivate}/releases?per_page=1`);
      return 'can read';
    }, 'Contents › Read-only');
    await tryIt('Workflow runs', async () => {
      await g.json(`/repos/${firstPrivate}/actions/runs?per_page=1`);
      return 'can read (re-running needs Actions › Read and write)';
    }, 'Actions › Read and write');
  }
  await tryIt('Sync Gist', async () => {
    const gs = await g.json<unknown[]>('/gists?per_page=1');
    return `can read${Array.isArray(gs) ? '' : ''} (saving needs Gists › Read and write)`;
  }, 'Account permissions › Gists › Read and write');
  await tryIt('Actions minutes', async () => {
    const now = new Date();
    await g.json(`/users/${auth.login}/settings/billing/usage/summary?year=${now.getUTCFullYear()}&month=${now.getUTCMonth() + 1}&product=actions`);
    return 'can read';
  }, 'Account permissions › Plan › Read-only');
  auth.ok = out.every((c) => c.ok);
  auth.status = auth.ok ? 'All set' : 'Some permissions are missing';
  return out;
}
