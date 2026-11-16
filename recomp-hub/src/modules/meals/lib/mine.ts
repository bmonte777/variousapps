// Your own recipes and the ones saved from Discover, kept on this device only (decision D3: no
// sync, no Gist files): each one is the library recipe it became, the food names its lines use,
// and the draft it was made from (so it can be edited and checked again). Export writes them to a
// file you keep; Import reads such a file back (the newer copy of a recipe wins).
// Pure code: the tests run it.

import type { Draft } from './draft.ts';
import type { FoodName, LibRecipe } from './types.ts';

export const MINE_KEY = 'recomphub.meals.mine';
export const EXPORT_KIND = 'recomp-hub-recipes';
export const EXPORT_NAME = 'recomp-hub-recipes.json';

export interface MyRecipe {
  r: LibRecipe;
  foods: Record<string, FoodName>;
  draft: Draft;
  added: number;
  updated: number;
}
export interface MineData {
  version: 1;
  recipes: MyRecipe[];
}
export const emptyMine = (): MineData => ({ version: 1, recipes: [] });

const isStr = (x: unknown) => typeof x === 'string';
/** A saved recipe that holds together (anything else in a file or in storage is left out). */
export function validMine(x: unknown): x is MyRecipe {
  if (!x || typeof x !== 'object') return false;
  const m = x as MyRecipe;
  const r = m.r;
  return (
    !!r && isStr(r.id) && /^(own|sp)-[\w-]+$/.test(r.id) && (r.src === 'own' || r.src === 'spoon') && !!r.name && isStr(r.name.en) && isStr(r.name.pt) &&
    Number.isFinite(r.serves) && Number.isFinite(r.time) && !!r.m && Number.isFinite(r.m.kcal) && Number.isFinite(r.m.p) && Array.isArray(r.meal) && Array.isArray(r.tags) && Array.isArray(r.protein) &&
    !!r.steps && Array.isArray(r.steps.en) && Array.isArray(r.swaps) && (!r.ing || Array.isArray(r.ing)) && !!m.foods && typeof m.foods === 'object' && !!m.draft && Array.isArray(m.draft.items) &&
    Number.isFinite(m.added) && Number.isFinite(m.updated)
  );
}
export function loadMine(raw: string | null): MineData {
  try {
    const d = raw ? JSON.parse(raw) : null;
    if (!d || !Array.isArray(d.recipes)) return emptyMine();
    return { version: 1, recipes: d.recipes.filter(validMine) };
  } catch {
    return emptyMine();
  }
}
/** Add or replace one (by id). */
export function upsertMine(d: MineData, rec: MyRecipe): MineData {
  const i = d.recipes.findIndex((x) => x.r.id === rec.r.id);
  const recipes = [...d.recipes];
  if (i >= 0) recipes[i] = { ...rec, added: d.recipes[i].added };
  else recipes.push(rec);
  return { version: 1, recipes };
}
export function removeMine(d: MineData, id: string): MineData {
  return { version: 1, recipes: d.recipes.filter((x) => x.r.id !== id) };
}
/** The food names every saved recipe needs, together. */
export function mineFoods(d: MineData): Record<string, FoodName> {
  const out: Record<string, FoodName> = {};
  for (const x of d.recipes) Object.assign(out, x.foods);
  return out;
}

/** The export file: your recipes, nothing else (no key, no settings). */
export function exportText(d: MineData, now = Date.now()): string {
  return JSON.stringify({ kind: EXPORT_KIND, version: 1, exported: new Date(now).toISOString(), recipes: d.recipes }, null, 1);
}
export interface ImportResult {
  data: MineData;
  added: number;
  updated: number;
  kept: number;
  bad: boolean;
}
/** Read an export file back: new recipes are added, a newer copy replaces an older one. */
export function importText(d: MineData, text: string): ImportResult {
  let f: { kind?: string; recipes?: unknown[] };
  try {
    f = JSON.parse(text);
  } catch {
    return { data: d, added: 0, updated: 0, kept: 0, bad: true };
  }
  if (!f || f.kind !== EXPORT_KIND || !Array.isArray(f.recipes)) return { data: d, added: 0, updated: 0, kept: 0, bad: true };
  let data = d;
  let added = 0;
  let updated = 0;
  let kept = 0;
  for (const x of f.recipes) {
    if (!validMine(x)) continue;
    const have = data.recipes.find((y) => y.r.id === x.r.id);
    if (!have) {
      data = { version: 1, recipes: [...data.recipes, x] };
      added++;
    } else if (x.updated > have.updated) {
      data = upsertMine(data, x);
      updated++;
    } else kept++;
  }
  return { data, added, updated, kept, bad: false };
}
