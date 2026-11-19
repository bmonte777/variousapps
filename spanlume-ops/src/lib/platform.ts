import { Capacitor, CapacitorHttp } from '@capacitor/core';

export const isAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
export const platformName = isAndroid ? 'Android' : isTauri ? 'Windows' : 'Web';

export interface HttpResult {
  status: number;
  ok: boolean;
  headers: Record<string, string>;
  text: string;
  json<T = unknown>(): T;
}

export interface HttpOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
}

/**
 * Every web request in the app goes through here.
 * Android: CapacitorHttp (native Java networking, no CORS).
 * Windows: Tauri HTTP plugin (Rust, Windows' own TLS).
 * Browser (development only): fetch.
 */
export async function http(url: string, opts: HttpOptions = {}): Promise<HttpResult> {
  const method = opts.method || 'GET';
  const headers = { ...(opts.headers || {}) };
  if (isAndroid) {
    const res = await CapacitorHttp.request({
      url,
      method,
      headers,
      data: opts.body,
      responseType: 'text',
      connectTimeout: opts.timeoutMs ?? 30000,
      readTimeout: opts.timeoutMs ?? 60000,
    });
    const text = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
    return wrap(res.status, lower(res.headers), text);
  }
  const f: typeof fetch = isTauri ? ((await import('@tauri-apps/plugin-http')).fetch as typeof fetch) : fetch;
  // Windows: an empty Origin tells the Tauri plugin to send none (servers like DJI's refuse a foreign one).
  if (isTauri) headers.Origin = '';
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), opts.timeoutMs ?? 60000);
  try {
    const res = await f(url, { method, headers, body: opts.body, signal: ctl.signal, cache: 'no-store' });
    const h: Record<string, string> = {};
    res.headers.forEach((v, k) => (h[k.toLowerCase()] = v));
    return wrap(res.status, h, await res.text());
  } finally {
    clearTimeout(timer);
  }
}

/** Binary GET (map tiles, raw files) through the same native paths. */
export async function httpBytes(url: string, headers: Record<string, string> = {}): Promise<{ status: number; data: Uint8Array; headers: Record<string, string> }> {
  if (isAndroid) {
    const res = await CapacitorHttp.request({ url, method: 'GET', headers, responseType: 'arraybuffer' });
    const data = typeof res.data === 'string' ? base64ToBytes(res.data) : new Uint8Array(res.data as ArrayBuffer);
    return { status: res.status, data, headers: lower(res.headers) };
  }
  const f: typeof fetch = isTauri ? ((await import('@tauri-apps/plugin-http')).fetch as typeof fetch) : fetch;
  const res = await f(url, { headers: isTauri ? { ...headers, Origin: '' } : headers });
  const h: Record<string, string> = {};
  res.headers.forEach((v, k) => (h[k.toLowerCase()] = v));
  return { status: res.status, data: new Uint8Array(await res.arrayBuffer()), headers: h };
}

function wrap(status: number, headers: Record<string, string>, text: string): HttpResult {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers,
    text,
    json<T>() {
      return JSON.parse(text) as T;
    },
  };
}

function lower(h: Record<string, unknown> | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(h || {})) out[k.toLowerCase()] = String(v);
  return out;
}

/** Save a file the user can find afterwards. Returns where it went, in plain words. */
export async function saveFile(name: string, data: Blob | string | Uint8Array, mime = 'application/octet-stream'): Promise<string> {
  const blob = data instanceof Blob ? data : new Blob([data as BlobPart], { type: mime });
  if (isAndroid) {
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
    const b64 = await blobToBase64(blob);
    const path = `Spanlume/${name}`;
    const res = await Filesystem.writeFile({ path, data: b64, directory: Directory.Documents, recursive: true });
    try {
      const { Share } = await import('@capacitor/share');
      const can = await Share.canShare();
      if (can.value) await Share.share({ title: name, url: res.uri, dialogTitle: `Share ${name}` });
    } catch {
      /* sharing is optional */
    }
    return `Documents › Spanlume › ${name}`;
  }
  if (isTauri) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const { writeFile } = await import('@tauri-apps/plugin-fs');
    const ext = name.split('.').pop() || '*';
    const target = await save({ defaultPath: name, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
    if (!target) throw new Error('Save cancelled');
    await writeFile(target, new Uint8Array(await blob.arrayBuffer()));
    return target;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return `Downloads › ${name}`;
}

/** A file picked by the user, read lazily (big videos are never read whole). */
export interface PickedFile {
  name: string;
  size: number;
  lastModified: number;
  path?: string; // Windows only
  file?: File; // Android / browser
  bytes(): Promise<Uint8Array>;
  slice(start: number, end: number): Promise<Uint8Array>;
  blobUrl(): Promise<string>;
}

function fromFile(f: File): PickedFile {
  return {
    name: f.name,
    size: f.size,
    lastModified: f.lastModified,
    file: f,
    bytes: async () => new Uint8Array(await f.arrayBuffer()),
    slice: async (s, e) => new Uint8Array(await f.slice(s, e).arrayBuffer()),
    blobUrl: async () => URL.createObjectURL(f),
  };
}

async function fromPath(path: string): Promise<PickedFile> {
  const fs = await import('@tauri-apps/plugin-fs');
  const name = path.split(/[\\/]/).pop() || path;
  let size = 0;
  let lastModified = Date.now();
  try {
    const st = await fs.stat(path);
    size = st.size;
    if (st.mtime) lastModified = new Date(st.mtime).getTime();
  } catch {
    /* ignore */
  }
  let cache: Uint8Array | null = null;
  const all = async () => (cache ||= await fs.readFile(path));
  return {
    name,
    size,
    lastModified,
    path,
    bytes: all,
    slice: async (s, e) => {
      // Small files: read once. Large (video): read only the needed window.
      if (size && size < 64 * 1024 * 1024) return (await all()).slice(s, e);
      const fh = await fs.open(path, { read: true });
      try {
        if (s > 0) await fh.seek(s, fs.SeekMode.Start);
        const buf = new Uint8Array(Math.max(0, Math.min(e, size || e) - s));
        let got = 0;
        while (got < buf.length) {
          const view = new Uint8Array(buf.buffer, got);
          const n = await fh.read(view);
          if (!n) break;
          got += n;
        }
        return buf.subarray(0, got);
      } finally {
        await fh.close();
      }
    },
    blobUrl: async () => {
      if (size > 400 * 1024 * 1024) return '';
      const b = await all();
      return URL.createObjectURL(new Blob([b as BlobPart]));
    },
  };
}

/** Let the user pick one or more files. */
export async function pickFiles(accept: string[], multiple = true): Promise<PickedFile[]> {
  if (isTauri) {
    const { open } = await import('@tauri-apps/plugin-dialog');
    const res = await open({ multiple, filters: [{ name: 'Files', extensions: accept.map((a) => a.replace(/^\./, '')) }] });
    const paths = res == null ? [] : Array.isArray(res) ? res : [res];
    return Promise.all(paths.map((p) => fromPath(String(p))));
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    // Android's picker is unreliable with exotic extensions; let it show everything and filter after.
    if (!isAndroid) input.accept = accept.join(',');
    input.multiple = multiple;
    input.style.display = 'none';
    input.addEventListener('change', () => {
      const exts = accept.map((a) => a.toLowerCase());
      const files = Array.from(input.files || []).filter((f) => !exts.length || exts.includes('*') || exts.some((e) => f.name.toLowerCase().endsWith(e)));
      resolve(files.map(fromFile));
      input.remove();
    });
    input.addEventListener('cancel', () => {
      resolve([]);
      input.remove();
    });
    document.body.appendChild(input);
    input.click();
  });
}

/** Windows: pick a whole folder (e.g. FlightRecord) and collect matching files inside it. */
export async function pickFolder(exts: string[]): Promise<PickedFile[]> {
  if (!isTauri) {
    // Browser/WebView fallback: directory input where supported.
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      (input as HTMLInputElement & { webkitdirectory: boolean }).webkitdirectory = true;
      input.multiple = true;
      input.addEventListener('change', () => {
        const list = Array.from(input.files || []).filter((f) => exts.some((e) => f.name.toLowerCase().endsWith(e)));
        resolve(list.map(fromFile));
      });
      input.click();
    });
  }
  const { open } = await import('@tauri-apps/plugin-dialog');
  const dir = await open({ directory: true, multiple: false, title: 'Choose a folder' });
  if (!dir) return [];
  return collectPaths([String(dir)], exts);
}

/** Walk dropped or picked paths (files or folders) and keep files with the given extensions. */
export async function collectPaths(paths: string[], exts: string[]): Promise<PickedFile[]> {
  const fs = await import('@tauri-apps/plugin-fs');
  const out: string[] = [];
  const walk = async (p: string, depth: number) => {
    let isDir = false;
    try {
      isDir = (await fs.stat(p)).isDirectory;
    } catch {
      return;
    }
    if (isDir) {
      if (depth > 6) return;
      const entries = await fs.readDir(p);
      for (const e of entries) await walk(`${p}${p.endsWith('\\') || p.endsWith('/') ? '' : '\\'}${e.name}`, depth + 1);
    } else if (exts.some((e) => p.toLowerCase().endsWith(e))) out.push(p);
  };
  for (const p of paths) await walk(p, 0);
  return Promise.all(out.map(fromPath));
}

export function filesFromList(list: FileList | File[]): PickedFile[] {
  return Array.from(list).map(fromFile);
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const s = String(r.result);
      resolve(s.slice(s.indexOf(',') + 1));
    };
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64.replace(/\s/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let s = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) s += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(s);
}

export function isOnline() {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

export async function openExternal(url: string) {
  try {
    if (isTauri) {
      const { openUrl } = await import('@tauri-apps/plugin-opener');
      await openUrl(url);
      return;
    }
  } catch {
    /* fall through */
  }
  window.open(url, '_blank', 'noopener');
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Binary POST (uploads to WordPress). Uses the WebView's fetch on Android and the browser,
 * and the Tauri HTTP plugin on Windows. The Spanlume Ops bridge plugin answers CORS for its
 * own routes (header auth only, no cookies), so the WebView may call it directly.
 */
export async function httpUpload(
  url: string,
  body: Uint8Array,
  headers: Record<string, string>,
  timeoutMs = 600000,
): Promise<HttpResult> {
  const f: typeof fetch = isTauri ? ((await import('@tauri-apps/plugin-http')).fetch as typeof fetch) : fetch;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await f(url, { method: 'POST', headers: isTauri ? { ...headers, Origin: '' } : headers, body: body as BodyInit, signal: ctl.signal });
    const h: Record<string, string> = {};
    res.headers.forEach((v, k) => (h[k.toLowerCase()] = v));
    const text = await res.text();
    return { status: res.status, ok: res.ok, headers: h, text, json: <T>() => JSON.parse(text) as T };
  } finally {
    clearTimeout(timer);
  }
}
