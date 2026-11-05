// The app catalogue: discovered apps, what is installed on this device, and updating.

import { changelog, discoverAll, type AppSpec, type ChangeEntry, type GhRepo } from './core/discovery';
import { GitHubError } from './core/github';
import { fetchIcon } from './core/icons';
import { matchWindows, verdictAndroid, verdictWindows, type HangarInstall, type InstalledAndroid, type InstalledWindows, type Verdict } from './core/status';
import { notifyNow } from './notify';
import { downloadFile, installedAndroid, installedWindows, isAndroid, isTauri, Native, openInstaller, platform, setTray } from './platform';
import { device, patchDevice, shared } from './settings.svelte';
import { store } from './store.svelte';
import { auth, gh } from './token.svelte';
import { ui } from './ui.svelte';

const APPS = 'hangar.apps.v1';
const REPOS = 'hangar.repos.v1';
const ICONS = 'hangar.icons.v1';
const MINE = 'hangar.installs.v1';
const SEEN = 'hangar.seen.v1';

function load<T>(k: string, f: T): T {
  try {
    const r = localStorage.getItem(k);
    if (r) return JSON.parse(r) as T;
  } catch {
    /* ignore */
  }
  return f;
}
function save(k: string, v: unknown) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* storage full: icons are the first thing to drop */
    if (k === ICONS) localStorage.removeItem(ICONS);
  }
}

export interface Job {
  phase: 'download' | 'install' | 'permission' | 'error' | 'done';
  received: number;
  total: number;
  message: string;
}

class Catalog {
  apps: AppSpec[] = $state(load<AppSpec[]>(APPS, []));
  repos: GhRepo[] = $state(load<GhRepo[]>(REPOS, []));
  icons: Record<string, string> = $state(load<Record<string, string>>(ICONS, {}));
  android: Record<string, InstalledAndroid> = $state({});
  windows: InstalledWindows[] = $state([]);
  mine: Record<string, HangarInstall> = $state(load<Record<string, HangarInstall>>(MINE, {}));
  scanning = $state(false);
  progress = $state({ stage: '', done: 0, total: 0 });
  errors: string[] = $state([]);
  jobs: Record<string, Job> = $state({});
  changes: Record<string, { loading: boolean; entries: ChangeEntry[]; basis: string; error: string; for: string }> = $state({});

  verdicts: Record<string, Verdict> = $derived.by(() => {
    const out: Record<string, Verdict> = {};
    for (const a of this.apps) {
      if (platform === 'android') out[a.id] = verdictAndroid(a, a.androidId ? this.android[a.androidId] : undefined, this.mine[a.id]);
      else out[a.id] = verdictWindows(a, matchWindows(a, this.windows), this.mine[a.id]);
    }
    return out;
  });

  /** Ordered for the list: pinned first, then updates, then installed, then the rest. */
  ordered: AppSpec[] = $derived.by(() => {
    const pins = store.me.pins;
    const hidden = store.me.hidden;
    const rank = (a: AppSpec) => {
      const v = this.verdicts[a.id];
      if (pins.includes(a.id)) return 0;
      if (v?.state === 'update') return 1;
      if (v?.state === 'current' || v?.state === 'unknown') return 2;
      if (v?.state === 'missing') return 3;
      return 4;
    };
    const q = ui.filter.trim().toLowerCase();
    return this.apps
      .filter((a) => device.showHidden || !hidden.includes(a.id))
      .filter((a) => !q || a.name.toLowerCase().includes(q) || a.repo.toLowerCase().includes(q))
      .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  });

  updatesReady = $derived(this.apps.filter((a) => this.verdicts[a.id]?.state === 'update' && !store.me.hidden.includes(a.id)).length);

  // ------------------------------------------------------------ installed
  async refreshInstalled() {
    try {
      if (isAndroid) {
        const ids = [...new Set(this.apps.map((a) => a.androidId).filter((x): x is string => !!x))];
        this.android = await installedAndroid(ids);
      } else if (isTauri) {
        this.windows = await installedWindows();
      }
    } catch (e) {
      this.errors = [`Could not read installed apps: ${(e as Error).message}`];
    }
    setTray(this.updatesReady ? `Hangar — ${this.updatesReady} update${this.updatesReady === 1 ? '' : 's'} ready` : 'Hangar — all up to date');
  }

  // ------------------------------------------------------------ discovery
  async scan(quiet = false) {
    if (!auth.hasToken) {
      if (!quiet) ui.say('Add a GitHub token in Settings first', 'info');
      return;
    }
    if (this.scanning) return;
    this.scanning = true;
    this.progress = { stage: 'Looking through repositories', done: 0, total: 0 };
    const g = gh();
    try {
      const res = await discoverAll(g, { progress: (stage, done, total) => (this.progress = { stage, done, total }) });
      const before = new Map(this.apps.map((a) => [a.id, a]));
      this.apps = res.apps;
      this.repos = res.repos;
      this.errors = res.errors;
      save(APPS, $state.snapshot(this.apps));
      save(REPOS, $state.snapshot(this.repos));
      patchDevice({ lastScan: Date.now() });
      if (g.rate.tokenExpires !== undefined) {
        auth.expires = g.rate.tokenExpires;
        store.noteToken(auth.login || device.login, g.rate.tokenExpires);
      }
      await this.refreshInstalled();
      await this.announceNew(before);
      await this.pushWatch();
      void this.loadIcons();
      if (!quiet) ui.say(`${res.apps.length} apps in ${res.repos.length} repos`, 'ok');
    } catch (e) {
      const msg = e instanceof GitHubError && e.status === 401 ? 'GitHub turned the token down — check Settings' : `Could not scan: ${(e as Error).message}`;
      this.errors = [msg];
      if (!quiet) ui.say(msg, 'error');
    } finally {
      this.scanning = false;
    }
  }

  /** Windows (while running) and Android (in the foreground): say when a new build has appeared. */
  private async announceNew(before: Map<string, AppSpec>) {
    if (!device.notifyBuilds) return;
    const seen = load<Record<string, string>>(SEEN, {});
    const firstRun = !Object.keys(seen).length;
    for (const a of this.apps) {
      const asset = platform === 'android' ? a.android : a.windows;
      if (!asset) continue;
      const v = this.verdicts[a.id];
      const prev = seen[a.id];
      seen[a.id] = asset.updatedAt;
      if (firstRun || !prev || prev >= asset.updatedAt) continue;
      const watched = v?.state === 'update' || store.me.pins.includes(a.id);
      if (!watched || !before.has(a.id)) continue;
      if (isTauri) await notifyNow(`New build: ${a.name} ${v?.latestText ?? ''}`.trim(), 'Open Hangar to update');
    }
    save(SEEN, seen);
  }

  /** Android: give the background check the list of apps to watch (installed or pinned). */
  async pushWatch() {
    if (!isAndroid) return;
    const apps = this.apps
      .filter((a) => a.android && a.androidId && (this.android[a.androidId]?.installed || store.me.pins.includes(a.id)) && !store.me.hidden.includes(a.id))
      .map((a) => ({
        key: a.id,
        name: a.name,
        repo: a.repo,
        tagRegex: a.tagRegex,
        assetRegex: '\\.apk$',
        androidId: a.androidId,
        versionTemplate: a.versionTemplate || '',
        workflowId: a.workflowId || 0,
        pinned: store.me.pins.includes(a.id),
        lastSeen: a.android!.updatedAt,
      }));
    try {
      await Native.setWatch({ watch: JSON.stringify({ apps }), hours: shared.checkHours, enabled: device.notifyBuilds });
    } catch {
      /* best effort */
    }
  }

  async loadIcons() {
    const g = gh();
    const need = this.apps.filter((a) => a.iconPath && !this.icons[`${a.id}|${a.iconPath}`]);
    for (const a of need) {
      try {
        const d = await fetchIcon(g, a.repo, a.defaultBranch, a.iconPath!);
        if (d) this.icons[`${a.id}|${a.iconPath}`] = d;
      } catch {
        /* keep the monogram */
      }
    }
    if (need.length) save(ICONS, $state.snapshot(this.icons));
  }

  icon(a: AppSpec): string | null {
    return a.iconPath ? this.icons[`${a.id}|${a.iconPath}`] || null : null;
  }

  // ------------------------------------------------------------ what changed
  async loadChanges(a: AppSpec, force = false) {
    const v = this.verdicts[a.id];
    const asset = platform === 'android' ? a.android : a.windows;
    const sig = `${asset?.updatedAt}|${v?.installedBuild}`;
    if (!force && this.changes[a.id]?.for === sig && !this.changes[a.id].error) return;
    this.changes[a.id] = { loading: true, entries: this.changes[a.id]?.entries || [], basis: '', error: '', for: sig };
    try {
      const inst = a.androidId ? this.android[a.androidId] : undefined;
      const at = platform === 'android' ? inst?.lastUpdateTime ?? null : this.mine[a.id]?.at ?? null;
      const res = await changelog(gh(), a, asset, v?.installedBuild ?? null, at, 40);
      this.changes[a.id] = { loading: false, entries: res.entries, basis: res.basis, error: '', for: sig };
    } catch (e) {
      this.changes[a.id] = { loading: false, entries: [], basis: '', error: (e as Error).message, for: sig };
    }
  }

  // ------------------------------------------------------------ update / install
  async install(a: AppSpec) {
    const asset = platform === 'android' ? a.android : a.windows;
    if (!asset) return;
    if (isAndroid) {
      const ok = await Native.canInstall().catch(() => ({ allowed: true }));
      if (!ok.allowed) {
        this.jobs[a.id] = { phase: 'permission', received: 0, total: 0, message: 'Allow Hangar to install apps first' };
        return;
      }
    }
    if (!isAndroid && !isTauri) {
      ui.say('Installing works in the Android and Windows apps', 'info');
      return;
    }
    this.jobs[a.id] = { phase: 'download', received: 0, total: asset.size, message: `Downloading ${asset.name}` };
    try {
      const headers = gh().headers({ Accept: 'application/octet-stream' });
      const file = await downloadFile(asset.apiUrl, asset.name, headers, (p) => {
        const j = this.jobs[a.id];
        if (j) {
          j.received = p.received;
          j.total = p.total || asset.size;
        }
      });
      this.jobs[a.id] = { phase: 'install', received: file.size, total: file.size, message: isAndroid ? 'Opening the Android installer…' : 'Starting the installer…' };
      const r = await openInstaller(file.path);
      if (r.needsPermission) {
        this.jobs[a.id] = { phase: 'permission', received: 0, total: 0, message: 'Allow Hangar to install apps, then tap Update again' };
        return;
      }
      this.mine[a.id] = { assetUpdatedAt: asset.updatedAt, build: asset.build, at: Date.now() };
      save(MINE, $state.snapshot(this.mine));
      this.jobs[a.id] = { phase: 'done', received: file.size, total: file.size, message: isAndroid ? 'Finish in the Android installer' : 'Finish in the installer window' };
      setTimeout(() => this.refreshInstalled(), 8000);
    } catch (e) {
      this.jobs[a.id] = { phase: 'error', received: 0, total: 0, message: (e as Error).message };
    }
  }

  clearJob(id: string) {
    delete this.jobs[id];
  }

  byId(id: string | null) {
    return id ? this.apps.find((a) => a.id === id) || null : null;
  }
}

export const catalog = new Catalog();
