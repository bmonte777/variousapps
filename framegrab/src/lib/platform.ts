// Which shell the web UI is running in, and which window (Windows has several).
import { Capacitor } from '@capacitor/core';
import { getCurrentWindow } from '@tauri-apps/api/window';

export const isAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

// The browser preview can pretend to be one of the shells with ?as=android / ?as=windows.
const previewAs = !isAndroid && !isTauri && typeof location !== 'undefined' ? new URLSearchParams(location.search).get('as') : null;
export const isPreview = !isAndroid && !isTauri;
export const platform: 'android' | 'windows' = isAndroid || previewAs === 'android' ? 'android' : 'windows';

/** Tauri window label: "main", "bubble" or "overlay0", "overlay1"… */
export function windowLabel(): string {
  if (isTauri) return getCurrentWindow().label || 'main';
  const v = new URLSearchParams(location.search).get('window');
  return v || 'main';
}
