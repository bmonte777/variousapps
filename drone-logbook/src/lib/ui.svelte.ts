import { settings, patchSettings, type Mode } from './settings.svelte';
import { applyTheme, themeById } from './themes';

export type View =
  | 'flights'
  | 'flight'
  | 'map'
  | 'site'
  | 'fleet'
  | 'battery'
  | 'aircraft'
  | 'reminders'
  | 'checklist'
  | 'gear'
  | 'stats'
  | 'import'
  | 'settings';

export type SheetSize = 'peek' | 'half' | 'full';

export interface Route {
  view: View;
  id?: string;
}

const sysDark = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
const wideMq = typeof window !== 'undefined' ? window.matchMedia('(min-width: 760px)') : null;

class UI {
  route: Route = $state({ view: 'flights' });
  stack: Route[] = [];
  sheet: SheetSize = $state('half');
  wide = $state(wideMq?.matches ?? true);
  systemDark = $state(sysDark?.matches ?? false);
  toast = $state<{ text: string; kind: 'info' | 'ok' | 'error'; at: number } | null>(null);
  replayT = $state(0); // seconds into the selected flight
  playing = $state(false);
  focusMedia = $state<string | null>(null);
  mapPick = $state<{ lat: number; lng: number; t: number } | null>(null);
  checklistOpen = $state(false);

  night = $derived(settings.mode === 'night' || (settings.mode === 'auto' && this.systemDark));
  theme = $derived(themeById(settings.theme));

  constructor() {
    sysDark?.addEventListener('change', (e) => (this.systemDark = e.matches));
    wideMq?.addEventListener('change', (e) => (this.wide = e.matches));
  }

  go(view: View, id?: string) {
    if (this.route.view === view && this.route.id === id) return;
    const top = ['flights', 'map', 'fleet', 'stats', 'settings', 'import'].includes(view);
    if (top) this.stack = [];
    else this.stack.push({ ...this.route });
    this.route = { view, id };
    if (!this.wide && this.sheet === 'peek') this.sheet = 'half';
    this.playing = false;
    this.mapPick = null;
  }

  back(): boolean {
    const prev = this.stack.pop();
    if (prev) {
      this.route = prev;
      this.playing = false;
      return true;
    }
    if (this.route.view !== 'flights') {
      this.route = { view: 'flights' };
      return true;
    }
    return false;
  }

  say(text: string, kind: 'info' | 'ok' | 'error' = 'info') {
    this.toast = { text, kind, at: Date.now() };
    const at = this.toast.at;
    setTimeout(() => {
      if (this.toast?.at === at) this.toast = null;
    }, kind === 'error' ? 6000 : 3500);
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
