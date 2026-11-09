// Desktop (Tauri) and Android extras. Everything here is optional: the web build and
// the plain Android app work without any of it, so each call is guarded.
import { app } from './app.svelte';
import { net } from '../engine/tools/currency';

interface TauriWindow { __TAURI_INTERNALS__?: unknown }
export const platform = {
  desktop: typeof window !== 'undefined' && !!(window as unknown as TauriWindow).__TAURI_INTERNALS__,
  android: typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent),
};

export async function setAlwaysOnTop(on: boolean) {
  if (!platform.desktop) return;
  try {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    await getCurrentWindow().setAlwaysOnTop(on);
  } catch { /* not available */ }
}

/** Put text into the quick line state so the same parser handles it. */
export function sendToQuickLine(text: string) {
  window.dispatchEvent(new CustomEvent('converter:quick', { detail: text }));
}

export async function pasteConvert() {
  try {
    let text = '';
    if (platform.desktop) {
      const { readText } = await import('@tauri-apps/plugin-clipboard-manager');
      text = (await readText()) ?? '';
    } else text = await navigator.clipboard.readText();
    if (text.trim()) sendToQuickLine(text.trim().split(/\r?\n/)[0]);
  } catch { /* clipboard unavailable or refused */ }
}

let started = false;
/** Wire the things the native shells push into the page. */
export async function initPlatform() {
  if (started) return;
  started = true;
  // Android: text selected in another app, handed over by the "Convert" menu entry.
  const fromUrl = new URLSearchParams(location.search).get('q');
  if (fromUrl) sendToQuickLine(fromUrl);
  (window as unknown as { converterReceive?: (t: string) => void }).converterReceive = (t) => sendToQuickLine(String(t));
  if (platform.desktop) {
    try {
      // exchange rates through the desktop HTTP client (no browser CORS rules)
      const http = await import('@tauri-apps/plugin-http');
      net.fetch = http.fetch as typeof fetch;
    } catch { /* fall back to the webview's fetch */ }
    try {
      const { listen } = await import('@tauri-apps/api/event');
      await listen<string>('converter:text', (e) => sendToQuickLine(String(e.payload)));
    } catch { /* ignore */ }
    try {
      // drop a text or CSV file on the window: it becomes a batch
      const { getCurrentWebview } = await import('@tauri-apps/api/webview');
      await getCurrentWebview().onDragDropEvent(async (e) => {
        if (e.payload.type !== 'drop' || !e.payload.paths.length) return;
        const path = e.payload.paths[0];
        if (!/\.(txt|csv|tsv|md|lst)$/i.test(path)) return;
        const { readTextFile } = await import('@tauri-apps/plugin-fs');
        const text = await readTextFile(path);
        if (text.length > 2_000_000) return;
        app.batch = text.replace(/^\ufeff/, '').replace(/[;\t]/g, ' ');
        app.view = 'batch';
      });
    } catch { /* ignore */ }
  }
}
