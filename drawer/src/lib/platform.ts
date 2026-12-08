// Which shell the web UI is running in.
import { Capacitor } from '@capacitor/core';

export const isAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
export const isPreview = !isAndroid && !isTauri;

// The browser preview can pretend to be Android or Windows with ?as=android / ?as=windows.
const previewAs = isPreview && typeof location !== 'undefined' ? new URLSearchParams(location.search).get('as') : null;
export const platform: 'android' | 'windows' = isAndroid || previewAs === 'android' ? 'android' : 'windows';
