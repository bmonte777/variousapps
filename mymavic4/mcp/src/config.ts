/**
 * Where MyMavic4 for Claude keeps and finds things on the PC, and which settings it uses.
 *
 * The Windows app writes its settings and project list into a small shared folder
 * (%APPDATA%\pt.brunomonte.mymavic4\claude); plans made here go into that folder's inbox and the
 * app imports them. LiDAR tiles and controller backups use the app's own folders, so both sides
 * share them.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const IS_WIN = process.platform === 'win32';
export const APP_ID = 'pt.brunomonte.mymavic4';

const home = os.homedir();
const roaming = process.env.APPDATA || (IS_WIN ? path.join(home, 'AppData', 'Roaming') : path.join(home, '.config'));
const local = process.env.LOCALAPPDATA || (IS_WIN ? path.join(home, 'AppData', 'Local') : path.join(home, '.cache'));

const bridge = process.env.MM4_BRIDGE_DIR || path.join(roaming, APP_ID, 'claude');

export const paths = {
  bridge,
  inbox: path.join(bridge, 'inbox'),
  appSettings: path.join(bridge, 'settings.json'),
  appProjects: path.join(bridge, 'projects.json'),
  uploads: path.join(bridge, 'uploads.json'),
  backups: process.env.MM4_BACKUP_DIR || path.join(roaming, APP_ID, 'backups'),
  lidarCache: process.env.MM4_LIDAR_CACHE || path.join(local, APP_ID, 'dgt-lidar'),
  output: () => { const v = process.env.MM4_OUTPUT_DIR?.trim(); return v && !v.startsWith('${') ? v : path.join(home, 'Documents', 'MyMavic4 Missions'); },
};

/** adb.exe: the one installed with MyMavic4 first, then one on PATH. */
export function adbCandidates(): string[] {
  const list = [
    process.env.MM4_ADB,
    path.join(local, 'MyMavic4', 'adb', IS_WIN ? 'adb.exe' : 'adb'),
    process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'MyMavic4', 'adb', 'adb.exe'),
  ].filter((p): p is string => !!p && fs.existsSync(p));
  return [...list, IS_WIN ? 'adb.exe' : 'adb'];
}

export interface AppSettingsFile {
  maptilerKey?: string;
  dgtUser?: string;
  dgtPassword?: string;
  lidarRes?: '2m' | '50cm';
  lidarAuto?: boolean;
  nds?: number[];
  cpl?: boolean;
  fps?: number;
  defaults?: Record<string, unknown>;
  presets?: { name: string; options: Record<string, unknown> }[];
  savedAt?: string;
}

export function readJson<T>(file: string, fallback: T): T {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) as T; } catch { return fallback; }
}

/** Write a file in one go (temporary file, then rename), so the app never reads half a file. */
export function writeJsonAtomic(file: string, data: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 1));
  fs.renameSync(tmp, file);
}

/** Settings from the app (when it has shared them), with anything set in Claude's extension settings on top. */
export function loadAppSettings(): { file: AppSettingsFile; fromApp: boolean } {
  const file = readJson<AppSettingsFile>(paths.appSettings, {});
  const fromApp = fs.existsSync(paths.appSettings);
  // Empty, or left as an unfilled ${user_config…} placeholder by the host: use the app's value.
  const env = (k: string) => { const v = process.env[k]?.trim(); return v && !v.startsWith('${') ? v : undefined; };
  const merged: AppSettingsFile = {
    ...file,
    ...(env('MM4_DGT_USER') ? { dgtUser: env('MM4_DGT_USER') } : {}),
    ...(env('MM4_DGT_PASSWORD') ? { dgtPassword: env('MM4_DGT_PASSWORD') } : {}),
    ...(env('MM4_MAPTILER_KEY') ? { maptilerKey: env('MM4_MAPTILER_KEY') } : {}),
    ...(env('MM4_LIDAR_RES') === '50cm' || env('MM4_LIDAR_RES') === '2m' ? { lidarRes: env('MM4_LIDAR_RES') as '2m' | '50cm' } : {}),
  };
  return { file: merged, fromApp };
}
