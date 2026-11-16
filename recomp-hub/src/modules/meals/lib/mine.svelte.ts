// Your own recipes and the ones saved from Discover, on this device (lib/mine.ts holds the rules;
// no sync, no Gist files — D3). The library everywhere — search, favourites, ratings, the Week,
// swaps, the shopping list, tea pairing — reads them through lib/lib.svelte.ts.

import LIBDATA from '../data/recipes.json';
import { emptyMine, exportText, importText, loadMine, MINE_KEY, mineFoods, removeMine, upsertMine, type ImportResult, type MineData, type MyRecipe } from './mine';
import type { Checked, Draft } from './draft';
import type { FoodName, Library, LibRecipe } from './types';

const BASE = LIBDATA as unknown as Library;

function read(): MineData {
  try {
    return loadMine(typeof localStorage !== 'undefined' ? localStorage.getItem(MINE_KEY) : null);
  } catch {
    return emptyMine();
  }
}

class MineStore {
  d: MineData = $state.raw(read());
  /** every recipe: the library's, then yours and the saved Discover ones */
  all: LibRecipe[] = $derived([...BASE.recipes, ...this.d.recipes.map((x) => x.r)]);
  foods: Record<string, FoodName> = $derived({ ...mineFoods(this.d), ...BASE.foods });
  private save() {
    try {
      localStorage.setItem(MINE_KEY, JSON.stringify(this.d));
    } catch {
      /* storage full or unavailable: kept for this session */
    }
  }
  list(): MyRecipe[] {
    return this.d.recipes;
  }
  get(id: string): MyRecipe | undefined {
    return this.d.recipes.find((x) => x.r.id === id);
  }
  has(id: string): boolean {
    return this.d.recipes.some((x) => x.r.id === id);
  }
  put(c: Checked, draft: Draft): string {
    const now = Date.now();
    const id = c.recipe.id;
    this.d = upsertMine(this.d, { r: c.recipe, foods: c.foods, draft: { ...draft, id }, added: now, updated: now });
    this.save();
    return id;
  }
  remove(id: string) {
    this.d = removeMine(this.d, id);
    this.save();
  }
  exportText(): string {
    return exportText(this.d);
  }
  importText(text: string): ImportResult {
    const r = importText(this.d, text);
    if (!r.bad) {
      this.d = r.data;
      this.save();
    }
    return r;
  }
}

export const mine = new MineStore();
