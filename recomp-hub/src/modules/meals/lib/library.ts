// The recipe library's search, filters and sorts, and what a recipe shows in each language.
// Pure code (the recipes are passed in), so the tests run exactly what the app runs.

import type { Lang, LibRecipe, Library, Protein, RecipeSrc, Rule } from './types.ts';
import { ingText, scaleLine } from './qty.ts';
import { CUISINES, MEALS, PROTEINS, RULES, SOURCES, TAGS } from './words.ts';

export type Sort = 'name' | 'quick' | 'kcal' | 'protein' | 'ratio' | 'rating';
export const SORTS: [Sort, string][] = [
  ['name', 'Name A–Z'],
  ['quick', 'Quickest first'],
  ['kcal', 'Fewest kcal first'],
  ['protein', 'Most protein first'],
  ['ratio', 'Most protein per kcal'],
  ['rating', 'Your rating'],
];
export interface Filters {
  protein: Protein | 'all';
  /** at most this many minutes (0 = any) */
  time: number;
  /** at most this many kcal per serving (0 = any) */
  kcal: number;
  /** at least this many g of protein per serving (0 = any) */
  prot: number;
  cuisine: string; // 'all' or a cuisine key
  meal: string; // 'all' or a meal slot
  /** 'all', 'swapped' (the rules changed something), 'none' (fits as written), or one rule */
  swap: 'all' | 'swapped' | 'none' | Rule;
  /** where it comes from: 'all', or Plan v7, TheMealDB, Spoonacular (saved from Discover), yours */
  src: 'all' | RecipeSrc;
}
export const NO_FILTERS: Filters = { protein: 'all', time: 0, kcal: 0, prot: 0, cuisine: 'all', meal: 'all', swap: 'all', src: 'all' };
export const TIME_STEPS = [0, 20, 30, 45];
export const KCAL_STEPS = [0, 400, 500, 600];
export const PROT_STEPS = [0, 25, 35, 45];
export const PROTEIN_KEYS: Protein[] = ['fish', 'seafood', 'poultry', 'eggs', 'pulses'];

export const name = (r: LibRecipe, lang: Lang) => r.name[lang];
export const cuisineName = (k: string, lang: Lang) => CUISINES[k]?.[lang] ?? k;
export const tagName = (k: string, lang: Lang) => TAGS[k]?.[lang] ?? k;
export const proteinName = (k: Protein, lang: Lang) => PROTEINS[k]?.[lang] ?? k;
export const mealName = (k: keyof typeof MEALS, lang: Lang) => MEALS[k]?.[lang] ?? k;
export const ruleName = (k: Rule, lang: Lang) => RULES[k]?.[lang] ?? k;
export const sourceName = (k: RecipeSrc, lang: Lang) => SOURCES[k]?.[lang] ?? k;

/** Lower case, no accents: "Camarão" and "camarao" match. */
export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Ingredient lines of a recipe for `servings` (the plan's own lines are scaled by their numbers). */
export function ingredientLines(lib: Pick<Library, 'foods'>, r: LibRecipe, lang: Lang, servings = r.serves): string[] {
  const factor = servings / r.serves;
  if (r.ing) return r.ing.map((i) => ingText(i, lib.foods[i.f], lang, factor));
  return (r.ingText?.[lang] ?? []).map((l) => scaleLine(l, factor, lang));
}

/** Everything a search looks through: both names, the ingredients, cuisine, tags and proteins. */
export function haystack(lib: Pick<Library, 'foods'>, r: LibRecipe, lang: Lang): string {
  const parts = [r.name.en, r.name.pt, r.desc?.[lang] ?? '', cuisineName(r.cuisine, lang), ...r.tags.map((t) => tagName(t, lang)), ...r.protein.map((p) => proteinName(p, lang)), ...ingredientLines(lib, r, lang)];
  if (r.plan) parts.push(r.plan.code, r.plan.ptName, r.plan.short[lang], 'v7');
  return fold(parts.join(' · '));
}

export function matches(lib: Pick<Library, 'foods'>, r: LibRecipe, query: string, lang: Lang): boolean {
  const q = fold(query.trim());
  if (!q) return true;
  const h = haystack(lib, r, lang);
  return q.split(/\s+/).every((w) => h.includes(w));
}

export function passes(r: LibRecipe, f: Filters): boolean {
  if (f.protein !== 'all' && !r.protein.includes(f.protein)) return false;
  if (f.time && r.time > f.time) return false;
  if (f.kcal && r.m.kcal > f.kcal) return false;
  if (f.prot && r.m.p < f.prot) return false;
  if (f.cuisine !== 'all' && r.cuisine !== f.cuisine) return false;
  if (f.meal !== 'all' && !r.meal.includes(f.meal as never)) return false;
  if (f.swap === 'swapped' && !r.swaps.length) return false;
  if (f.swap === 'none' && r.swaps.length) return false;
  if (f.swap !== 'all' && f.swap !== 'swapped' && f.swap !== 'none' && !r.swaps.some((s) => s.rule === f.swap)) return false;
  if (f.src && f.src !== 'all' && r.src !== f.src) return false;
  return true;
}

export function sortRecipes(list: LibRecipe[], sort: Sort, lang: Lang, ratings: Record<string, number> = {}): LibRecipe[] {
  const byName = (a: LibRecipe, b: LibRecipe) => a.name[lang].localeCompare(b.name[lang], lang === 'pt' ? 'pt' : 'en');
  const cmp: Record<Sort, (a: LibRecipe, b: LibRecipe) => number> = {
    name: byName,
    quick: (a, b) => a.time - b.time || byName(a, b),
    kcal: (a, b) => a.m.kcal - b.m.kcal || byName(a, b),
    protein: (a, b) => b.m.p - a.m.p || byName(a, b),
    ratio: (a, b) => b.m.p / Math.max(1, b.m.kcal) - a.m.p / Math.max(1, a.m.kcal) || byName(a, b),
    rating: (a, b) => (ratings[b.id] ?? 0) - (ratings[a.id] ?? 0) || byName(a, b),
  };
  return [...list].sort(cmp[sort]);
}

export interface Query {
  scope: 'library' | 'plan' | 'favs' | 'mine';
  query: string;
  filters: Filters;
  sort: Sort;
  lang: Lang;
  favs: string[];
  ratings?: Record<string, number>;
}
export function visible(lib: Library, q: Query): LibRecipe[] {
  const inScope = lib.recipes.filter((r) => (q.scope === 'plan' ? r.src === 'v7' : q.scope === 'favs' ? q.favs.includes(r.id) : q.scope === 'mine' ? r.src === 'own' || r.src === 'spoon' : true));
  return sortRecipes(inScope.filter((r) => passes(r, q.filters) && matches(lib, r, q.query, q.lang)), q.sort, q.lang, q.ratings);
}

/** How many recipes each chip would show, with the other filters as they are. */
export function counts<K extends keyof Filters>(lib: Library, q: Query, key: K, values: Filters[K][]): Map<Filters[K], number> {
  const out = new Map<Filters[K], number>();
  for (const v of values) out.set(v, visible(lib, { ...q, filters: { ...q.filters, [key]: v } }).length);
  return out;
}

/** The cuisines present in the library, by name in the language. */
export function cuisines(lib: Library, lang: Lang): string[] {
  return [...new Set(lib.recipes.map((r) => r.cuisine))].sort((a, b) => cuisineName(a, lang).localeCompare(cuisineName(b, lang)));
}

/** Macros against today's targets: share of the day's kcal, and protein against the per-meal goal. */
export function againstTargets(m: { kcal: number; p: number }, kcalTarget: number, protMeal: number) {
  return {
    kcalPct: kcalTarget > 0 ? Math.round((m.kcal / kcalTarget) * 100) : 0,
    protPct: protMeal > 0 ? Math.round((m.p / protMeal) * 100) : 0,
  };
}
