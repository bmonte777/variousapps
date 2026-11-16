// The library the app shows and plans with: the built-in recipes (data/recipes.json) and, after
// them, your own and the saved Discover recipes (on this device). Read through getters, so screens
// and the Week update the moment you save or delete one.

import { mine } from './mine.svelte';
import LIBDATA from '../data/recipes.json';
import type { Library, LibRecipe } from './types';

const BASE = LIBDATA as unknown as Library;

export const LIB: Library = {
  version: BASE.version,
  built: BASE.built,
  sources: BASE.sources,
  get foods() {
    return mine.foods;
  },
  get recipes() {
    return mine.all;
  },
};
export const recipeById = (id: string): LibRecipe | undefined => mine.all.find((r) => r.id === id);
/** Photos: small files in public/meals/img (at most 25 KB each), a Discover photo's address, or your own photo. */
export const imgUrl = (r: LibRecipe) => (!r.img ? null : /^(?:https?:|data:)/.test(r.img) ? r.img : `./${r.img}`);
/** On this device only: yours (typed or from a link) or saved from Discover. */
export const onDevice = (r: LibRecipe) => r.src === 'own' || r.src === 'spoon';
