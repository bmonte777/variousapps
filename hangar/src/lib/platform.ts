import { Capacitor, CapacitorHttp, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import type { HttpFn, HttpOptions, HttpResult } from './core/github';
import type { InstalledAndroid, InstalledWindows } from './core/status';

export const isAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
// The browser preview (screenshots) can pretend to be the phone with ?as=android.
const previewAs = !Capacitor.isNativePlatform() && !isTauri && typeof location !== 'undefined' ? new URLSearchParams(location.search).get('as') : null;
export const platform: 'android' | 'windows' = isAndroid || previewAs === 'android' ? 'android' : 'windows';
export const platformName = isAndroid ? 'Android' : isTauri ? 'Windows' : 'Web preview';

/**
 * Every web request in the app goes through here.
 * Android: CapacitorHttp (native Java networking, no CORS).
 * Windows: Tauri HTTP plugin (Rust, Windows' own TLS).
 * Browser (development / screenshots): fetch.
 */
export const http: HttpFn = async (url: string, opts: HttpOptions = {}): Promise<HttpResult> => {
  const method = opts.method || 'GET';
  const headers = { ...(opts.headers || {}) };
  if (isAndroid) {
    const res = await CapacitorHttp.request({
      url,
      method,
      headers,
      data: opts.body,
      responseType: 'text',
      disableRedirects: !!opts.noRedirect,
      connectTimeout: opts.timeoutMs ?? 30000,
      readTimeout: opts.timeoutMs ?? 60000,
    });
    const text = typeof res.data === 'string' ? res.data : res.data == null ? '' : JSON.stringify(res.data);
    return wrap(res.status, lower(res.headers), text);
  }
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), opts.timeoutMs ?? 60000);
  try {
    if (isTauri) {
      const { fetch: tf } = await import('@tauri-apps/plugin-http');
      headers.Origin = ''; // send no Origin header
      const res = await tf(url, { method, headers, body: opts.body, signal: ctl.signal, cache: 'no-store', ...(opts.noRedirect ? { maxRedirections: 0 } : {}) } as RequestInit);
      const h: Record<string, string> = {};
      res.headers.forEach((v, k) => (h[k.toLowerCase()] = v));
      return wrap(res.status, h, await res.text());
    }
    const res = await fetch(url, { method, headers, body: opts.body, signal: ctl.signal, cache: 'no-store', redirect: opts.noRedirect ? 'manual' : 'follow' });
    const h: Record<string, string> = {};
    res.headers.forEach((v, k) => (h[k.toLowerCase()] = v));
    return wrap(res.status, h, await res.text());
  } finally {
    clearTimeout(timer);
  }
};

function wrap(status: number, headers: Record<string, string>, text: string): HttpResult {
  return { status, ok: status >= 200 && status < 300, headers, text };
}

function lower(h: Record<string, unknown> | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(h || {})) out[k.toLowerCase()] = String(v);
  return out;
}

// ------------------------------------------------------------------ Android native plugin
interface DownloadProgress {
  fileName: string;
  received: number;
  total: number;
}

interface HangarNativePlugin {
  getInstalled(o: { ids: string[] }): Promise<{ apps: (InstalledAndroid & { id: string })[] }>;
  launch(o: { id: string }): Promise<void>;
  secureSet(o: { key: string; value: string }): Promise<void>;
  secureGet(o: { key: string }): Promise<{ value: string | null }>;
  download(o: { url: string; fileName: string; headers: Record<string, string> }): Promise<{ path: string; size: number }>;
  canInstall(): Promise<{ allowed: boolean }>;
  openInstallPermission(): Promise<{ opened: boolean }>;
  install(o: { path: string }): Promise<{ started: boolean; needsPermission: boolean; opened?: boolean }>;
  deviceInfo(): Promise<{ manufacturer: string; brand: string; model: string; sdk: number; isXiaomi: boolean; ignoringBatteryOptimizations: boolean; canInstall: boolean }>;
  openSettings(o: { kind: 'autostart' | 'battery' | 'notifications' | 'install' | 'app' }): Promise<{ opened: boolean }>;
  setWatch(o: { watch: string; hours: number; enabled: boolean }): Promise<void>;
  checkNow(): Promise<void>;
  lastCheck(): Promise<{ at: number; result: string }>;
  addListener(ev: 'downloadProgress', fn: (p: DownloadProgress) => void): Promise<PluginListenerHandle>;
}

export const Native = registerPlugin<HangarNativePlugin>('HangarNative');

async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(cmd, args);
}

// ------------------------------------------------------------------ secure storage
const DEV_KEY = 'hangar.dev-secret.';

/** Keystore on Android, Windows Credential Manager on Windows. Browser preview: session only. */
export async function secureGet(key: string): Promise<string | null> {
  if (isAndroid) return (await Native.secureGet({ key })).value || null;
  if (isTauri) return (await tauriInvoke<string | null>('secure_get', { key })) || null;
  try {
    return sessionStorage.getItem(DEV_KEY + key);
  } catch {
    return null;
  }
}

export async function secureSet(key: string, value: string): Promise<void> {
  if (isAndroid) return Native.secureSet({ key, value });
  if (isTauri) return tauriInvoke<void>('secure_set', { key, value });
  try {
    if (value) sessionStorage.setItem(DEV_KEY + key, value);
    else sessionStorage.removeItem(DEV_KEY + key);
  } catch {
    /* ignore */
  }
}

// ------------------------------------------------------------------ installed apps
export async function installedAndroid(ids: string[]): Promise<Record<string, InstalledAndroid>> {
  const out: Record<string, InstalledAndroid> = {};
  if (!isAndroid || !ids.length) return out;
  const res = await Native.getInstalled({ ids });
  for (const a of res.apps) out[a.id] = a;
  return out;
}

export async function installedWindows(): Promise<InstalledWindows[]> {
  if (!isTauri) return [];
  const list = await tauriInvoke<{ displayName: string; displayVersion: string; installDate: string; scope: string }[]>('installed_apps');
  return list.map((e) => ({ installed: true, ...e }));
}

// ------------------------------------------------------------------ download + install
export async function downloadFile(url: string, fileName: string, headers: Record<string, string>, onProgress?: (p: DownloadProgress) => void): Promise<{ path: string; size: number }> {
  let off: (() => void) | null = null;
  try {
    if (isAndroid) {
      const h = await Native.addListener('downloadProgress', (p) => onProgress?.(p));
      off = () => h.remove();
      return await Native.download({ url, fileName, headers });
    }
    if (isTauri) {
      const { listen } = await import('@tauri-apps/api/event');
      const un = await listen<DownloadProgress>('download-progress', (e) => onProgress?.(e.payload));
      off = un;
      return await tauriInvoke<{ path: string; size: number }>('download_file', { url, fileName, headers });
    }
    throw new Error('Downloads work in the Android and Windows apps');
  } finally {
    off?.();
  }
}

export async function openInstaller(path: string): Promise<{ started: boolean; needsPermission: boolean }> {
  if (isAndroid) {
    const r = await Native.install({ path });
    return { started: r.started, needsPermission: r.needsPermission };
  }
  if (isTauri) {
    await tauriInvoke('run_installer', { path });
    return { started: true, needsPermission: false };
  }
  return { started: false, needsPermission: false };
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

export async function launchApp(androidId: string) {
  if (isAndroid) await Native.launch({ id: androidId });
}

export async function setTray(text: string) {
  if (isTauri) await tauriInvoke('set_tray_tooltip', { text }).catch(() => {});
}

export async function setCloseToTray(on: boolean) {
  if (isTauri) await tauriInvoke('set_close_to_tray', { on }).catch(() => {});
}

export function isOnline() {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

export function uid(): string {
  const b = new Uint8Array(9);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(36).padStart(2, '0')).join('').slice(0, 14);
}
