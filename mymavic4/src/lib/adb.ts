/**
 * Controller connection over ADB, through the Windows app's bundled adb.exe (Rust side:
 * src-tauri/src/adb.rs). Implements the engine's Transport so detect/pair/upload/verify live in
 * the engine and are covered by its tests.
 */
import { adb, DJI_FLY_PACKAGES, parseAdbDevices, parseStatLines, type Transport } from './engine';
import { isTauri } from './platform';

interface AdbOut { code: number; stdout: string; stderr: string }

async function invoke<T>(cmd: string, args?: Record<string, unknown> | Uint8Array, options?: { headers: Record<string, string> }): Promise<T> {
  if (!isTauri) throw new Error('The controller connection works in the Windows app only.');
  const { invoke: inv } = await import('@tauri-apps/api/core');
  return inv<T>(cmd, args as never, options);
}

export async function adbRun(args: readonly string[], serial?: string): Promise<AdbOut> {
  return invoke<AdbOut>('adb_run', { args: serial ? ['-s', serial, ...args] : [...args] });
}

export type ControllerState =
  | { state: 'no-adb'; detail: string }
  | { state: 'none' }
  | { state: 'unauthorized'; serial: string }
  | { state: 'ready'; serial: string; model: string; android: string; djiFly: boolean; packages: string[] };

export async function findController(): Promise<ControllerState> {
  let out: AdbOut;
  try { out = await adbRun(adb.devices); } catch (e) { return { state: 'no-adb', detail: (e as Error).message ?? String(e) }; }
  if (out.code !== 0) return { state: 'no-adb', detail: out.stderr || out.stdout };
  const d = parseAdbDevices(out.stdout);
  if (d.ready.length) {
    const serial = d.ready[0];
    const [model, android, ...pk] = await Promise.all([
      adbRun(adb.model, serial), adbRun(adb.android, serial),
      ...DJI_FLY_PACKAGES.map((p) => adbRun(adb.hasPackage(p), serial)),
    ]);
    const packages = DJI_FLY_PACKAGES.filter((_, i) => pk[i].stdout.includes('package:'));
    return { state: 'ready', serial, model: model.stdout.trim() || 'Android device', android: android.stdout.trim(), djiFly: packages.length > 0, packages: [...packages] };
  }
  if (d.unauthorized.length) return { state: 'unauthorized', serial: d.unauthorized[0] };
  return { state: 'none' };
}

export function adbTransport(serial: string, packages: string[] = [...DJI_FLY_PACKAGES]): Transport {
  return {
    kind: 'adb',
    async listKmz() {
      const out = await adbRun(adb.listKmz, serial);
      return parseStatLines(out.stdout);
    },
    async read(path) {
      const buf = await invoke<ArrayBuffer>('adb_pull_bytes', { serial, remote: path });
      return new Uint8Array(buf);
    },
    async write(path, data) {
      await invoke<void>('adb_push_bytes', data, { headers: { 'x-serial': serial, 'x-remote': encodeURIComponent(path) } });
    },
    async size(path) {
      const out = await adbRun(adb.size(path), serial);
      const n = Number(out.stdout.trim());
      if (!Number.isFinite(n)) throw new Error(out.stderr || 'could not read the file size');
      return n;
    },
    async stopApp() { for (const p of packages) await adbRun(adb.stopApp(p), serial); },
    async startApp() { if (packages[0]) await adbRun(adb.startApp(packages[0]), serial); },
  };
}

// ---------- Windows file transfer (MTP) fallback ----------
const enc = encodeURIComponent, dec = decodeURIComponent;
const mtpPath = (dev: string, stor: string, uuid: string) => `mtp://${enc(dev)}/${enc(stor)}/${uuid}/${uuid}.kmz`;
function mtpParts(path: string) {
  const [, , dev, stor, uuid] = path.split('/');
  return { dev: dec(dev), stor: dec(stor), uuid };
}

export function mtpTransport(): Transport & { devices(): Promise<string[]> } {
  const list = async () => {
    const out = await invoke<string>('mtp_list');
    return out.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
      const [dev, stor, uuid, size, mtime] = l.split('|');
      return { dev, stor, path: mtpPath(dev, stor, uuid), size: Number(size), mtime: Number(mtime) };
    });
  };
  return {
    kind: 'mtp',
    async devices() { return [...new Set((await list()).map((f) => `${f.dev} › ${f.stor}`))]; },
    async listKmz() { return (await list()).map(({ path, size, mtime }) => ({ path, size, mtime })); },
    async read(path) { const p = mtpParts(path); return new Uint8Array(await invoke<ArrayBuffer>('mtp_read', { dev: p.dev, stor: p.stor, uuid: p.uuid })); },
    async write(path, data) { const p = mtpParts(path); await invoke<void>('mtp_write', data, { headers: { 'x-dev': enc(p.dev), 'x-stor': enc(p.stor), 'x-uuid': enc(p.uuid) } }); },
    async size(path) { const f = (await list()).find((x) => x.path === path); if (!f) throw new Error('file not found after copying'); return f.size; },
  };
}
