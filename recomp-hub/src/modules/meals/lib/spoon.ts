// Discover: Spoonacular's recipe search with your food rules as filters, its answers turned into
// drafts (draft.ts checks them with the library's own rules and nutrition), the free plan's daily
// points (the quota meter) and the search cache on the device (nothing is fetched twice).
// The key is pasted once in Settings › Meals and stays on this device (sent only to Spoonacular,
// in the x-api-key header, never in a URL, a Gist or an export). Pure code: the tests run it with
// saved responses (no network in CI); the app passes in its own web request function.

import type { Nutr } from './foodtable.ts';
import type { Draft, DraftItem } from './draft.ts';
import type { MealSlot, Protein } from './types.ts';

export const SPOON_API = 'https://api.spoonacular.com';
export const SPOON_KEY = 'recomphub.meals.spoon';
export const SPOON_CACHE_KEY = 'recomphub.meals.spoon.cache';
export const SPOON_CONSOLE = 'https://spoonacular.com/food-api/console#Profile';
/** The free plan's daily points (Spoonacular's own headers say the real number once a search is made). */
export const FREE_POINTS = 50;
export const PAGE = 10;
const CACHE_MAX = 30;

// ---------------------------------------------------------------- the search
export type SpoonMeal = 'main' | 'breakfast' | 'soup' | 'salad' | 'snack';
export interface SpoonQuery {
  query: string;
  protein: Protein | 'all';
  meal: SpoonMeal;
  /** Spoonacular's cuisine name, '' for any */
  cuisine: string;
  offset: number;
}
export const NO_QUERY: SpoonQuery = { query: '', protein: 'all', meal: 'main', cuisine: '', offset: 0 };
/** What Spoonacular can't serve within your rules (no swap exists): left out of the search itself. */
export const EXCLUDE = ['beef', 'pork', 'lamb', 'veal', 'duck', 'goat', 'venison', 'puff pastry', 'shortcrust pastry', 'ravioli', 'tortellini', 'gnocchi', 'condensed milk', 'ice cream'];
/** A protein chip adds the words Spoonacular searches by. */
export const PROTEIN_WORDS: Record<Protein, string> = { fish: 'fish', seafood: 'shrimp', poultry: 'chicken', eggs: 'egg', pulses: 'lentil chickpea beans', tofu: 'tofu' };
export const SPOON_TYPE: Record<SpoonMeal, string> = { main: 'main course', breakfast: 'breakfast', soup: 'soup', salad: 'salad', snack: 'snack' };
/** Spoonacular's cuisines → the library's ('' = look at the next one; the rest show as "Other"). */
export const SPOON_CUISINE: Record<string, string> = {
  african: 'african', american: 'american', british: 'british', cajun: 'american', caribbean: 'caribbean', chinese: 'chinese', 'eastern european': 'eastern-european', european: 'world', french: 'french', german: 'world',
  greek: 'greek', indian: 'indian', irish: 'british', italian: 'italian', japanese: 'japanese', jewish: 'middle-eastern', korean: 'world', 'latin american': 'latin-american', mediterranean: '', mexican: 'mexican',
  'middle eastern': 'middle-eastern', nordic: 'nordic', southern: 'american', spanish: 'spanish', thai: 'thai', vietnamese: 'vietnamese', portuguese: 'portuguese', moroccan: 'north-african', turkish: 'turkish', asian: 'world',
};
export const SPOON_CUISINES = ['Mediterranean', 'Spanish', 'Greek', 'Italian', 'French', 'Middle Eastern', 'Indian', 'Thai', 'Vietnamese', 'Chinese', 'Japanese', 'Mexican', 'Caribbean', 'American', 'British'];

/** The search's address (without the key: it goes in a header). Your rules are the filters. */
export function searchUrl(q: SpoonQuery): string {
  const p = new URLSearchParams();
  const words = [q.query.trim(), q.protein !== 'all' ? PROTEIN_WORDS[q.protein] : ''].filter(Boolean).join(' ');
  if (words) p.set('query', words);
  p.set('type', SPOON_TYPE[q.meal]);
  if (q.cuisine) p.set('cuisine', q.cuisine);
  p.set('excludeIngredients', EXCLUDE.join(','));
  p.set('maxReadyTime', '45');
  p.set('instructionsRequired', 'true');
  p.set('addRecipeNutrition', 'true');
  p.set('addRecipeInstructions', 'true');
  p.set('fillIngredients', 'true');
  if (!words) p.set('sort', 'popularity');
  p.set('number', String(PAGE));
  p.set('offset', String(q.offset));
  return `${SPOON_API}/recipes/complexSearch?${p.toString()}`;
}
/** One recipe in full, when a search answer lacks its ingredients (1 point + 0.1 for the nutrition). */
export const infoUrl = (id: string | number) => `${SPOON_API}/recipes/${id}/information?includeNutrition=true`;
/** Points a search costs (Spoonacular's documented prices), used only when its headers are missing. */
export const searchCost = (n: number) => Math.round((1 + 0.01 * n + 0.025 * n * 3) * 100) / 100;

// ---------------------------------------------------------------- the answer
export interface SpoonNutrient {
  name: string;
  amount: number;
  unit?: string;
}
export interface SpoonIngredient {
  id?: number;
  name?: string;
  nameClean?: string | null;
  original?: string;
  originalName?: string;
  amount?: number;
  unit?: string;
  unitShort?: string;
  measures?: { metric?: { amount: number; unitShort: string }; us?: { amount: number; unitShort: string } };
}
export interface SpoonRecipe {
  id: number;
  title: string;
  image?: string;
  servings?: number;
  readyInMinutes?: number;
  sourceUrl?: string;
  spoonacularSourceUrl?: string;
  sourceName?: string;
  creditsText?: string;
  cuisines?: string[];
  dishTypes?: string[];
  instructions?: string | null;
  analyzedInstructions?: { name?: string; steps: { number?: number; step: string }[] }[];
  extendedIngredients?: SpoonIngredient[];
  missedIngredients?: SpoonIngredient[];
  usedIngredients?: SpoonIngredient[];
  nutrition?: {
    nutrients?: SpoonNutrient[];
    ingredients?: (SpoonIngredient & { nutrients?: SpoonNutrient[] })[];
  };
}
export interface SpoonSearch {
  results: SpoonRecipe[];
  offset?: number;
  number?: number;
  totalResults?: number;
}

const nutrient = (list: SpoonNutrient[] | undefined, name: string) => list?.find((n) => n.name.toLowerCase() === name.toLowerCase())?.amount ?? 0;
/** A Spoonacular nutrient list as the table's numbers (carbs with their fibre, as the table keeps them). */
function nutrOf(list: SpoonNutrient[] | undefined, k = 1): Nutr {
  return { kcal: nutrient(list, 'Calories') * k, p: nutrient(list, 'Protein') * k, f: nutrient(list, 'Fat') * k, c: nutrient(list, 'Carbohydrates') * k, fib: nutrient(list, 'Fiber') * k, sat: nutrient(list, 'Saturated Fat') * k };
}
const r0 = (x: number) => Math.round(x);
/** Spoonacular's own numbers per serving, as the recipe screen shows ours (carbs without the fibre). */
export function spoonMacros(r: SpoonRecipe) {
  const n = r.nutrition?.nutrients;
  if (!n?.length) return undefined;
  const fib = nutrient(n, 'Fiber');
  return { kcal: r0(nutrient(n, 'Calories')), p: r0(nutrient(n, 'Protein')), c: r0(Math.max(0, nutrient(n, 'Carbohydrates') - fib)), f: r0(nutrient(n, 'Fat')), fib: r0(fib), sat: Math.round(nutrient(n, 'Saturated Fat') * 10) / 10 };
}
/** Is an answer complete enough to save without asking Spoonacular again? */
export const hasIngredients = (r: SpoonRecipe) => !!(r.extendedIngredients?.length || r.missedIngredients?.length || r.usedIngredients?.length);

const num = (x: number) => String(Math.round(x * 100) / 100);
function lineText(i: SpoonIngredient): string {
  if (i.original?.trim()) return i.original.trim();
  const m = i.measures?.metric;
  const amount = m?.amount ?? i.amount;
  const unit = m?.unitShort ?? i.unitShort ?? i.unit ?? '';
  return `${amount != null ? num(amount) : ''} ${unit} ${i.nameClean || i.name || ''}`.replace(/\s+/g, ' ').trim();
}
function mealsOf(types: string[]): { meal: MealSlot[]; notMeal: boolean } {
  const t = types.map((x) => x.toLowerCase());
  const notMeal = t.some((x) => /dessert|beverage|drink|sauce|condiment|dip|spread|marinade|dressing/.test(x)) && !t.some((x) => /main|lunch|dinner|breakfast/.test(x));
  const meal = new Set<MealSlot>();
  if (t.some((x) => /breakfast|brunch|morning/.test(x))) meal.add('breakfast');
  if (t.some((x) => /main|lunch|dinner|soup|salad/.test(x))) {
    meal.add('lunch');
    meal.add('dinner');
  }
  if (t.some((x) => /snack|appetizer|antipast|starter|finger food|side dish/.test(x))) meal.add('snack');
  return { meal: meal.size ? [...meal] : ['lunch', 'dinner'], notMeal };
}
const stripHtml = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

/** One Spoonacular recipe → a draft for the rules check (method in English, as Spoonacular gives it). */
export function spoonDraft(r: SpoonRecipe): Draft {
  const ings = r.extendedIngredients?.length ? r.extendedIngredients : [...(r.usedIngredients || []), ...(r.missedIngredients || [])];
  const serves = Math.max(1, Math.round(r.servings || 1));
  // the per-serving nutrition Spoonacular gives for each ingredient (used only where our table has no food)
  const per = r.nutrition?.ingredients || [];
  const items: DraftItem[] = ings.map((i) => {
    const n = per.find((x) => (i.id != null && x.id === i.id) || (x.name && (x.name === i.name || x.name === i.nameClean)));
    const it: DraftItem = { text: lineText(i) };
    if (n?.nutrients?.length) it.srcN = nutrOf(n.nutrients, serves);
    return it;
  });
  let steps = (r.analyzedInstructions || []).flatMap((s) => s.steps.map((x) => x.step.trim())).filter(Boolean);
  if (!steps.length && r.instructions) steps = stripHtml(r.instructions).split(/(?<=\.)\s+(?=[A-Z])/).filter(Boolean);
  const { meal, notMeal } = mealsOf(r.dishTypes || []);
  const cuisine = (r.cuisines || []).map((c) => SPOON_CUISINE[c.toLowerCase()]).find(Boolean) ?? 'world';
  const by = r.sourceName || r.creditsText;
  const tags: string[] = [];
  const types = (r.dishTypes || []).join(' ');
  if (serves >= 4 && /soup|stew|curry|chili/i.test(`${r.title} ${types}`)) tags.push('batch', 'freezes');
  return {
    src: 'spoon',
    ref: String(r.id),
    name: { en: r.title.trim(), pt: '' },
    serves,
    time: Math.round(r.readyInMinutes || 0),
    meal,
    cuisine,
    tags,
    items,
    steps,
    stepsLang: 'en',
    ...(r.image ? { img: r.image } : {}),
    link: r.sourceUrl || r.spoonacularSourceUrl || `https://spoonacular.com/recipes/${r.id}`,
    credit: by ? `Spoonacular · ${by}` : 'Spoonacular',
    ...(spoonMacros(r) ? { srcM: spoonMacros(r) } : {}),
    ...(notMeal ? { notMeal: true } : {}),
  };
}

// ---------------------------------------------------------------- the quota meter
export interface Quota {
  /** points used today (UTC day, as Spoonacular counts) */
  used: number;
  /** points left today, when Spoonacular said */
  left: number | null;
  day: string;
  /** worked out here from the documented prices (no headers came back) */
  est?: boolean;
}
export const utcDay = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
/** Points a day: what Spoonacular says (used + left), else the free plan's. */
export const quotaLimit = (q: Quota) => (q.left != null ? Math.round((q.used + q.left) * 100) / 100 : FREE_POINTS);
/** The quota after a request: Spoonacular's own headers when they came back, else our estimate. */
export function nextQuota(prev: Quota | null, headers: Record<string, string>, cost: number, now = Date.now()): Quota {
  const day = utcDay(now);
  const used = Number(headers['x-api-quota-used']);
  const left = Number(headers['x-api-quota-left']);
  if (Number.isFinite(used) && headers['x-api-quota-used'] != null) return { used, left: Number.isFinite(left) && headers['x-api-quota-left'] != null ? left : null, day };
  const base = prev && prev.day === day ? prev : { used: 0, left: null, day };
  return { used: Math.round((base.used + cost) * 100) / 100, left: base.left != null ? Math.max(0, base.left - cost) : null, day, est: true };
}
/** Today's quota (a new UTC day starts at zero). */
export const quotaToday = (q: Quota | null, now = Date.now()): Quota => (q && q.day === utcDay(now) ? q : { used: 0, left: null, day: utcDay(now) });

// ---------------------------------------------------------------- the cache
export interface CacheEntry {
  at: number;
  total: number;
  results: SpoonRecipe[];
}
export type SpoonCache = Record<string, CacheEntry>;
export function loadCache(raw: string | null): SpoonCache {
  try {
    const c = raw ? JSON.parse(raw) : {};
    return c && typeof c === 'object' && !Array.isArray(c) ? c : {};
  } catch {
    return {};
  }
}
/** Keep the answer (trimmed to what Discover uses), and only the newest searches. */
export function putCache(c: SpoonCache, url: string, ans: SpoonSearch, now = Date.now()): SpoonCache {
  const out: SpoonCache = { ...c, [url]: { at: now, total: ans.totalResults ?? ans.results.length, results: ans.results.map(trim) } };
  const keys = Object.keys(out).sort((a, b) => out[b].at - out[a].at);
  for (const k of keys.slice(CACHE_MAX)) delete out[k];
  return out;
}
function trim(r: SpoonRecipe): SpoonRecipe {
  const ing = (i: SpoonIngredient): SpoonIngredient => ({ id: i.id, name: i.name, nameClean: i.nameClean, original: i.original, amount: i.amount, unit: i.unit, ...(i.measures?.metric ? { measures: { metric: i.measures.metric } } : {}) });
  const keep = ['Calories', 'Protein', 'Fat', 'Carbohydrates', 'Fiber', 'Saturated Fat'];
  return {
    id: r.id, title: r.title, image: r.image, servings: r.servings, readyInMinutes: r.readyInMinutes, sourceUrl: r.sourceUrl, spoonacularSourceUrl: r.spoonacularSourceUrl, sourceName: r.sourceName, creditsText: r.creditsText,
    cuisines: r.cuisines, dishTypes: r.dishTypes, analyzedInstructions: r.analyzedInstructions?.map((s) => ({ steps: s.steps.map((x) => ({ step: x.step })) })), instructions: r.analyzedInstructions?.length ? undefined : r.instructions,
    extendedIngredients: r.extendedIngredients?.map(ing), missedIngredients: r.missedIngredients?.map(ing), usedIngredients: r.usedIngredients?.map(ing),
    nutrition: r.nutrition ? { nutrients: r.nutrition.nutrients?.filter((n) => keep.includes(n.name)), ingredients: r.nutrition.ingredients?.map((i) => ({ id: i.id, name: i.name, amount: i.amount, unit: i.unit, nutrients: i.nutrients?.filter((n) => keep.includes(n.name)) })) } : undefined,
  };
}

// ---------------------------------------------------------------- one request
export type Http = (url: string, opts: { headers: Record<string, string> }) => Promise<{ status: number; headers: Record<string, string>; text: string }>;
export type SpoonError = 'no-key' | 'bad-key' | 'quota' | 'offline' | 'failed';
export interface SearchOut {
  ok: boolean;
  error?: SpoonError;
  results: SpoonRecipe[];
  total: number;
  cached: boolean;
  quota: Quota;
}
/** A search: from the cache if it was made before, else from Spoonacular (the key in a header). */
export async function search(http: Http, key: string, q: SpoonQuery, cache: SpoonCache, quota: Quota | null, now = Date.now()): Promise<SearchOut & { cache: SpoonCache }> {
  const url = searchUrl(q);
  const today = quotaToday(quota, now);
  const hit = cache[url];
  if (hit) return { ok: true, results: hit.results, total: hit.total, cached: true, quota: today, cache };
  if (!key.trim()) return { ok: false, error: 'no-key', results: [], total: 0, cached: false, quota: today, cache };
  let res;
  try {
    res = await http(url, { headers: { 'x-api-key': key.trim(), Accept: 'application/json' } });
  } catch {
    return { ok: false, error: 'offline', results: [], total: 0, cached: false, quota: today, cache };
  }
  if (res.status === 401 || res.status === 403) return { ok: false, error: 'bad-key', results: [], total: 0, cached: false, quota: today, cache };
  if (res.status === 402) return { ok: false, error: 'quota', results: [], total: 0, cached: false, quota: { ...nextQuota(today, res.headers, 0, now), left: 0 }, cache };
  if (res.status < 200 || res.status >= 300) return { ok: false, error: 'failed', results: [], total: 0, cached: false, quota: today, cache };
  let ans: SpoonSearch;
  try {
    ans = JSON.parse(res.text);
  } catch {
    return { ok: false, error: 'failed', results: [], total: 0, cached: false, quota: today, cache };
  }
  const results = Array.isArray(ans.results) ? ans.results : [];
  const next = putCache(cache, url, { ...ans, results }, now);
  return { ok: true, results: next[url].results, total: next[url].total, cached: false, quota: nextQuota(today, res.headers, searchCost(results.length), now), cache: next };
}
/** One recipe in full (when a search answer came without its ingredients). */
export async function fetchInfo(http: Http, key: string, id: number, quota: Quota | null, now = Date.now()): Promise<{ ok: boolean; error?: SpoonError; recipe?: SpoonRecipe; quota: Quota }> {
  const today = quotaToday(quota, now);
  try {
    const res = await http(infoUrl(id), { headers: { 'x-api-key': key.trim(), Accept: 'application/json' } });
    if (res.status === 401 || res.status === 403) return { ok: false, error: 'bad-key', quota: today };
    if (res.status === 402) return { ok: false, error: 'quota', quota: { ...today, left: 0 } };
    if (res.status < 200 || res.status >= 300) return { ok: false, error: 'failed', quota: today };
    return { ok: true, recipe: JSON.parse(res.text), quota: nextQuota(today, res.headers, 1.1, now) };
  } catch {
    return { ok: false, error: 'offline', quota: today };
  }
}
