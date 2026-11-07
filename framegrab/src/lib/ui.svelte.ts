// Shared app state: which screen is open, the library, toasts and the Day/Night mode.

import { listCaptures, type CaptureEntry } from './native';
import { settings, saveSettings } from './settings.svelte';
import { applyTheme } from './themes';

export type View = { name: 'home' } | { name: 'editor'; id: string } | { name: 'pick'; id: string } | { name: 'settings' };

export const ui = $state({
  view: { name: 'home' } as View,
  entries: [] as CaptureEntry[],
  loading: true,
  toast: null as null | { text: string; kind: 'ok' | 'error'; action?: { label: string; run: () => void } },
  systemNight: typeof matchMedia !== 'undefined' ? matchMedia('(prefers-color-scheme: dark)').matches : false,
  /** Android: is the capture session (MediaProjection) on? */
  sessionOn: false,
});

if (typeof matchMedia !== 'undefined') {
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    ui.systemNight = e.matches;
    refreshTheme();
  });
}

export function isNight(): boolean {
  return settings.mode === 'night' || (settings.mode === 'auto' && ui.systemNight);
}

export function refreshTheme() {
  applyTheme(settings.theme, isNight());
}

/** The Day/Night switch: flips to the opposite of what is showing now. */
export function toggleDayNight() {
  settings.mode = isNight() ? 'day' : 'night';
  saveSettings();
  refreshTheme();
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;
export function toast(text: string, kind: 'ok' | 'error' = 'ok', action?: { label: string; run: () => void }) {
  ui.toast = { text, kind, action };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (ui.toast = null), kind === 'error' ? 7000 : action ? 6000 : 3200);
}

export async function refreshLibrary() {
  try {
    ui.entries = await listCaptures();
  } catch (e) {
    toast(`Could not read the library: ${errText(e)}`, 'error');
  } finally {
    ui.loading = false;
  }
}

export function entryById(id: string): CaptureEntry | undefined {
  return ui.entries.find((e) => e.id === id);
}

export function errText(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === 'string') return e;
  try {
    return JSON.stringify(e);
  } catch {
    return String(e);
  }
}

export function go(v: View) {
  ui.view = v;
}
