// Interface language: English by default, Portuguese (PT-PT) in Settings. Keys are the English text.
// Report wording (PT/ES/EN) lives in export/reportText.ts; checklist items keep the manual's English text.
import { settings } from './settings.svelte';
import { PT } from './i18n.pt';

export function t(en: string, vars?: Record<string, string | number>): string {
  let s = settings.uiLang === 'pt' ? PT[en] || en : en;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

import { service } from './models';
/** Service name in the interface language. */
export function svcName(code: string): string {
  const s = service(code);
  return settings.uiLang === 'pt' ? s.name.pt : s.name.en;
}
