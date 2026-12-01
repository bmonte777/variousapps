/**
 * Platform layer. Windows and Android (Tauri): native HTTP, file dialogs; Windows also has the
 * bundled adb.exe for the controller. Browser (development only): fetch and downloads.
 */
import { zipSync } from 'fflate';

export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
export const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
export const platformName = isTauri ? (isAndroid ? 'Android' : 'Windows') : 'Browser';

export interface HttpOptions { method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'; headers?: Record<string, string>; body?: string; timeoutMs?: number; signal?: AbortSignal }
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
  if (opts.signal) { if (opts.signal.aborted) ctl.abort(); else opts.signal.addEventListener('abort', () => ctl.abort(), { once: true }); }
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
  if (isTauri && isAndroid) {
    // Android has no folder picker: save one ZIP where the pilot chooses (Downloads, Drive…).
    const { save } = await import('@tauri-apps/plugin-dialog');
    const { writeFile } = await import('@tauri-apps/plugin-fs');
    const zip = zipSync(Object.fromEntries(files.map((f) => [f.name, [typeof f.data === 'string' ? new TextEncoder().encode(f.data) : f.data, { level: 6 }]])));
    const path = await save({ defaultPath: `${suggested}.zip`, filters: [{ name: 'ZIP', extensions: ['zip'] }] });
    if (!path) throw new Error('cancelled');
    await writeFile(path, zip);
    return `${suggested}.zip`;
  }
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

export interface FileHead { name: string; data: Uint8Array; /** Read the whole file (sharpness check). */ readAll: () => Promise<Uint8Array> }

/**
 * Pick the folder with one flight's photos and read the start of each file (enough for the
 * EXIF/XMP block — DJI writes position, height above take-off and gimbal angles there).
 * When a photo exists as both JPG and DNG, only the JPG is read.
 */
export async function pickPhotoHeads(): Promise<FileHead[] | null> {
  const want = (names: string[]) => {
    const jpg = new Set(names.filter((n) => /\.jpe?g$/i.test(n)).map((n) => n.replace(/\.[^.]+$/, '').toLowerCase()));
    return names.filter((n) => /\.jpe?g$/i.test(n) || (/\.dng$/i.test(n) && !jpg.has(n.replace(/\.[^.]+$/, '').toLowerCase())));
  };
  const size = (n: string) => (/\.dng$/i.test(n) ? 524288 : 262144);
  if (isTauri && isAndroid) {
    // Android: no folder picker — select the photos (select all in the folder).
    const { open } = await import('@tauri-apps/plugin-dialog');
    const fs = await import('@tauri-apps/plugin-fs');
    const picked = await open({ multiple: true, title: 'Select the photos from this flight', filters: [{ name: 'Photos', extensions: ['jpg', 'jpeg', 'JPG', 'dng', 'DNG'] }] });
    if (!picked) return null;
    const paths = (Array.isArray(picked) ? picked : [picked]).map(String);
    const nameOf = (p: string) => decodeURIComponent(p.split(/[\\/]/).pop() ?? p).replace(/^.*:/, '');
    const keep = new Set(want(paths.map(nameOf)));
    const out: FileHead[] = [];
    for (const p of paths) {
      const n = nameOf(p);
      if (!keep.has(n)) continue;
      // Android cannot read part of a picked file, so read it once and keep only the start
      // (a copy, so the full photo can be freed); the sharpness check reads it again later.
      const readAll = () => fs.readFile(p);
      const head = (await readAll()).slice(0, size(n));
      out.push({ name: n, data: head, readAll });
    }
    return out;
  }
  if (isTauri) {
    const { open } = await import('@tauri-apps/plugin-dialog');
    const fs = await import('@tauri-apps/plugin-fs');
    const dir = await open({ directory: true, title: 'Choose the folder with the photos from this flight' });
    if (!dir || Array.isArray(dir)) return null;
    const entries = await fs.readDir(dir);
    const out: FileHead[] = [];
    for (const n of want(entries.filter((e) => e.isFile).map((e) => e.name))) {
      const path = `${dir}\\${n}`;
      const fh = await fs.open(path, { read: true });
      try {
        const buf = new Uint8Array(size(n));
        const got = (await fh.read(buf)) ?? 0;
        out.push({ name: n, data: buf.subarray(0, got), readAll: () => fs.readFile(path) });
      } finally { await fh.close(); }
    }
    return out;
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file'; input.multiple = true; input.accept = '.jpg,.jpeg,.dng';
    input.onchange = async () => {
      const files = [...(input.files ?? [])];
      const keep = new Set(want(files.map((f) => f.name)));
      const out: FileHead[] = [];
      for (const f of files) if (keep.has(f.name)) out.push({ name: f.name, data: new Uint8Array(await f.slice(0, size(f.name)).arrayBuffer()), readAll: async () => new Uint8Array(await f.arrayBuffer()) });
      resolve(out);
    };
    input.click();
  });
}

/** Pick one file (e.g. a KML/KMZ outline) and return its name and bytes. */
export async function pickFile(extensions: string[], title: string): Promise<{ name: string; data: Uint8Array } | null> {
  if (isTauri) {
    const { open } = await import('@tauri-apps/plugin-dialog');
    const fs = await import('@tauri-apps/plugin-fs');
    const p = await open({ multiple: false, title, filters: [{ name: extensions.join(', ').toUpperCase(), extensions: [...extensions, ...extensions.map((e) => e.toUpperCase())] }] });
    if (!p || Array.isArray(p)) return null;
    return { name: String(p).split(/[\\/]/).pop() ?? 'file', data: await fs.readFile(String(p)) };
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = extensions.map((e) => `.${e}`).join(',');
    input.onchange = async () => { const f = input.files?.[0]; resolve(f ? { name: f.name, data: new Uint8Array(await f.arrayBuffer()) } : null); };
    input.click();
  });
}

/** Sharpness score of a JPEG: Laplacian variance on a 1024 px crop from the middle, at full resolution. */
export async function jpegSharpness(bytes: Uint8Array, laplacian: (g: Float32Array, w: number, h: number) => number): Promise<number> {
  const blob = new Blob([bytes as BlobPart], { type: 'image/jpeg' });
  const full = await createImageBitmap(blob);
  const S = Math.min(1024, full.width, full.height);
  const c = new OffscreenCanvas(S, S);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(full, (full.width - S) / 2, (full.height - S) / 2, S, S, 0, 0, S, S);
  full.close();
  const px = g.getImageData(0, 0, S, S).data;
  const gray = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) gray[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
  return laplacian(gray, S, S);
}

export async function openExternal(url: string) {
  if (isTauri) (await import('@tauri-apps/plugin-opener')).openUrl(url);
  else window.open(url, '_blank');
}
