/**
 * Loading missions onto the DJI RC Pro 2 (or any Android DJI Fly device).
 *
 * DJI Fly has no import button. Each waypoint mission lives in
 *   /sdcard/Android/data/dji.go.v5/files/waypoint/<UUID>/<UUID>.kmz   (DJI Fly up to 2025)
 *   /sdcard/Android/data/dji.go.v6/files/waypoint/<UUID>/<UUID>.kmz   (newer DJI Fly)
 * Both folders are searched; each mission is written back to the folder it came from.
 * so the pilot saves one simple placeholder mission per file in DJI Fly, and we replace those
 * KMZs. The Windows app talks to the controller through ADB (USB debugging) — which can reach
 * Android/data even on newer Android versions — or, as a fallback, Windows file transfer (MTP).
 *
 * This module is transport-neutral: it plans and verifies; a Transport does the I/O.
 * Order of operations per upload: stop DJI Fly → back up each placeholder → copy its drone header
 * into our KMZ → write under the placeholder's exact name → read back and compare → restart DJI Fly.
 */
import { headerFromKmz, parseKmz, type WpmlHeader } from './wpml';

/** DJI Fly package names, newest first. */
export const DJI_FLY_PACKAGES = ['dji.go.v6', 'dji.go.v5'] as const;
export const DJI_FLY_PACKAGE = 'dji.go.v5';
export const waypointDir = (pkg: string) => `/sdcard/Android/data/${pkg}/files/waypoint`;
export const WAYPOINT_DIR = waypointDir(DJI_FLY_PACKAGE);
/** The DJI Fly package a mission path belongs to. */
export const packageOf = (path: string) => path.match(/Android\/data\/(dji\.go\.v\d+)\//)?.[1] ?? DJI_FLY_PACKAGE;

export interface RemoteFile { path: string; size: number; mtime: number }

export interface Transport {
  kind: 'adb' | 'mtp';
  /** Every *.kmz under WAYPOINT_DIR (one level of UUID folders). */
  listKmz(): Promise<RemoteFile[]>;
  read(path: string): Promise<Uint8Array>;
  write(path: string, data: Uint8Array): Promise<void>;
  size(path: string): Promise<number>;
  /** ADB only: stop / start DJI Fly. MTP leaves it to the pilot. */
  stopApp?(): Promise<void>;
  startApp?(): Promise<void>;
}

// ---------- ADB command lines (run by the Windows app's bundled adb.exe; the pilot never types them) ----------
export const adb = {
  devices: ['devices', '-l'],
  model: ['shell', 'getprop', 'ro.product.model'],
  android: ['shell', 'getprop', 'ro.build.version.release'],
  /** One line per KMZ: path|size|mtime(epoch s). Toybox find + stat exist on all modern Android builds. */
  listKmz: ['shell', `for d in ${DJI_FLY_PACKAGES.map(waypointDir).join(' ')}; do [ -d "$d" ] && find "$d" -maxdepth 2 -name '*.kmz' -exec stat -c '%n|%s|%Y' {} \\; ; done; true`],
  hasPackage: (pkg: string) => ['shell', 'pm', 'path', pkg],
  pull: (remote: string, local: string) => ['pull', remote, local],
  push: (local: string, remote: string) => ['push', local, remote],
  size: (remote: string) => ['shell', 'stat', '-c', '%s', remote],
  stopApp: (pkg: string = DJI_FLY_PACKAGE) => ['shell', 'am', 'force-stop', pkg],
  startApp: (pkg: string = DJI_FLY_PACKAGE) => ['shell', 'monkey', '-p', pkg, '-c', 'android.intent.category.LAUNCHER', '1'],
} as const;

/** Parse `adb devices -l` → device serials that are authorised. Also reports unauthorised ones. */
export function parseAdbDevices(out: string): { ready: string[]; unauthorized: string[]; offline: string[] } {
  const res = { ready: [] as string[], unauthorized: [] as string[], offline: [] as string[] };
  for (const line of out.split(/\r?\n/).slice(1)) {
    const m = line.trim().match(/^(\S+)\s+(device|unauthorized|offline)\b/);
    if (!m) continue;
    (m[2] === 'device' ? res.ready : m[2] === 'unauthorized' ? res.unauthorized : res.offline).push(m[1]);
  }
  return res;
}

export function parseStatLines(out: string): RemoteFile[] {
  return out.split(/\r?\n/).map((l) => l.trim()).filter((l) => /\|\d+\|\d+$/.test(l))
    .map((l) => { const [path, size, mtime] = l.split('|'); return { path, size: Number(size), mtime: Number(mtime) }; })
    .filter((f) => f.path.endsWith('.kmz'));
}

export interface Slot {
  uuid: string;
  path: string;
  size: number;
  mtime: number;
  waypoints: number | null;
  /** True for a fresh placeholder (DJI Fly-written, few points). */
  placeholder: boolean;
  /** Mission id if a previous MyMavic4 upload is recorded for this slot. */
  ours?: string;
  header?: WpmlHeader;
}

export interface UploadRecord { uuid: string; missionId: string; fileName: string; size: number; sha: string; at: string; backup: string }

/** Read each KMZ to count waypoints and lift its header. Newest first. */
export async function detectSlots(t: Transport, manifest: UploadRecord[] = []): Promise<Slot[]> {
  const files = await t.listKmz();
  const slots: Slot[] = [];
  for (const f of files) {
    const parts = f.path.split('/');
    const uuid = parts[parts.length - 2];
    const name = parts[parts.length - 1].replace(/\.kmz$/i, '');
    if (uuid !== name) continue; // DJI Fly names the file after its folder
    let waypoints: number | null = null, header: WpmlHeader | undefined;
    try {
      const bytes = await t.read(f.path);
      waypoints = parseKmz(bytes).waypoints.length;
      header = headerFromKmz(bytes);
    } catch { /* unreadable: still listed */ }
    const ours = [...manifest].reverse().find((r) => r.uuid === uuid && r.size === f.size)?.missionId;
    slots.push({ uuid, path: f.path, size: f.size, mtime: f.mtime, waypoints, placeholder: !ours && waypoints != null && waypoints <= 10, ours, header });
  }
  return slots.sort((a, b) => b.mtime - a.mtime);
}

export interface Assignment { missionId: string; slot: Slot }

/**
 * Pair missions with slots: by default the N newest placeholders, oldest of them first, so that
 * making the placeholders in mission order (T0, S, D, C1…) lines up automatically. A slot that
 * already holds the same MyMavic4 mission is reused first.
 */
export function autoAssign(missionIds: string[], slots: Slot[]): { assignments: Assignment[]; missing: string[] } {
  const used = new Set<string>();
  const assignments: Assignment[] = [];
  const remaining: string[] = [];
  for (const id of missionIds) {
    const prev = slots.find((s) => s.ours === id && !used.has(s.uuid));
    if (prev) { assignments.push({ missionId: id, slot: prev }); used.add(prev.uuid); } else remaining.push(id);
  }
  const free = slots.filter((s) => s.placeholder && !used.has(s.uuid)).slice(0, remaining.length).sort((a, b) => a.mtime - b.mtime);
  remaining.forEach((id, i) => { if (free[i]) { assignments.push({ missionId: id, slot: free[i] }); used.add(free[i].uuid); } });
  const missing = remaining.slice(free.length);
  assignments.sort((a, b) => missionIds.indexOf(a.missionId) - missionIds.indexOf(b.missionId));
  return { assignments, missing };
}

export async function sha256(data: Uint8Array): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', data as unknown as ArrayBuffer);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export interface UploadHooks {
  /** Build the KMZ for a mission using the placeholder's header. */
  build(missionId: string, header: WpmlHeader | undefined): Uint8Array;
  /** Store a backup of the placeholder; returns where it went. */
  saveBackup(slot: Slot, original: Uint8Array): Promise<string>;
  progress?(msg: string): void;
}

export interface UploadResult { ok: boolean; records: UploadRecord[]; errors: string[]; restarted: boolean }

export async function upload(t: Transport, assignments: Assignment[], hooks: UploadHooks): Promise<UploadResult> {
  const records: UploadRecord[] = [];
  const errors: string[] = [];
  const say = hooks.progress ?? (() => {});
  if (t.stopApp) { say('Closing DJI Fly on the controller…'); await t.stopApp(); }
  for (const a of assignments) {
    try {
      say(`${a.missionId}: backing up placeholder ${a.slot.uuid.slice(0, 8)}…`);
      const original = await t.read(a.slot.path);
      const backup = await hooks.saveBackup(a.slot, original);
      const header = (() => { try { return headerFromKmz(original); } catch { return a.slot.header; } })();
      const data = hooks.build(a.missionId, header);
      say(`${a.missionId}: copying ${data.length.toLocaleString()} bytes…`);
      await t.write(a.slot.path, data);
      const size = await t.size(a.slot.path);
      if (size !== data.length) throw new Error(`size check failed (${size} on the controller, ${data.length} expected)`);
      const back = await t.read(a.slot.path);
      const [h1, h2] = await Promise.all([sha256(data), sha256(back)]);
      if (h1 !== h2) throw new Error('content check failed after copying');
      records.push({ uuid: a.slot.uuid, missionId: a.missionId, fileName: `${a.slot.uuid}.kmz`, size, sha: h1, at: new Date().toISOString(), backup });
      say(`${a.missionId}: verified ✓`);
    } catch (e) {
      errors.push(`${a.missionId}: ${(e as Error).message}`);
    }
  }
  let restarted = false;
  if (t.startApp) { say('Restarting DJI Fly…'); await t.startApp(); restarted = true; }
  return { ok: errors.length === 0, records, errors, restarted };
}

export async function restore(t: Transport, slot: Slot, original: Uint8Array): Promise<void> {
  if (t.stopApp) await t.stopApp();
  await t.write(slot.path, original);
  if ((await t.size(slot.path)) !== original.length) throw new Error('Restore size check failed');
  if (t.startApp) await t.startApp();
}
