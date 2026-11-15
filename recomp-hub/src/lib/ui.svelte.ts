import { patchSettings, settings, type Mode } from './settings.svelte';
import { applyTheme, themeById, type ModuleId } from './themes';

export type View = ModuleId | 'settings';

export interface Route {
  view: View;
  id?: string;
}

const sysDark = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
const wideMq = typeof window !== 'undefined' ? window.matchMedia('(min-width: 760px)') : null;

class UI {
  route: Route = $state({ view: 'today' });
  stack: Route[] = [];
  wide = $state(wideMq?.matches ?? true);
  systemDark = $state(sysDark?.matches ?? false);
  toast = $state<{ text: string; kind: 'info' | 'ok' | 'error'; at: number } | null>(null);
  night = $derived(settings.mode === 'night' || (settings.mode === 'auto' && this.systemDark));
  theme = $derived(themeById(settings.theme));

  constructor() {
    sysDark?.addEventListener('change', (e) => (this.systemDark = e.matches));
    wideMq?.addEventListener('change', (e) => (this.wide = e.matches));
  }

  go(view: View, id?: string) {
    if (this.route.view === view && this.route.id === id) return;
    if (view === 'settings') this.stack.push({ ...this.route });
    else this.stack = [];
    this.route = { view, id };
    if (typeof window !== 'undefined') document.querySelector('.content')?.scrollTo?.(0, 0);
  }

  back(): boolean {
    const prev = this.stack.pop();
    if (prev) {
      this.route = prev;
      return true;
    }
    if (this.route.view !== 'today') {
      this.route = { view: 'today' };
      return true;
    }
    return false;
  }

  say(text: string, kind: 'info' | 'ok' | 'error' = 'info') {
    this.toast = { text, kind, at: Date.now() };
    const at = this.toast.at;
    setTimeout(() => {
      if (this.toast?.at === at) this.toast = null;
    }, kind === 'error' ? 6000 : 3200);
  }

  setMode(m: Mode) {
    patchSettings({ mode: m });
  }

  cycleMode() {
    const order: Mode[] = ['auto', 'day', 'night'];
    patchSettings({ mode: order[(order.indexOf(settings.mode) + 1) % 3] });
  }

  apply() {
    applyTheme(this.theme, this.night);
  }
}

export const ui = new UI();
