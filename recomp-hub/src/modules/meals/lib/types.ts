// The recipe library's data (src/modules/meals/data/recipes.json, written by
// scripts/recipes/build.ts). Every text is stored in English and Portuguese (decision D6).

export interface Tx {
  en: string;
  pt: string;
}
export type Lang = 'en' | 'pt';
export type Protein = 'fish' | 'seafood' | 'poultry' | 'eggs' | 'pulses' | 'tofu';
export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type Rule = 'dairy' | 'white-carbs' | 'potato' | 'protein' | 'time' | 'meal';
export type Size = 'small' | 'medium' | 'large';

/** How a quantity is shown (metric; cups, ounces and pounds are converted at build time). */
export type DUnit = 'g' | 'ml' | 'tsp' | 'tbsp' | 'piece' | 'pinch' | 'bunch' | 'handful' | 'sprig' | 'leaf' | 'slice' | 'taste';

export interface FoodName {
  en: [string, string];
  pt: [string, string];
  g: 'm' | 'f';
  mass?: 'pl';
  ptMass?: 'pl';
  piece?: { en: [string, string]; pt: [string, string]; g: 'm' | 'f' };
}

/** One ingredient line of a library recipe (structured, so the servings scaler is exact). */
export interface Ing {
  /** food key (recipes.json › foods) */
  f: string;
  /** amount for the recipe's servings (null: "to taste") */
  q: number | null;
  u: DUnit;
  size?: Size;
  /** prep words (keys of PREP in words.ts) */
  prep?: string[];
  part?: 'juice' | 'zest';
  /** canned pulses: how many drained cans the amount is */
  cans?: number;
  /** to serve / to garnish: left out of the nutrition when no amount is given */
  opt?: boolean;
  /** the food rules changed this line: the original food and the rule */
  swap?: { from: string; rule: Rule };
  /** grams in the whole recipe (what the nutrition counts; edible part) */
  g: number;
  /** a line of your own or a Discover recipe that matched no food of the table: shown as written, not counted unless the source gave its nutrition */
  raw?: string;
}

export interface Macros {
  kcal: number;
  p: number;
  c: number;
  f: number;
  fib: number;
  sat: number;
  /** grams of alcohol from cooking wine (not shown; it explains the kcal) */
  alc?: number;
}

/** Where a recipe comes from: Plan v7, the TheMealDB library, Discover (Spoonacular) or your own (typed or from a link). */
export type RecipeSrc = 'v7' | 'mealdb' | 'spoon' | 'own';

export interface LibRecipe {
  id: string; // "v7-r1", "mdb-53041", "sp-715538", "own-…"
  src: RecipeSrc;
  /** TheMealDB id */
  ref?: string;
  name: Tx;
  desc?: Tx;
  serves: number;
  /** minutes, start to plate (marinating or soaking is in timeText) */
  time: number;
  timeText?: Tx;
  protein: Protein[];
  cuisine: string;
  meal: MealSlot[];
  tags: string[];
  /** per serving */
  m: Macros;
  /** structured lines (TheMealDB recipes) */
  ing?: Ing[];
  /** the plan's own lines (Plan v7 recipes), scaled by their numbers */
  ingText?: { en: string[]; pt: string[] };
  steps: { en: string[]; pt: string[] };
  notes?: Tx;
  /** what the food rules swapped, for the badges */
  swaps: { from: string; to: string; rule: Rule }[];
  img?: string;
  photo?: { by: string; url: string };
  plan?: { code: string; ptName: string; short: Tx };
  /** on-device recipes: the source's own nutrition per serving (Spoonacular, or the page's), shown next to ours */
  srcM?: Partial<Macros>;
  /** on-device recipes: the method is only in this language (as the source gives it) */
  stepsLang?: Lang;
  /** on-device recipes: ingredient lines the nutrition could not count */
  uncounted?: string[];
  /** on-device recipes: the page it came from */
  link?: string;
}

export interface Library {
  version: number;
  built: string;
  sources: { mealdb: string; usda: string; off: string };
  foods: Record<string, FoodName>;
  recipes: LibRecipe[];
}
