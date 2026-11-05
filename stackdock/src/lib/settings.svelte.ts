import { bridge, on, EVENTS } from './bridge.ts';
import { normalizeSettings } from './stackdata.ts';
import type { Settings, Theme } from './types.ts';
import { DEFAULT_SETTINGS } from './types.ts';

class Store {
  s = $state<Settings>(structuredClone(DEFAULT_SETTINGS));
  ready = $state(false);
  private lastJson = '';
  private timer: ReturnType<typeof setTimeout> | undefined;

  async init(): Promise<void> {
    try {
      const text = await bridge.loadConfig();
      if (text) {
        this.lastJson = text;
        this.s = normalizeSettings(JSON.parse(text));
      }
    } catch {
      /* a broken file falls back to defaults */
    }
    this.ready = true;
    await on<string>(EVENTS.config, (json) => {
      if (json === this.lastJson) return; // our own save echoing back
      try {
        this.lastJson = json;
        this.s = normalizeSettings(JSON.parse(json));
      } catch {
        /* ignore */
      }
    });
  }

  /** Saves shortly after the last change, so dragging a slider doesn't hit the disk each frame. */
  save(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.saveNow(), 180);
  }

  saveNow(): void {
    clearTimeout(this.timer);
    const json = JSON.stringify($state.snapshot(this.s), null, 2);
    this.lastJson = json;
    void bridge.saveConfig(json);
  }

  setTheme(theme: Theme): void {
    this.s.theme = theme;
    this.saveNow();
  }
}

export const store = new Store();

/** Day/Night from the setting; "auto" follows Windows. */
export function resolveTheme(theme: Theme): 'day' | 'night' {
  if (theme === 'day' || theme === 'night') return theme;
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'day' : 'night';
}

/** Keeps `<html data-theme>` in step with the setting (and with Windows while on auto). */
export function useTheme(): void {
  $effect(() => {
    const apply = () => {
      document.documentElement.dataset.theme = resolveTheme(store.s.theme);
    };
    apply();
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  });
}
