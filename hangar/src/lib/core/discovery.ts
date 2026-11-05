// Finds every installable app in Bruno's repos and works out, for each, its latest build,
// how to recognise it once installed, and its build status. Platform-neutral (also runs in Node).

import { GitHub, GitHubError } from './github.ts';
import { applyTemplate, buildIn, gradleApplicationId, gradleVersionTemplate, lastNumber, versionIn } from './versions.ts';

// ------------------------------------------------------------------ GitHub shapes (only what is used)
export interface GhRepo {
  name: string;
  full_name: string;
  private: boolean;
  visibility?: string;
  archived: boolean;
  fork: boolean;
  default_branch: string;
  html_url: string;
  pushed_at: string;
  description: string | null;
  owner: { login: string };
}
export interface GhAsset {
  id: number;
  name: string;
  url: string;
  browser_download_url: string;
  size: number;
  updated_at: string;
  created_at: string;
}
export interface GhRelease {
  id: number;
  tag_name: string;
  name: string | null;
  draft: boolean;
  prerelease: boolean;
  html_url: string;
  published_at: string | null;
  created_at: string;
  assets: GhAsset[];
}
export interface GhWorkflow {
  id: number;
  name: string;
  path: string;
  state: string;
  html_url: string;
}
export interface GhRun {
  id: number;
  name: string | null;
  run_number: number;
  workflow_id: number;
  status: string | null; // queued | in_progress | completed …
  conclusion: string | null; // success | failure | cancelled …
  event: string;
  head_branch: string | null;
  head_sha: string;
  html_url: string;
  created_at: string;
  run_started_at?: string;
  updated_at: string;
  display_title?: string;
}
export interface GhCommit {
  sha: string;
  html_url: string;
  commit: { message: string; author: { name: string; date: string } | null; committer: { date: string } | null };
}

// ------------------------------------------------------------------ Hangar's model
export type Platform = 'android' | 'windows';

export interface BuildAsset {
  id: number;
  name: string;
  apiUrl: string;
  browserUrl: string;
  size: number;
  updatedAt: string;
  tag: string;
  releaseUrl: string;
  releaseName: string;
  /** Version text found in the asset name, tag or release name (e.g. Steep-1.0.2.apk → 1.0.2). */
  version: string | null;
  /** Actions run number that made this file, when known. */
  build: number | null;
  runId: number | null;
  headSha: string | null;
}

export type BuildState = 'success' | 'failure' | 'running' | 'cancelled' | 'none';

export interface AppSpec {
  id: string; // "owner/repo" or "owner/repo/folder"
  name: string;
  repo: string;
  repoName: string;
  private: boolean;
  defaultBranch: string;
  folder: string; // '' for a single-app repo
  key: string; // release key: "drone-logbook", "steep", ''
  tagRegex: string; // matches this app's release tags (used by the Android background check)
  androidId: string | null;
  winName: string | null;
  winId: string | null;
  winStaticVersion: string | null; // version written in tauri.conf.json (often a placeholder)
  versionTemplate: string | null; // "1.0.{run}"
  iconPath: string | null;
  workflowId: number | null;
  workflowName: string | null;
  workflowPath: string | null;
  workflowDispatch: boolean | null;
  android: BuildAsset | null;
  windows: BuildAsset | null; // Setup.exe preferred, else .msi, else another .exe
  msi: BuildAsset | null;
  lastRun: { id: number; number: number; state: BuildState; url: string; at: string; sha: string; title: string } | null;
  releaseUrl: string;
  repoUrl: string;
  discoveredAt: number;
}

export interface DiscoveryProgress {
  (stage: string, done: number, total: number): void;
}

const INSTALLABLE = /\.(apk|exe|msi)$/i;

// ------------------------------------------------------------------ small helpers
export function runState(r: Pick<GhRun, 'status' | 'conclusion'> | null | undefined): BuildState {
  if (!r) return 'none';
  if (r.status && r.status !== 'completed') return 'running';
  if (r.conclusion === 'success') return 'success';
  if (r.conclusion === 'cancelled' || r.conclusion === 'skipped') return 'cancelled';
  return 'failure';
}

/** Release tag → the app key it belongs to. "drone-logbook-latest" → "drone-logbook", "steep-v1.0.2" → "steep", "latest" / "v1.0.9" → "". */
export function tagKey(tag: string): string {
  let m = /^(.+?)-latest$/i.exec(tag);
  if (m) return m[1].toLowerCase();
  m = /^(.+?)[-_]v?\d+(?:\.\d+)+$/i.exec(tag);
  if (m) return m[1].toLowerCase();
  return '';
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Sort key for picking which Windows file to offer: Setup.exe, then .msi, then any other .exe (portable last). */
function windowsRank(name: string): number {
  const n = name.toLowerCase();
  if (n.endsWith('.exe') && /setup|install/.test(n)) return 0;
  if (n.endsWith('.msi')) return 1;
  if (n.endsWith('.exe') && !/portable/.test(n)) return 2;
  if (n.endsWith('.exe')) return 3;
  return 9;
}

function toBuildAsset(a: GhAsset, r: GhRelease): BuildAsset {
  return {
    id: a.id,
    name: a.name,
    apiUrl: a.url,
    browserUrl: a.browser_download_url,
    size: a.size,
    updatedAt: a.updated_at,
    tag: r.tag_name,
    releaseUrl: r.html_url,
    releaseName: r.name || r.tag_name,
    version: versionIn(a.name, r.tag_name, r.name),
    build: buildIn(a.name, r.name, r.tag_name),
    runId: null,
    headSha: null,
  };
}

/** Newest file per platform across the releases of one app. */
export function pickAssets(releases: GhRelease[]) {
  type Pair = { a: GhAsset; r: GhRelease };
  const apks: Pair[] = [];
  const wins: Pair[] = [];
  for (const r of releases) {
    if (r.draft) continue;
    for (const a of r.assets) {
      const n = a.name.toLowerCase();
      if (n.endsWith('.apk')) apks.push({ a, r });
      else if (n.endsWith('.exe') || n.endsWith('.msi')) wins.push({ a, r });
    }
  }
  const newest = (list: Pair[]) => list.reduce<Pair | null>((m, x) => (!m || x.a.updated_at > m.a.updated_at ? x : m), null);
  const android = newest(apks);
  // Windows: the newest build, then inside that build (same release, within 15 min) the best file type
  const top = newest(wins);
  let windows: Pair | null = null;
  if (top) {
    const t = Date.parse(top.a.updated_at);
    const sameBuild = wins.filter((x) => x.r.id === top.r.id && Math.abs(Date.parse(x.a.updated_at) - t) < 15 * 60 * 1000);
    windows = sameBuild.sort((x, y) => windowsRank(x.a.name) - windowsRank(y.a.name))[0] || top;
  }
  const msi = newest(wins.filter((x) => x.a.name.toLowerCase().endsWith('.msi')));
  return {
    android: android ? toBuildAsset(android.a, android.r) : null,
    windows: windows ? toBuildAsset(windows.a, windows.r) : null,
    msi: msi ? toBuildAsset(msi.a, msi.r) : null,
  };
}

/**
 * Splits a repo's releases into apps. A repo whose tags name two or more different apps
 * ("drone-logbook-latest", "shiftclock-latest", "steep-v1.0.2") holds several apps;
 * otherwise every release with an installer belongs to the repo's one app.
 */
export function groupReleases(releases: GhRelease[]): Map<string, GhRelease[]> {
  let withFiles = releases.filter((r) => !r.draft && r.assets.some((a) => INSTALLABLE.test(a.name)));
  // "…-test" releases are side channels: use them only when there is nothing else
  const main = withFiles.filter((r) => !/(^|[-_])test([-_]|$)/i.test(r.tag_name));
  if (main.length && main.length < withFiles.length) withFiles = main;
  const keys = new Set(withFiles.map((r) => tagKey(r.tag_name)).filter(Boolean));
  const groups = new Map<string, GhRelease[]>();
  if (keys.size >= 2) {
    for (const r of withFiles) {
      const k = tagKey(r.tag_name);
      if (!k) continue;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k)!.push(r);
    }
  } else if (withFiles.length) {
    groups.set('', withFiles);
  }
  return groups;
}

export function tagRegexFor(key: string, releases: GhRelease[]): string {
  if (!key) {
    const tags = [...new Set(releases.map((r) => r.tag_name))];
    // single-app repo: any of its release tags (versioned tags get a pattern)
    const versioned = tags.filter((t) => /\d+\.\d+/.test(t));
    const fixed = tags.filter((t) => !/\d+\.\d+/.test(t)).map((t) => `^${escapeRe(t)}$`);
    if (versioned.length) fixed.push('^v?\\d+\\.\\d+');
    return fixed.join('|') || '.*';
  }
  return `^${escapeRe(key)}(-latest$|[-_]v?\\d)`;
}

// ------------------------------------------------------------------ reading the app's own config
export interface AppConfig {
  folder: string;
  name: string | null;
  androidId: string | null;
  winName: string | null;
  winId: string | null;
  winStaticVersion: string | null;
  versionTemplate: string | null;
  iconPath: string | null;
}

interface TreeEntry {
  path: string;
  type: string;
}

const CONFIG_FILES = /(^|\/)(capacitor\.config\.(ts|json|js)|tauri\.conf\.json|build\.gradle(\.kts)?|package\.json)$/;

export async function repoTree(gh: GitHub, repo: string, branch: string): Promise<TreeEntry[]> {
  try {
    const t = await gh.json<{ tree: TreeEntry[] }>(`/repos/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
    return (t.tree || []).filter((e) => !e.path.includes('node_modules/') && !e.path.includes('/build/'));
  } catch (e) {
    if (e instanceof GitHubError && (e.status === 404 || e.status === 409)) return [];
    throw e;
  }
}

function depth(p: string) {
  return p.split('/').length;
}

/** Finds the config files that belong to `folder` ('' = whole repo) and reads the IDs out of them. */
export async function readConfig(gh: GitHub, repo: string, branch: string, tree: TreeEntry[], folder: string): Promise<AppConfig> {
  const inFolder = (p: string) => (folder ? p.startsWith(folder + '/') : true);
  const files = tree.filter((e) => e.type === 'blob' && inFolder(e.path) && CONFIG_FILES.test(e.path)).map((e) => e.path);
  const shallowest = (re: RegExp) => files.filter((p) => re.test(p)).sort((a, b) => depth(a) - depth(b) || a.length - b.length)[0];

  const out: AppConfig = { folder, name: null, androidId: null, winName: null, winId: null, winStaticVersion: null, versionTemplate: null, iconPath: null };

  const cap = shallowest(/(^|\/)capacitor\.config\.(ts|json|js)$/);
  const tauri = shallowest(/(^|\/)src-tauri\/tauri\.conf\.json$/) || shallowest(/(^|\/)tauri\.conf\.json$/);
  const appGradle = shallowest(/(^|\/)app\/build\.gradle(\.kts)?$/);
  const pkg = shallowest(/(^|\/)package\.json$/);

  const [capText, tauriText, gradleText, pkgText] = await Promise.all([
    cap ? gh.fileText(repo, cap, branch) : null,
    tauri ? gh.fileText(repo, tauri, branch) : null,
    appGradle ? gh.fileText(repo, appGradle, branch) : null,
    pkg ? gh.fileText(repo, pkg, branch) : null,
  ]);

  if (capText) {
    if (cap!.endsWith('.json')) {
      try {
        const j = JSON.parse(capText);
        out.androidId = j.appId || null;
        out.name = j.appName || null;
      } catch {
        /* ignore */
      }
    } else {
      out.androidId = /appId\s*:\s*['"`]([\w.]+)['"`]/.exec(capText)?.[1] || null;
      out.name = /appName\s*:\s*['"`]([^'"`]+)['"`]/.exec(capText)?.[1] || null;
    }
  }
  if (gradleText) {
    out.androidId ||= gradleApplicationId(gradleText);
    out.versionTemplate = gradleVersionTemplate(gradleText);
  }
  if (tauriText) {
    try {
      const j = JSON.parse(tauriText);
      out.winName = j.productName || j.package?.productName || null;
      out.winId = j.identifier || j.tauri?.bundle?.identifier || null;
      out.winStaticVersion = j.version || j.package?.version || null;
    } catch {
      /* ignore */
    }
  }
  if (pkgText && !out.winName) {
    try {
      const j = JSON.parse(pkgText);
      // Electron builds (electron-builder): the installer registers under productName
      if (j.build || j.devDependencies?.electron || j.dependencies?.electron) {
        out.winName = j.build?.productName || j.productName || null;
        out.winId = j.build?.appId || null;
      }
      out.name ||= j.productName || j.build?.productName || null;
    } catch {
      /* ignore */
    }
  }
  out.name ||= out.winName;
  if (!out.name) {
    const strings = tree
      .filter((e) => e.type === 'blob' && inFolder(e.path) && /src\/main\/res\/values\/strings\.xml$/.test(e.path))
      .map((e) => e.path)
      .sort((a, b) => depth(a) - depth(b))[0];
    const xml = strings ? await gh.fileText(repo, strings, branch) : null;
    const n = xml ? /<string\s+name="app_name"[^>]*>([^<]+)<\/string>/.exec(xml)?.[1] : null;
    if (n && !n.startsWith('@')) out.name = n.trim();
  }

  // 128 px icon: Tauri's, else the Android launcher icon, else any icon.png
  const blobs = tree.filter((e) => e.type === 'blob' && inFolder(e.path)).map((e) => e.path);
  const icon =
    blobs.filter((p) => /src-tauri\/icons\/128x128\.png$/.test(p)).sort((a, b) => depth(a) - depth(b))[0] ||
    blobs.filter((p) => /mipmap-xhdpi\/ic_launcher\.(png|webp)$/.test(p)).sort((a, b) => depth(a) - depth(b))[0] ||
    blobs.filter((p) => /mipmap-xxhdpi\/ic_launcher\.(png|webp)$/.test(p)).sort((a, b) => depth(a) - depth(b))[0] ||
    blobs.filter((p) => /(^|\/)(icon|app-icon|logo)[-_]?(128|256)?\.png$/i.test(p)).sort((a, b) => depth(a) - depth(b))[0] ||
    blobs.filter((p) => /mipmap-anydpi(-v26)?\/ic_launcher\.xml$/.test(p)).sort((a, b) => depth(a) - depth(b))[0] ||
    null;
  out.iconPath = icon;
  return out;
}

/** In a multi-app repo, which top-level folder holds the app with release key `key`? */
export async function folderForKey(gh: GitHub, repo: string, branch: string, tree: TreeEntry[], key: string, nameCache: Map<string, string | null>): Promise<string> {
  const dirs = [...new Set(tree.filter((e) => e.type === 'tree' && !e.path.includes('/') && !e.path.startsWith('.')).map((e) => e.path))];
  const exact = dirs.find((d) => d.toLowerCase() === key);
  if (exact) return exact;
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const loose = dirs.find((d) => norm(d) === norm(key));
  if (loose) return loose;
  for (const d of dirs) {
    if (!nameCache.has(d)) {
      const cfg = await readConfig(gh, repo, branch, tree, d);
      nameCache.set(d, cfg.name);
    }
    const n = nameCache.get(d);
    if (n && norm(n) === norm(key)) return d;
  }
  return '';
}

// ------------------------------------------------------------------ builds
export async function listWorkflows(gh: GitHub, repo: string): Promise<GhWorkflow[]> {
  try {
    return (await gh.json<{ workflows: GhWorkflow[] }>(`/repos/${repo}/actions/workflows?per_page=100`)).workflows || [];
  } catch (e) {
    if (e instanceof GitHubError && (e.status === 404 || e.status === 403)) return [];
    throw e;
  }
}

export async function listRuns(gh: GitHub, repo: string, workflowId?: number | null, perPage = 30, extra = ''): Promise<GhRun[]> {
  const path = workflowId ? `/repos/${repo}/actions/workflows/${workflowId}/runs` : `/repos/${repo}/actions/runs`;
  try {
    return (await gh.json<{ workflow_runs: GhRun[] }>(`${path}?per_page=${perPage}${extra}`)).workflow_runs || [];
  } catch (e) {
    if (e instanceof GitHubError && (e.status === 404 || e.status === 403)) return [];
    throw e;
  }
}

/** The run that produced a file: it started before the upload and finished closest after it. */
export function coveringRun(runs: GhRun[], fileUpdated: string): GhRun | null {
  const at = Date.parse(fileUpdated);
  let best: GhRun | null = null;
  let bestScore = Infinity;
  for (const r of runs) {
    const s = Date.parse(r.run_started_at || r.created_at);
    const e = Date.parse(r.updated_at);
    if (!(s <= at && at <= e + 15 * 60 * 1000)) continue;
    // finishing just after the upload is typical; failed runs rarely publish a file
    const score = Math.abs(e - at) + (r.conclusion && r.conclusion !== 'success' ? 30 * 60 * 1000 : 0);
    if (score < bestScore) {
      best = r;
      bestScore = score;
    }
  }
  return best;
}

function pickWorkflow(workflows: GhWorkflow[], folder: string, key: string, name: string | null): GhWorkflow | null {
  const base = (p: string) => p.split('/').pop()!.replace(/\.ya?ml$/, '').toLowerCase();
  const n = (name || '').toLowerCase();
  const cands = [folder.toLowerCase(), key];
  return (
    workflows.find((w) => cands.includes(base(w.path))) ||
    workflows.find((w) => n && w.name.toLowerCase().includes(n)) ||
    workflows.find((w) => cands.some((c) => c && (base(w.path).includes(c) || w.name.toLowerCase().includes(c)))) ||
    null
  );
}

export async function hasDispatch(gh: GitHub, repo: string, wf: GhWorkflow, branch: string): Promise<boolean | null> {
  const text = await gh.fileText(repo, wf.path, branch).catch(() => null);
  if (text == null) return null;
  return /\bworkflow_dispatch\b/.test(text);
}

// ------------------------------------------------------------------ the whole scan
export interface ScanOptions {
  onlyRepos?: string[]; // limit to these "owner/name"
  progress?: DiscoveryProgress;
  concurrency?: number;
}

async function pool<T, R>(items: T[], n: number, fn: (t: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) {
      const k = i++;
      out[k] = await fn(items[k], k);
    }
  });
  await Promise.all(workers);
  return out;
}

export async function listMyRepos(gh: GitHub): Promise<GhRepo[]> {
  return gh.all<GhRepo>('/user/repos?affiliation=owner&sort=pushed');
}

export async function discoverRepo(gh: GitHub, repo: GhRepo): Promise<AppSpec[]> {
  let releases: GhRelease[] = [];
  try {
    releases = await gh.json<GhRelease[]>(`/repos/${repo.full_name}/releases?per_page=60`);
  } catch (e) {
    if (e instanceof GitHubError && (e.status === 404 || e.status === 403)) return [];
    throw e;
  }
  const groups = groupReleases(releases);
  if (!groups.size) return [];

  const [tree, workflows] = await Promise.all([repoTree(gh, repo.full_name, repo.default_branch), listWorkflows(gh, repo.full_name)]);
  const recentRuns = await listRuns(gh, repo.full_name, null, 100);
  const nameCache = new Map<string, string | null>();
  const multi = groups.size > 1 || [...groups.keys()][0] !== '';
  const apps: AppSpec[] = [];

  for (const [key, rels] of groups) {
    const folder = multi ? await folderForKey(gh, repo.full_name, repo.default_branch, tree, key, nameCache) : '';
    const cfg = await readConfig(gh, repo.full_name, repo.default_branch, tree, folder);
    const { android, windows, msi } = pickAssets(rels);
    const newest = [android, windows].filter(Boolean).sort((a, b) => (a!.updatedAt < b!.updatedAt ? 1 : -1))[0]!;

    // Which workflow builds it? By name for monorepos, else by the run that produced the newest file.
    let wf = multi ? pickWorkflow(workflows, folder, key, cfg.name) : null;
    let runs: GhRun[] = recentRuns;
    if (!wf) {
      const cov = coveringRun(recentRuns, newest.updatedAt);
      if (cov) wf = workflows.find((w) => w.id === cov.workflow_id) || null;
    }
    if (wf) runs = recentRuns.filter((r) => r.workflow_id === wf!.id);
    if (wf && runs.length < 5) runs = await listRuns(gh, repo.full_name, wf.id, 50);

    for (const a of [android, windows, msi]) {
      if (!a) continue;
      const r = coveringRun(runs, a.updatedAt);
      if (r) {
        a.runId = r.id;
        a.headSha = r.head_sha;
        if (a.build == null) a.build = a.version ? lastNumber(a.version) : r.run_number;
      } else if (a.build == null && a.version) a.build = lastNumber(a.version);
      if (!a.version && a.build != null && cfg.versionTemplate && r) a.version = applyTemplate(cfg.versionTemplate, a.build);
    }

    const latestRun = runs.filter((r) => !repo.default_branch || r.head_branch === repo.default_branch || !r.head_branch)[0] || runs[0] || null;
    const name = cfg.name || (key ? key.replace(/(^|[-_])(\w)/g, (_m, s, c) => (s ? ' ' : '') + c.toUpperCase()) : repo.name);
    apps.push({
      id: folder ? `${repo.full_name}/${folder}` : key ? `${repo.full_name}#${key}` : repo.full_name,
      name,
      repo: repo.full_name,
      repoName: repo.name,
      private: repo.private,
      defaultBranch: repo.default_branch,
      folder,
      key,
      tagRegex: tagRegexFor(key, rels),
      androidId: cfg.androidId,
      winName: cfg.winName,
      winId: cfg.winId,
      winStaticVersion: cfg.winStaticVersion,
      versionTemplate: cfg.versionTemplate,
      iconPath: cfg.iconPath,
      workflowId: wf?.id ?? null,
      workflowName: wf?.name ?? null,
      workflowPath: wf?.path ?? null,
      workflowDispatch: null,
      android,
      windows,
      msi,
      lastRun: latestRun
        ? {
            id: latestRun.id,
            number: latestRun.run_number,
            state: runState(latestRun),
            url: latestRun.html_url,
            at: latestRun.updated_at,
            sha: latestRun.head_sha,
            title: latestRun.display_title || latestRun.name || '',
          }
        : null,
      releaseUrl: newest.releaseUrl,
      repoUrl: repo.html_url,
      discoveredAt: Date.now(),
    });
  }
  return apps;
}

export async function discoverAll(gh: GitHub, opts: ScanOptions = {}): Promise<{ repos: GhRepo[]; apps: AppSpec[]; errors: string[] }> {
  const repos = (await listMyRepos(gh)).filter((r) => !opts.onlyRepos || opts.onlyRepos.includes(r.full_name));
  const errors: string[] = [];
  let done = 0;
  opts.progress?.('Looking through repositories', 0, repos.length);
  const results = await pool(repos.filter((r) => !r.archived), opts.concurrency ?? 5, async (r) => {
    try {
      return await discoverRepo(gh, r);
    } catch (e) {
      errors.push(`${r.name}: ${(e as Error).message}`);
      return [];
    } finally {
      opts.progress?.('Looking through repositories', ++done, repos.length);
    }
  });
  const apps = results.flat().sort((a, b) => a.name.localeCompare(b.name));
  return { repos, apps, errors };
}

// ------------------------------------------------------------------ what changed
export interface ChangeEntry {
  sha: string;
  short: string;
  title: string;
  body: string;
  date: string;
  url: string;
  built: boolean; // false = pushed after the latest build, not in any download yet
}

/**
 * Commit messages touching the app's folder since the installed build.
 * `installedBuild` is the run number the installed copy came from (Android versionCode),
 * `installedAt` is the fallback when that run cannot be found (install time).
 */
export async function changelog(
  gh: GitHub,
  app: Pick<AppSpec, 'repo' | 'folder' | 'defaultBranch' | 'workflowId'>,
  latest: Pick<BuildAsset, 'headSha' | 'updatedAt'> | null,
  installedBuild: number | null,
  installedAt: number | null,
  limit = 40,
): Promise<{ entries: ChangeEntry[]; since: string | null; basis: 'build' | 'date' | 'recent' }> {
  let sinceSha: string | null = null;
  let since: string | null = null;
  let basis: 'build' | 'date' | 'recent' = 'recent';
  if (installedBuild != null && app.workflowId) {
    const runs = await gh.all<GhRun>(`/repos/${app.repo}/actions/workflows/${app.workflowId}/runs?status=completed`, 'workflow_runs', 3).catch(() => [] as GhRun[]);
    const r = runs.find((x) => x.run_number === installedBuild);
    if (r) {
      sinceSha = r.head_sha;
      const c = await gh.json<GhCommit>(`/repos/${app.repo}/commits/${r.head_sha}`).catch(() => null);
      since = c?.commit.committer?.date || c?.commit.author?.date || r.created_at;
      basis = 'build';
    }
  }
  if (!since && installedAt) {
    since = new Date(installedAt - 60 * 60 * 1000).toISOString();
    basis = 'date';
  }
  const q = new URLSearchParams({ sha: app.defaultBranch, per_page: String(limit) });
  if (app.folder) q.set('path', app.folder);
  if (since) q.set('since', since);
  const commits = await gh.json<GhCommit[]>(`/repos/${app.repo}/commits?${q}`);
  const latestDate = latest?.headSha ? await commitDate(gh, app.repo, latest.headSha) : null;
  const entries: ChangeEntry[] = [];
  for (const c of commits) {
    if (sinceSha && c.sha === sinceSha) break;
    const date = c.commit.committer?.date || c.commit.author?.date || '';
    const [title, ...rest] = c.commit.message.split('\n');
    entries.push({
      sha: c.sha,
      short: c.sha.slice(0, 7),
      title: title.trim(),
      body: rest.join('\n').trim(),
      date,
      url: c.html_url,
      built: latest?.headSha ? c.sha === latest.headSha || (latestDate ? date <= latestDate : true) : true,
    });
  }
  if (basis === 'recent') return { entries: entries.slice(0, 8), since, basis };
  return { entries, since, basis };
}

async function commitDate(gh: GitHub, repo: string, sha: string): Promise<string | null> {
  const c = await gh.json<GhCommit>(`/repos/${repo}/commits/${sha}`).catch(() => null);
  return c?.commit.committer?.date || c?.commit.author?.date || null;
}
