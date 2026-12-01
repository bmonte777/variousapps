/**
 * Project sync between the tablet and the PC through a secret Gist (like Mytravels):
 * one file, mymavic4-projects.json, merged project by project — newest edit wins.
 * Controller backups and the upload log stay on the PC that made them.
 */
import { http } from './platform';
import { settings, store, persistProjects, saveSettings, type Project } from './state.svelte';

const FILE = 'mymavic4-projects.json';
const API = 'https://api.github.com';
const hdr = () => ({ Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'MyMavic4', Authorization: `Bearer ${settings.githubToken.trim()}` });

export function merge(local: Project[], remote: Project[]): Project[] {
  const byId = new Map<string, Project>();
  for (const p of [...remote, ...local]) {
    const prev = byId.get(p.id);
    if (!prev || p.updatedAt > prev.updatedAt) byId.set(p.id, p);
  }
  return [...byId.values()];
}

export async function createGist(): Promise<string> {
  const r = await http(`${API}/gists`, { method: 'POST', headers: hdr(), body: JSON.stringify({ description: 'MyMavic4 sync', public: false, files: { [FILE]: { content: JSON.stringify({ projects: store.projects }) } } }) });
  if (!r.ok) throw new Error(`GitHub answered ${r.status}: ${r.text.slice(0, 120)}`);
  const id = r.json<{ id: string }>().id;
  settings.gistId = id;
  saveSettings();
  return id;
}

export async function syncNow(): Promise<{ pulled: number; pushed: number }> {
  if (!settings.githubToken) throw new Error('Add a GitHub token in Settings first.');
  if (!settings.gistId) { await createGist(); return { pulled: 0, pushed: store.projects.length }; }
  const r = await http(`${API}/gists/${settings.gistId.trim()}`, { headers: hdr() });
  if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
  const files = r.json<{ files: Record<string, { content?: string; truncated?: boolean; raw_url?: string }> }>().files;
  let content = files[FILE]?.content ?? '{"projects":[]}';
  if (files[FILE]?.truncated && files[FILE].raw_url) content = (await http(files[FILE].raw_url!)).text;
  const remote: Project[] = JSON.parse(content).projects ?? [];
  const before = new Map(store.projects.map((p) => [p.id, p.updatedAt]));
  const merged = merge(store.projects, remote);
  const pulled = merged.filter((p) => before.get(p.id) !== p.updatedAt).length;
  store.projects = merged;
  persistProjects();
  const w = await http(`${API}/gists/${settings.gistId.trim()}`, { method: 'PATCH', headers: hdr(), body: JSON.stringify({ files: { [FILE]: { content: JSON.stringify({ projects: merged }) } } }) });
  if (!w.ok) throw new Error(`GitHub answered ${w.status} while saving`);
  return { pulled, pushed: merged.length };
}
