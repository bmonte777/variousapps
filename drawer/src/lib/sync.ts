// Settings sync through one secret GitHub Gist, overwritten on every save (no history).
import { SYNCED, settings, save, type Settings } from './settings.svelte';

const FILE = 'drawer-settings.json';

function headers(): HeadersInit {
  return { Authorization: `Bearer ${settings.gistToken}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' };
}

export function syncConfigured(): boolean {
  return !!(settings.gistId && settings.gistToken);
}

function payload(): string {
  const o: Record<string, unknown> = { syncedAt: settings.syncedAt };
  for (const k of SYNCED) o[k] = settings[k];
  return JSON.stringify(o);
}

export async function push(): Promise<void> {
  if (!syncConfigured()) return;
  const r = await fetch(`https://api.github.com/gists/${settings.gistId}`, {
    method: 'PATCH',
    headers: headers(),
    body: JSON.stringify({ files: { [FILE]: { content: payload() } } }),
  });
  if (!r.ok) throw new Error(r.status === 401 || r.status === 404 ? 'GitHub did not accept the Gist ID or token.' : `GitHub answered ${r.status}.`);
}

/** Creates the Gist the first time, using the token alone. */
export async function createGist(): Promise<string> {
  const r = await fetch('https://api.github.com/gists', {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ description: 'Drawer sync', public: false, files: { [FILE]: { content: payload() } } }),
  });
  if (!r.ok) throw new Error(r.status === 401 ? 'GitHub did not accept that token (it needs the gist scope).' : `GitHub answered ${r.status}.`);
  const j = await r.json();
  return j.id as string;
}

/** Pulls the Gist; returns true when newer settings from another device were applied. */
export async function pull(): Promise<boolean> {
  if (!syncConfigured()) return false;
  const r = await fetch(`https://api.github.com/gists/${settings.gistId}`, { headers: headers(), cache: 'no-store' });
  if (!r.ok) throw new Error(r.status === 401 || r.status === 404 ? 'GitHub did not accept the Gist ID or token.' : `GitHub answered ${r.status}.`);
  const j = await r.json();
  const f = j.files?.[FILE];
  if (!f) return false;
  const text: string = f.truncated ? await (await fetch(f.raw_url)).text() : f.content;
  const remote = JSON.parse(text) as Partial<Settings> & { syncedAt?: number };
  if (!remote.syncedAt || remote.syncedAt <= settings.syncedAt) return false;
  for (const k of SYNCED) if (k in remote) (settings as any)[k] = remote[k];
  settings.syncedAt = remote.syncedAt;
  save(false);
  return true;
}
