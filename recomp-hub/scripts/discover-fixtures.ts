// Recipes for the Phase 6 tests, made the way the app makes them: Spoonacular answers saved in
// tests/fixtures/spoonacular (no network in CI), recipe pages saved in tests/fixtures/pages, and a
// few of your own typed in Portuguese and English — all through the device's own rules check
// (src/modules/meals/lib/draft.ts) on the ingredient table the app ships (data/foods.json).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkDraft, type Checked, type Draft } from '../src/modules/meals/lib/draft.ts';
import { tableOf, type FoodsFile } from '../src/modules/meals/lib/foodtable.ts';
import { findRecipe, pageDraft } from '../src/modules/meals/lib/schema.ts';
import { hasIngredients, spoonDraft, type SpoonRecipe, type SpoonSearch } from '../src/modules/meals/lib/spoon.ts';
import type { FoodName, LibRecipe } from '../src/modules/meals/lib/types.ts';

const here = dirname(fileURLToPath(import.meta.url));
export const root = join(here, '..');
export const readRoot = (p: string) => readFileSync(join(root, p), 'utf8');
export const FOODS_FILE: FoodsFile = JSON.parse(readRoot('src/modules/meals/data/foods.json'));
export const TABLE = tableOf(FOODS_FILE.foods);

export const spoonFile = (name: string): SpoonSearch => JSON.parse(readRoot(`tests/fixtures/spoonacular/${name}.json`));
export const SPOON_SEARCHES = ['search-main', 'search-breakfast', 'search-pulses'];
export const SPOON_INFO: SpoonRecipe = JSON.parse(readRoot('tests/fixtures/spoonacular/info-640103.json'));
/** Every Spoonacular recipe in the fixtures, complete (the one a search left without ingredients comes from its information answer). */
export function spoonRecipes(): SpoonRecipe[] {
  const all = SPOON_SEARCHES.flatMap((n) => spoonFile(n).results);
  return [...all.filter(hasIngredients), SPOON_INFO];
}
export const page = (name: string) => readRoot(`tests/fixtures/pages/${name}.html`);

/** Your own recipes, typed in the form (Portuguese and English), with fixed ids so the tests repeat. */
export const OWN: Draft[] = [
  {
    src: 'own', id: 'own-test-omelete', name: { en: '', pt: 'Omelete de claras com espinafres e cogumelos' }, serves: 1, time: 10, meal: ['breakfast'], cuisine: 'portuguese', tags: ['portable'],
    items: ['150 g de claras', '2 ovos', '60 g de espinafres', '80 g de cogumelos laminados', '1 colher de chá de azeite', 'sal q.b.', 'pimenta q.b.'].map((text) => ({ text })),
    steps: ['Saltear os cogumelos no azeite.', 'Juntar os espinafres e os ovos batidos com as claras.', 'Cozinhar 3 minutos de cada lado.'], stepsLang: 'pt',
  },
  {
    src: 'own', id: 'own-test-salada', name: { en: 'Tuna and black-eyed bean salad box', pt: '' }, serves: 2, time: 15, meal: ['lunch', 'dinner'], cuisine: 'portuguese', tags: ['portable', 'night-shift'],
    items: ['2 cans tuna in water, drained', '400 g cooked black-eyed beans', '1 red onion, finely chopped', '1 red pepper, diced', '2 tbsp olive oil', '1 tbsp red wine vinegar', '2 tbsp fresh parsley, chopped', 'salt to taste'].map((text) => ({ text })),
    steps: ['Mix everything in a bowl.', 'Pack into two boxes; keeps 2 days in the fridge.'], stepsLang: 'en',
  },
  {
    src: 'own', id: 'own-test-frango', name: { en: '', pt: 'Frango no forno com batata-doce e brócolos' }, serves: 4, time: 40, meal: ['lunch', 'dinner'], cuisine: 'portuguese', tags: ['batch'],
    items: ['800 g de peito de frango', '600 g de batata-doce', '400 g de brócolos', '2 colheres de sopa de azeite', '1 colher de chá de colorau', '3 dentes de alho esmagados', 'sumo de 1 limão', 'sal q.b.'].map((text) => ({ text })),
    steps: ['Aquecer o forno a 200 °C.', 'Temperar o frango com o alho, o colorau, o limão e o azeite.', 'Assar com a batata-doce 30 minutos; juntar os brócolos nos últimos 10.'], stepsLang: 'pt',
  },
];

export interface Extra {
  recipes: LibRecipe[];
  foods: Record<string, FoodName>;
  checked: Checked[];
}
/** The recipes the Phase 6 flows save: every Spoonacular fixture that fits, the two pages, your own three. */
export function extraRecipes(): Extra {
  const drafts: Draft[] = [
    ...spoonRecipes().map(spoonDraft),
    { ...pageDraft(findRecipe(page('receita-bacalhau-com-grao'))!, 'https://www.cozinha-do-dia.pt/bacalhau-com-grao'), id: 'own-test-bacalhau' },
    { ...pageDraft(findRecipe(page('chickpea-spinach-curry'))!, 'https://goodfoodtoday.example/chickpea-spinach-curry'), id: 'own-test-curry', tags: ['batch', 'freezes'] },
    ...OWN,
  ];
  const checked = drafts.map((d) => checkDraft(TABLE, d)).filter((c) => c.ok);
  const foods: Record<string, FoodName> = {};
  for (const c of checked) Object.assign(foods, c.foods);
  return { recipes: checked.map((c) => c.recipe), foods, checked };
}
