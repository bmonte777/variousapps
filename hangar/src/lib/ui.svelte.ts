import { patchShared, shared, type Mode } from './settings.svelte';
import { applyTheme, themeById } from './themes';

export type Tab = 'apps' | 'builds' | 'quota' | 'settings';

const sysDark = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
const wideMq = typeof window !== 'undefined' ? window.matchMedia('(min-width: 760px)') : null;

class UI {
  tab: Tab = $state('apps');
  selApp: string | null = $state(null);
  selRepo: string | null = $state(null);
  selQuota: string | null = $state(null);
  settingsSection: string | null = $state(null);
  wide = $state(wideMq?.matches ?? true);
  systemDark = $state(sysDark?.matches ?? false);
  toast = $state<{ text: string; kind: 'info' | 'ok' | 'error'; at: number } | null>(null);
  confirm = $state<{ title: string; text: string; ok: string; danger?: boolean; resolve: (v: boolean) => void } | null>(null);
  filter = $state('');

  night = $derived(shared.mode === 'night' || (shared.mode === 'auto' && this.systemDark));
  theme = $derived(themeById(shared.theme));

  constructor() {
    sysDark?.addEventListener('change', (e) => (this.systemDark = e.matches));
    wideMq?.addEventListener('change', (e) => (this.wide = e.matches));
  }

  go(tab: Tab) {
    this.tab = tab;
  }

  /** Android back button: close details first, then go to the app list. */
  back(): boolean {
    if (this.confirm) {
      this.confirm.resolve(false);
      this.confirm = null;
      return true;
    }
    if (!this.wide) {
      if (this.tab === 'apps' && this.selApp) {
        this.selApp = null;
        return true;
      }
      if (this.tab === 'builds' && this.selRepo) {
        this.selRepo = null;
        return true;
      }
      if (this.tab === 'quota' && this.selQuota) {
        this.selQuota = null;
        return true;
      }
      if (this.tab === 'settings' && this.settingsSection) {
        this.settingsSection = null;
        return true;
      }
    }
    if (this.tab !== 'apps') {
      this.tab = 'apps';
      return true;
    }
    return false;
  }

  say(text: string, kind: 'info' | 'ok' | 'error' = 'info') {
    this.toast = { text, kind, at: Date.now() };
    const at = this.toast.at;
    setTimeout(() => {
      if (this.toast?.at === at) this.toast = null;
    }, kind === 'error' ? 7000 : 3500);
  }

  ask(title: string, text: string, ok = 'OK', danger = false): Promise<boolean> {
    return new Promise((resolve) => {
      this.confirm = {
        title,
        text,
        ok,
        danger,
        resolve: (v) => {
          this.confirm = null;
          resolve(v);
        },
      };
    });
  }

  cycleMode() {
    const order: Mode[] = ['auto', 'day', 'night'];
    patchShared({ mode: order[(order.indexOf(shared.mode) + 1) % 3] });
  }

  apply() {
    applyTheme(this.theme, this.night);
  }
}

export const ui = new UI();
