/**
 * Stand-in for @tauri-apps/api/core: the commands the app's Rust side provides (DGT LiDAR, adb),
 * done in Node, so the app's own lidar.ts and adb.ts run unchanged.
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as dgt from '../dgt';
import { adbCandidates } from '../config';

interface AdbOut { code: number; stdout: string; stderr: string }

let adbPath: string | null = null;

function runAdb(args: string[]): Promise<AdbOut> {
  const tryPath = (p: string) => new Promise<AdbOut>((resolve, reject) => {
    execFile(p, args, { windowsHide: true, maxBuffer: 256 * 1024 * 1024, timeout: 180_000 }, (err, stdout, stderr) => {
      const e = err as (NodeJS.ErrnoException & { code?: number | string }) | null;
      if (e && (e.code === 'ENOENT' || e.code === 'EACCES')) return reject(e);
      resolve({ code: e ? (typeof e.code === 'number' ? e.code : 1) : 0, stdout: String(stdout), stderr: String(stderr) });
    });
  });
  return (async () => {
    const list = adbPath ? [adbPath] : adbCandidates();
    let last: unknown = null;
    for (const p of list) {
      try { const out = await tryPath(p); adbPath = p; return out; } catch (e) { last = e; }
    }
    throw new Error(`could not start adb (${(last as Error)?.message ?? 'not found'}). MyMavic4 for Windows installs it; reinstall the app if it is missing.`);
  })();
}

const tmp = (tag: string) => path.join(os.tmpdir(), `mymavic4-mcp-${tag}-${process.hrtime.bigint()}.kmz`);

export async function invoke<T>(cmd: string, args?: Record<string, unknown> | Uint8Array, options?: { headers: Record<string, string> }): Promise<T> {
  const a = (args ?? {}) as Record<string, unknown>;
  switch (cmd) {
    case 'dgt_login': await dgt.checkLogin(String(a.user), String(a.password)); return undefined as T;
    case 'dgt_search': return (await dgt.search(String(a.user), String(a.password), a.bbox as number[], String(a.collection))) as T;
    case 'dgt_tile': {
      const b = await dgt.tile(String(a.user), String(a.password), String(a.url), String(a.name));
      return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as T;
    }
    case 'dgt_cache_info': return dgt.cacheInfo() as T;
    case 'dgt_cache_clear': return undefined as T;
    case 'adb_run': return (await runAdb(a.args as string[])) as T;
    case 'adb_pull_bytes': {
      const file = tmp('pull');
      const o = await runAdb(['-s', String(a.serial), 'pull', String(a.remote), file]);
      if (o.code !== 0) { fs.rmSync(file, { force: true }); throw new Error(`could not read ${a.remote}: ${o.stderr.trim()}`); }
      const b = fs.readFileSync(file);
      fs.rmSync(file, { force: true });
      return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as T;
    }
    case 'adb_push_bytes': {
      const data = args as Uint8Array;
      const serial = decodeURIComponent(options?.headers['x-serial'] ?? '');
      const remote = decodeURIComponent(options?.headers['x-remote'] ?? '');
      const file = tmp('push');
      fs.writeFileSync(file, data);
      try {
        const o = await runAdb(['-s', serial, 'push', file, remote]);
        if (o.code !== 0) throw new Error(`could not write ${remote}: ${o.stderr.trim()}`);
      } finally { fs.rmSync(file, { force: true }); }
      return undefined as T;
    }
    default:
      throw new Error(`${cmd} is only available in the MyMavic4 app (use the app for Windows file transfer loading).`);
  }
}
