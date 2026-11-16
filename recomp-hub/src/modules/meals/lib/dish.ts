// What a planned dish shows: its name in the language (a library recipe or one of the plan's own
// plates), its photo recipe, the portion in words, and its tea for the moment it is eaten.

import { daySummary } from '../../../lib/clock.svelte';
import { L } from '../../../lib/tr.svelte';
import { currentItems } from '../../shiftclock/lib/engine';
import { addDays } from '../../shiftclock/lib/time';
import { tea } from '../../tea/lib/store.svelte';
import { BLOCKS } from './blocks';
import { recipeById } from './data';
import type { DayOut, Dish } from './generator';
import { pairTea, type Pairing } from './pairing';
import { frac } from './qty';
import type { Lang, LibRecipe } from './types';

export function dishName(d: { kind: 'recipe' | 'block'; id: string }, lang: Lang): string {
  if (d.kind === 'recipe') return recipeById(d.id)?.name[lang] ?? d.id;
  return BLOCKS.find((b) => b.id === d.id)?.name[lang] ?? d.id;
}
export const dishRecipe = (d: { kind: 'recipe' | 'block'; id: string } | null): LibRecipe | undefined => (d && d.kind === 'recipe' ? recipeById(d.id) : undefined);

/** "1¼ servings", "2 slices"-style portion words come from the recipe's servings. */
export function portionText(d: Dish): string {
  if (d.kind === 'block') return d.f === 1 ? '' : L('{0}× the plate', frac(d.f));
  return d.servings === 1 ? L('1 serving') : L('{0} servings', frac(d.servings));
}

/** The tea for each of a day's meals: the Tea module's suggestion at that time, a different one per meal where it can. */
export function dayTeas(day: DayOut, times: Record<string, number | null>): Record<string, Pairing> {
  const sum = daySummary(day.date);
  const dinner = times['Dinner'] ?? null;
  const beds = [...sum.around, ...daySummary(addDays(day.date, 1)).around].flatMap((p) => p.items).filter((i) => i.kind === 'sleep').map((i) => i.start);
  const out: Record<string, Pairing> = {};
  const used: string[] = [];
  for (const s of day.slots) {
    const at = times[s.slot] ?? s.at;
    if (at == null || !s.main) continue;
    const h = new Date(at).getHours();
    const shift = currentItems(sum.around, at).some((i) => i.kind === 'shift');
    const bed = beds.filter((b) => b > at).sort((a, b) => a - b)[0] ?? null;
    const r = dishRecipe(s.main);
    const p = pairTea({ now: at, cutoff: sum.caffeine?.start ?? null, dinner, bed, nightShift: shift && (h >= 22 || h < 6), favs: [...tea.s.favs] }, r?.cuisine ?? null, r?.tags ?? [], used);
    out[s.slot] = p;
    used.push(p.id);
  }
  return out;
}
