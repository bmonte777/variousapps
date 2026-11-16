// Device-local settings. The GitHub token stays on this device only and is never in the code.

export type Mode = 'auto' | 'day' | 'night';
export type Lang = 'en' | 'pt';
import type { GistKind } from './gistcheck';
export type { GistKind };

export interface Settings {
  theme: string;
  mode: Mode;
  lang: Lang;
  githubToken: string;
  /** One Gist ID per app that already syncs. Same Gists as the standalone apps. */
  gists: Record<GistKind, string>;
  deviceName: string;
  /** Sync a few seconds after every change, when the app opens and every few minutes. */
  syncAuto: boolean;
  /** Bumped when a new default look arrives (Phase 1: Circadian replaces the Phase 0 starter). */
  lookVersion: number;
  /** The first-run steps (Language → Connect → Spoonacular key → Today) are done or skipped. */
  setupDone: boolean;
}

const KEY = 'recomphub.settings.v1';

function deviceLang(): Lang {
  try {
    return (navigator.language || '').toLowerCase().startsWith('pt') ? 'pt' : 'en';
  } catch {
    return 'en';
  }
}

const defaults: Settings = {
  theme: 'circadian',
  mode: 'auto',
  lang: 'en',
  githubToken: '',
  gists: { shiftclock: '', kettle: '', lucidfield: '' },
  deviceName: '',
  syncAuto: true,
  lookVersion: 1,
  setupDone: false,
};

function load(): Settings {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (raw) {
      const s = JSON.parse(raw);
      const out: Settings = { ...defaults, ...s, gists: { ...defaults.gists, ...(s.gists || {}) } };
      // Phase 0 only had the starter look: move to Circadian, the picked default, once
      // installs from before Phase 7 were set up already: no first-run steps for them
      if (s.setupDone === undefined) out.setupDone = true;
      if (!s.lookVersion) {
        if (out.theme === 'hub') out.theme = 'circadian';
        out.lookVersion = 1;
      }
      return out;
    }
  } catch {
    /* ignore */
  }
  return { ...defaults, gists: { ...defaults.gists }, lang: deviceLang() };
}

export const settings: Settings = $state(load());

export function saveSettings() {
  try {
    localStorage.setItem(KEY, JSON.stringify($state.snapshot(settings)));
  } catch {
    /* ignore */
  }
}

export function patchSettings(p: Partial<Settings>) {
  Object.assign(settings, p);
  saveSettings();
}

export function setGist(kind: GistKind, id: string) {
  settings.gists[kind] = id.trim();
  saveSettings();
}
