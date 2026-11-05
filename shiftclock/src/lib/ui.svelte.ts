import { local, patchLocal, type Mode } from './settings.svelte';
import { applyTheme, themeById } from './themes';
import { today } from './time.ts';

export type View = 'today' | 'week' | 'month' | 'roster' | 'settings';

const sysDark = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
const wideMq = typeof window !== 'undefined' ? window.matchMedia('(min-width: 760px)') : null;

class UI {
  view: View = $state('today');
  date = $state(today()); // the day shown on Today
  month = $state(today().slice(0, 7)); // 'YYYY-MM' shown on Month
  weekOf = $state(today());
  now = $state(Date.now());
  wide = $state(wideMq?.matches ?? true);
  systemDark = $state(sysDark?.matches ?? false);
  toast = $state<{ text: string; kind: 'info' | 'ok' | 'error'; at: number } | null>(null);
  editDate = $state<string | null>(null); // day editor sheet
  importOpen = $state(false);
  frozen = false; // demo / screenshots: keep "now" fixed

  night = $derived(local.mode === 'night' || (local.mode === 'auto' && this.systemDark));
  theme = $derived(themeById(local.theme));
  palette = $derived(this.night ? this.theme.night : this.theme.day);

  constructor() {
    sysDark?.addEventListener('change', (e) => (this.systemDark = e.matches));
    wideMq?.addEventListener('change', (e) => (this.wide = e.matches));
    setInterval(() => {
      if (!this.frozen) this.now = Date.now();
    }, 20_000);
  }

  go(v: View) {
    this.view = v;
  }

  openDay(date: string) {
    this.date = date;
    this.view = 'today';
  }

  say(text: string, kind: 'info' | 'ok' | 'error' = 'info') {
    this.toast = { text, kind, at: Date.now() };
    const at = this.toast.at;
    setTimeout(() => {
      if (this.toast?.at === at) this.toast = null;
    }, kind === 'error' ? 6000 : 3500);
  }

  setMode(m: Mode) {
    patchLocal({ mode: m });
  }

  apply() {
    applyTheme(this.theme, this.night);
  }
}

export const ui = new UI();
