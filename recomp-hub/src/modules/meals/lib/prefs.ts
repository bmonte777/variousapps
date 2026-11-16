// What the Meals module keeps on this device: favourites, your 1–5 ratings and the sort.
// Never synced, no Gist files (decision D3). Pure helpers, so the tests run them.

import type { Sort } from './library.ts';

export const MEALS_KEY = 'recomphub.meals';
export interface MealPrefs {
  favs: string[];
  ratings: Record<string, number>;
  sort: Sort;
}
export const DEFAULT_PREFS: MealPrefs = { favs: [], ratings: {}, sort: 'name' };

export function loadPrefs(raw: string | null): MealPrefs {
  try {
    const p = raw ? JSON.parse(raw) : {};
    return {
      favs: Array.isArray(p.favs) ? p.favs.filter((x: unknown) => typeof x === 'string') : [],
      ratings: p.ratings && typeof p.ratings === 'object' ? Object.fromEntries(Object.entries(p.ratings).filter(([, v]) => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 5)) as Record<string, number> : {},
      sort: typeof p.sort === 'string' ? p.sort : 'name',
    };
  } catch {
    return { ...DEFAULT_PREFS, favs: [], ratings: {} };
  }
}
export function toggleFav(p: MealPrefs, id: string): boolean {
  const i = p.favs.indexOf(id);
  if (i >= 0) p.favs.splice(i, 1);
  else p.favs.push(id);
  return i < 0;
}
/** Tapping the same star again clears the rating. */
export function rate(p: MealPrefs, id: string, stars: number) {
  if (p.ratings[id] === stars || stars < 1) delete p.ratings[id];
  else p.ratings[id] = Math.min(5, Math.round(stars));
}
