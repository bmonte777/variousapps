/**
 * Platform layer. Windows (Tauri): native HTTP, file dialogs and the bundled adb.exe.
 * Browser (development only): fetch and downloads. Android (tablet) is added in a later phase.
 */
export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
export const platformName = isTauri ? 'Windows' : 'Browser';

export interface HttpOptions { method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'; headers?: Record<string, string>; body?: string; timeoutMs?: number }
export interface HttpResult { status: number; ok: boolean; text: string; json<T = unknown>(): T }

async function fetcher(): Promise<typeof fetch> {
  return isTauri ? ((await import('@tauri-apps/plugin-http')).fetch as typeof fetch) : fetch;
}

export async function http(url: string, opts: HttpOptions = {}): Promise<HttpResult> {
  const f = await fetcher();
  const headers = { ...(opts.headers ?? {}) };
  if (isTauri) headers.Origin = ''; // send no Origin header (some APIs refuse a foreign one)
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), opts.timeoutMs ?? 45000);
  try {
    const res = await f(url, { method: opts.method ?? 'GET', headers, body: opts.body, signal: ctl.signal, cache: 'no-store' });
    const text = await res.text();
    return { status: res.status, ok: res.ok, text, json: <T,>() => JSON.parse(text) as T };
  } finally {
    clearTimeout(timer);
  }
}

export async function httpBytes(url: string): Promise<Uint8Array> {
  const f = await fetcher();
  const res = await f(url, { headers: isTauri ? { Origin: '' } : {} });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

export interface OutFile { name: string; data: Uint8Array | string }

/** Ask for a folder and write all files there. Returns the folder path (or "Downloads" in the browser). */
export async function saveFilesToFolder(files: OutFile[], suggested: string): Promise<string> {
  if (isTauri) {
    const { open } = await import('@tauri-apps/plugin-dialog');
    const { writeFile, mkdir } = await import('@tauri-apps/plugin-fs');
    const dir = await open({ directory: true, title: 'Choose where to save the mission pack' });
    if (!dir || Array.isArray(dir)) throw new Error('cancelled');
    const target = `${dir}\\${suggested}`;
    await mkdir(target, { recursive: true });
    for (const f of files) await writeFile(`${target}\\${f.name}`, typeof f.data === 'string' ? new TextEncoder().encode(f.data) : f.data);
    return target;
  }
  for (const f of files) {
    const url = URL.createObjectURL(new Blob([f.data as BlobPart]));
    const a = document.createElement('a');
    a.href = url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  return 'Downloads';
}

/** App data folder for controller backups (Windows: %APPDATA%\pt.brunomonte.mymavic4\backups). */
export async function backupDir(): Promise<string | null> {
  if (!isTauri) return null;
  const { appDataDir, join } = await import('@tauri-apps/api/path');
  return join(await appDataDir(), 'backups');
}

export async function writeBackup(name: string, data: Uint8Array): Promise<string> {
  const dir = await backupDir();
  if (!dir) {
    localStorage.setItem(`mm4-backup-${name}`, btoa(String.fromCharCode(...data)));
    return `browser storage › ${name}`;
  }
  const { writeFile, mkdir } = await import('@tauri-apps/plugin-fs');
  await mkdir(dir, { recursive: true });
  const path = `${dir}\\${name}`;
  await writeFile(path, data);
  return path;
}

export async function readBackup(path: string): Promise<Uint8Array> {
  if (!isTauri) {
    const b = localStorage.getItem(`mm4-backup-${path.split(' › ').pop()}`) ?? '';
    return Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
  }
  const { readFile } = await import('@tauri-apps/plugin-fs');
  return readFile(path);
}

export async function openExternal(url: string) {
  if (isTauri) (await import('@tauri-apps/plugin-opener')).openUrl(url);
  else window.open(url, '_blank');
}
