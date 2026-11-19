// Navigation, toasts and the Day/Night theme.
import { settings } from './settings.svelte';

export type FieldTab = 'checklists' | 'flights' | 'conditions' | 'photos' | 'permissions' | 'details';
export type OfficeTab = 'findings' | 'map' | 'package';

export const ui = $state({
  view: 'home' as 'home' | 'job' | 'console' | 'batteries' | 'permissions' | 'office' | 'settings',
  jobId: '' as string,
  tab: 'checklists' as FieldTab,
  officeTab: 'findings' as OfficeTab,
  runId: '' as string,
  findingId: '' as string,
  toast: '' as string,
  systemDark: typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches,
  narrow: typeof window !== 'undefined' && window.innerWidth < 900,
});

let toastTimer: ReturnType<typeof setTimeout> | null = null;
export function toast(msg: string, ms = 3800) {
  ui.toast = msg;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (ui.toast = ''), ms);
}

export function themeNow(): 'day' | 'night' {
  return settings.theme === 'auto' ? (ui.systemDark ? 'night' : 'day') : settings.theme;
}

export function applyTheme() {
  document.documentElement.setAttribute('data-theme', themeNow());
  document.documentElement.setAttribute('lang', settings.uiLang === 'pt' ? 'pt-PT' : 'en');
}

export function initUi() {
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  mq.addEventListener('change', (e) => (ui.systemDark = e.matches));
  window.addEventListener('resize', () => (ui.narrow = window.innerWidth < 900));
}

export function openJob(id: string, tab: FieldTab = 'checklists') {
  ui.jobId = id;
  ui.tab = tab;
  ui.view = 'job';
}

export function goHome() {
  ui.view = settings.mode === 'office' ? 'office' : 'home';
}
