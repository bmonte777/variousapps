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
    const path = `SextantTours/${name}`;
    const res = await Filesystem.writeFile({ path, data: b64, directory: Directory.Documents, recursive: true });
    try {
      const { Share } = await import('@capacitor/share');
      const can = await Share.canShare();
      if (can.value) await Share.share({ title: name, url: res.uri, dialogTitle: `Share ${name}` });
    } catch {
      /* sharing is optional */
    }
    return `Documents › SextantTours › ${name}`;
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

