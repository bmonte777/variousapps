import type { SessionPlan } from './models';
import { patchSettings, settings, type Mode } from './settings.svelte';
import { applyTheme, themeById } from './themes';

export type View =
  | 'today'
  | 'plan'
  | 'train'
  | 'preview'
  | 'library'
  | 'exercise'
  | 'exercise-edit'
  | 'progress'
  | 'session'
  | 'body'
  | 'equipment'
  | 'settings'
  | 'programme-new'
  | 'programme'
  | 'more';

export interface Route {
  view: View;
  id?: string;
}

export interface Draft {
  plan: SessionPlan;
  seed: string;
  templateId?: string;
  programmeId?: string;
  programmeWeek?: number;
  programmeDay?: number;
  planId?: string;
}

const sysDark = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
const wideMq = typeof window !== 'undefined' ? window.matchMedia('(min-width: 760px)') : null;

const TOP: View[] = ['today', 'plan', 'train', 'library', 'progress', 'body', 'equipment', 'settings', 'more'];

class UI {
  route: Route = $state({ view: 'today' });
  stack: Route[] = [];
  wide = $state(wideMq?.matches ?? true);
  systemDark = $state(sysDark?.matches ?? false);
  toast = $state<{ text: string; kind: 'info' | 'ok' | 'error'; at: number } | null>(null);
  draft = $state<Draft | null>(null);
  playing = $state(false);
  night = $derived(settings.mode === 'night' || (settings.mode === 'auto' && this.systemDark));
  theme = $derived(themeById(settings.theme));

  constructor() {
    sysDark?.addEventListener('change', (e) => (this.systemDark = e.matches));
    wideMq?.addEventListener('change', (e) => (this.wide = e.matches));
  }

  go(view: View, id?: string) {
    if (this.route.view === view && this.route.id === id) return;
    if (TOP.includes(view)) this.stack = [];
    else this.stack.push({ ...this.route });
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
