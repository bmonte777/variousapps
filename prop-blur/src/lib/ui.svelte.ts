import { patchSettings, settings, type Mode } from './settings.svelte';
import { applyTheme, themeById } from './themes';

export type View = 'calc' | 'settings' | 'how' | 'design';

const sysDark = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
const wideMq = typeof window !== 'undefined' ? window.matchMedia('(min-width: 920px)') : null;
const query = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;

class UI {
  view = $state<View>((query?.get('view') as View) || 'calc');
  wide = $state(wideMq?.matches ?? true);
  systemDark = $state(sysDark?.matches ?? false);
  shot = $state(query?.get('shot') === '1');
  toast = $state<{ text: string; kind: 'info' | 'ok' | 'error'; at: number } | null>(null);
  confirmReset = $state(false);

  night = $derived(settings.mode === 'night' || (settings.mode === 'auto' && this.systemDark));
  theme = $derived(themeById(settings.theme));

  constructor() {
    sysDark?.addEventListener('change', (e) => (this.systemDark = e.matches));
    wideMq?.addEventListener('change', (e) => (this.wide = e.matches));
  }

  go(view: View) {
    this.view = view;
    this.confirmReset = false;
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }

  close() {
    this.go('calc');
  }

  say(text: string, kind: 'info' | 'ok' | 'error' = 'info') {
    this.toast = { text, kind, at: Date.now() };
    const at = this.toast.at;
    setTimeout(() => {
      if (this.toast?.at === at) this.toast = null;
    }, kind === 'error' ? 6500 : 3800);
  }

  cycleMode() {
    const order: Mode[] = ['auto', 'day', 'night'];
    patchSettings({ mode: order[(order.indexOf(settings.mode) + 1) % 3] });
  }

  apply() {
    applyTheme(this.theme, this.night, settings.sun);
  }
}

export const ui = new UI();

/** Query overrides let the screenshot job render a chosen theme/mode without saving it. */
export function applyQueryOverrides() {
  if (!query) return;
  const theme = query.get('theme');
  if (theme && themeById(theme).id === theme) settings.theme = theme;
  const mode = query.get('mode');
  if (mode === 'day' || mode === 'night' || mode === 'auto') settings.mode = mode;
  if (query.get('sun') === '1') settings.sun = true;
  const view = query.get('view');
  if (view === 'settings' || view === 'how' || view === 'calc' || view === 'design') ui.view = view;
}
