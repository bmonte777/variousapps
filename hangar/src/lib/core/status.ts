// Installed copy vs latest build → what Hangar should say on the card.

import type { AppSpec, BuildAsset, Platform } from './discovery.ts';
import { compareVersions, lastNumber } from './versions.ts';

export interface InstalledAndroid {
  installed: boolean;
  versionName?: string | null;
  versionCode?: number | null;
  firstInstallTime?: number;
  lastUpdateTime?: number;
}

export interface InstalledWindows {
  installed: boolean;
  displayName?: string;
  displayVersion?: string;
  installDate?: string; // yyyymmdd
  scope?: string;
}

/** What Hangar itself installed on this device (fallback when a version says nothing). */
export interface HangarInstall {
  assetUpdatedAt: string;
  build: number | null;
  at: number;
}

export type UpdateState = 'current' | 'update' | 'missing' | 'unknown' | 'nobuild';

export interface Verdict {
  state: UpdateState;
  installedText: string; // "1.0.56" / "build 14" / "not installed"
  latestText: string; // "1.0.57" / "build 15"
  installedBuild: number | null;
  latestBuild: number | null;
  how: 'build number' | 'version' | 'install date' | 'Hangar install' | 'none';
}

export function latestFor(app: AppSpec, p: Platform): BuildAsset | null {
  return p === 'android' ? app.android : app.windows;
}

function latestText(a: BuildAsset): string {
  if (a.version && !/^build/.test(a.version)) return a.version;
  if (a.build != null) return `build ${a.build}`;
  return a.version || '—';
}

export function verdictAndroid(app: AppSpec, inst: InstalledAndroid | undefined, mine?: HangarInstall): Verdict {
  const a = app.android;
  if (!a) {
    return { state: 'nobuild', installedText: inst?.installed ? inst.versionName || '?' : 'not installed', latestText: 'no Android build', installedBuild: inst?.versionCode ?? null, latestBuild: null, how: 'none' };
  }
  const lt = latestText(a);
  if (!inst?.installed) return { state: 'missing', installedText: 'not installed', latestText: lt, installedBuild: null, latestBuild: a.build, how: 'none' };
  const code = inst.versionCode ?? null;
  const name = inst.versionName || (code != null ? `build ${code}` : '?');
  const base = { installedText: name, latestText: lt, installedBuild: code, latestBuild: a.build };
  // 1) Actions run number = versionCode (true for all of Bruno's Gradle files)
  if (a.build != null && code != null && code > 0) {
    return { ...base, state: code < a.build ? 'update' : 'current', how: 'build number' };
  }
  // 2) dotted versions
  const cmp = compareVersions(inst.versionName, a.version);
  if (cmp != null && a.version && inst.versionName && /\d+\.\d+\.\d+/.test(inst.versionName)) {
    return { ...base, state: cmp < 0 ? 'update' : 'current', how: 'version' };
  }
  // 3) Hangar installed it itself
  if (mine) return { ...base, state: mine.assetUpdatedAt < a.updatedAt ? 'update' : 'current', how: 'Hangar install' };
  // 4) install time vs file time
  if (inst.lastUpdateTime) {
    const fileT = Date.parse(a.updatedAt);
    return { ...base, state: inst.lastUpdateTime + 10 * 60 * 1000 < fileT ? 'update' : 'current', how: 'install date' };
  }
  return { ...base, state: 'unknown', how: 'none' };
}

export function verdictWindows(app: AppSpec, inst: InstalledWindows | undefined, mine?: HangarInstall): Verdict {
  const a = app.windows;
  if (!a) {
    return { state: 'nobuild', installedText: inst?.installed ? inst.displayVersion || '?' : 'not installed', latestText: 'no Windows build', installedBuild: null, latestBuild: null, how: 'none' };
  }
  const lt = latestText(a);
  if (!inst?.installed) return { state: 'missing', installedText: 'not installed', latestText: lt, installedBuild: null, latestBuild: a.build, how: 'none' };
  const dv = inst.displayVersion || '';
  const placeholder = !dv || (app.winStaticVersion != null && dv === app.winStaticVersion && a.version !== dv);
  const ib = placeholder ? null : lastNumber(dv);
  const base = { installedText: dv || '?', latestText: lt, installedBuild: ib, latestBuild: a.build };
  // 1) a real version in the file / tag (e.g. Steep 1.0.2)
  if (!placeholder && a.version && !/^build/.test(a.version)) {
    const c = compareVersions(dv, a.version);
    if (c != null) return { ...base, state: c < 0 ? 'update' : 'current', how: 'version' };
  }
  // 2) the build workflow stamps 1.0.<run> into the installer
  if (!placeholder && ib != null && a.build != null) return { ...base, state: ib < a.build ? 'update' : 'current', how: 'build number' };
  // 3) Hangar installed it itself
  if (mine) return { ...base, state: mine.assetUpdatedAt < a.updatedAt ? 'update' : 'current', how: 'Hangar install' };
  // 4) InstallDate (yyyymmdd) vs the file's day
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(inst.installDate || '');
  if (m) {
    const installedDay = `${m[1]}-${m[2]}-${m[3]}`;
    return { ...base, state: installedDay < a.updatedAt.slice(0, 10) ? 'update' : 'current', how: 'install date' };
  }
  return { ...base, state: 'unknown', how: 'none' };
}

/** Finds an app's entry among the uninstall keys: by product name, then by identifier. */
export function matchWindows(app: Pick<AppSpec, 'winName' | 'winId' | 'name'>, entries: InstalledWindows[]): InstalledWindows | undefined {
  const norm = (s: string | null | undefined) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const want = [app.winName, app.name].map(norm).filter(Boolean);
  return (
    entries.find((e) => want.includes(norm(e.displayName))) ||
    entries.find((e) => app.winId && norm(e.displayName) === norm(app.winId)) ||
    entries.find((e) => want.some((w) => w.length > 4 && norm(e.displayName).startsWith(w)))
  );
}
