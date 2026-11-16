// The plan's section texts, bundled at build time (no network). English is recomp-plan.html's own
// text; Portuguese is the translation of the same HTML, tag for tag (the tests compare them).

import { settings } from '../../../lib/settings.svelte';

const files = import.meta.glob('../content/*/*.html', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

function get(lang: 'en' | 'pt', id: string): string {
  return files[`../content/${lang}/${id}.html`] ?? '';
}

/** A section's HTML in the chosen language (English when a Portuguese file is missing). */
export function sectionHtml(id: string): string {
  return (settings.lang === 'pt' && get('pt', id)) || get('en', id);
}
