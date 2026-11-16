// The recipe library as the app ships it (built by scripts/recipes/build.ts; refreshed by the
// "Refresh recipe library" workflow, never at app build time).
import data from '../data/recipes.json';
import type { Library, LibRecipe } from './types.ts';

export const LIB = data as unknown as Library;
export const recipeById = (id: string): LibRecipe | undefined => LIB.recipes.find((r) => r.id === id);
/** Photos are small files in public/meals/img (at most 25 KB each). */
export const imgUrl = (r: LibRecipe) => (r.img ? `./${r.img}` : null);
