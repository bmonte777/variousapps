// Plan v7's tea table (section 07 › Tea rotation) links to the matching teas in the Tea module:
// Hibiscus and Nettle to their own screens, Green tea to the list of green teas. The plan's text
// files stay exactly as they are; the links are added when the section is shown.
// Ceylon cinnamon, fenugreek and artichoke are not among Steep's 94 teas, so they have no link.

import { PLAN_TEAS } from './suggest.ts';

export const TEA_HREF = '#tea:';
export const TEA_CAT_HREF = '#tea-cat:';

export function linkPlanTeas(html: string): string {
  let out = html;
  for (const p of PLAN_TEAS) {
    const href = p.id ? TEA_HREF + p.id : p.cat ? TEA_CAT_HREF + p.cat : null;
    if (!href) continue;
    for (const name of [p.en, p.pt]) out = out.split(`<tr><td>${name}</td>`).join(`<tr><td><a href="${href}" class="tea-link">${name}</a></td>`);
  }
  return out;
}

/** What a link points to: a tea, a type of tea, or nothing of ours. */
export function teaLink(href: string): { id: string } | { cat: string } | null {
  if (href.startsWith(TEA_HREF)) return { id: href.slice(TEA_HREF.length) };
  if (href.startsWith(TEA_CAT_HREF)) return { cat: href.slice(TEA_CAT_HREF.length) };
  return null;
}
