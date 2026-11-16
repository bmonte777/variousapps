// Recomp Hub: Kettle's Gist access goes through the hub — the hub's token and the Kettle Gist
// that Connect found or created. Every write is checked by src/lib/guard.ts first.
// (The roster no longer comes from a Gist: the Workouts module reads ShiftClock's in memory.)

import { GitHubError, type GistFile } from '../../../lib/github';
import { readGist as readShared, writeGist as writeShared } from '../../../lib/gistio';
import { L } from '../../../lib/tr.svelte';
import { settings } from './settings.svelte';

export { GitHubError, type GistFile };

export function readGist(): Promise<Record<string, GistFile>> {
  return readShared('kettle');
}

export function writeGist(files: Record<string, string | null>): Promise<void> {
  return writeShared('kettle', files).then(() => undefined);
}

export function tokenProblem(): string | null {
  const t = settings.githubToken.trim();
  const g = settings.gistId.trim();
  if (!t) return L('Paste your GitHub token in Settings › Sync and tap Connect.');
  if (!/^(ghp_|github_pat_|gho_)/.test(t)) return L('That does not look like a GitHub token (it starts with ghp_ or github_pat_).');
  if (!g || !/^[0-9a-f]{20,40}$/i.test(g)) return L('Tap Connect in Settings › Sync to find the Kettle Gist.');
  return null;
}
