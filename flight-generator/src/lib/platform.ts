import { Capacitor, CapacitorHttp } from '@capacitor/core';

export const isAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
export const platformName = isAndroid ? 'Android' : isTauri ? 'Windows' : 'Web preview';

/**
 * Download text. Android: CapacitorHttp (native, no CORS). Windows: Tauri HTTP plugin
 * (Windows' own TLS). Browser preview: fetch.
 */
export async function getText(url: string, timeoutMs = 120000): Promise<string> {
  if (isAndroid) {
    const res = await CapacitorHttp.request({ url, method: 'GET', responseType: 'text', connectTimeout: 30000, readTimeout: timeoutMs });
    if (res.status < 200 || res.status >= 300) throw new Error(`HTTP ${res.status} for ${url}`);
    return typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
  }
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    if (isTauri) {
      const { fetch: tf } = await import('@tauri-apps/plugin-http');
      const res = await tf(url, { method: 'GET', signal: ctl.signal, headers: { Origin: '' } } as RequestInit);
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return await res.text();
    }
    const res = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.text();
  } finally {
    clearTimeout(t);
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/**
 * Save a file. Windows: the normal Save dialog. Android: Documents › FlightGenerator,
 * then the share sheet so it can be opened in a PDF viewer or sent on.
 * Returns where it went, in words, or null if the user cancelled.
 */
export async function saveFile(name: string, data: Blob | string | Uint8Array, mime = 'application/octet-stream'): Promise<string | null> {
  const blob = data instanceof Blob ? data : new Blob([data as BlobPart], { type: mime });
  if (isAndroid) {
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
    const res = await Filesystem.writeFile({ path: `FlightGenerator/${name}`, data: await blobToBase64(blob), directory: Directory.Documents, recursive: true });
    try {
      const { Share } = await import('@capacitor/share');
      if ((await Share.canShare()).value) await Share.share({ title: name, url: res.uri, dialogTitle: `Open or share ${name}` });
    } catch {
      /* closing the share sheet is fine */
    }
    return `Documents › FlightGenerator › ${name}`;
  }
  if (isTauri) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const { writeFile } = await import('@tauri-apps/plugin-fs');
    const ext = name.split('.').pop() || '*';
    const target = await save({ defaultPath: name, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
    if (!target) return null;
    await writeFile(target, new Uint8Array(await blob.arrayBuffer()));
    try {
      const { openPath } = await import('@tauri-apps/plugin-opener');
      await openPath(target);
    } catch {
      /* opening is a convenience */
    }
    return target;
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return `Downloads › ${name}`;
}

export async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = Object.assign(document.createElement('textarea'), { value: text });
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}

/** Android hardware back button: handler returns true if it handled the press. */
export async function onBack(handler: () => boolean) {
  if (!isAndroid) return;
  const { App } = await import('@capacitor/app');
  App.addListener('backButton', () => {
    if (!handler()) App.exitApp();
  });
}
