// Plan v7's own small meals, as building blocks for the weekly generator, and its 19 recipes'
// ingredients as structured lines for the shopping list. Every number is the plan's
// (LucidField www/apps/recomp-plan.html: the 7-day menu, section 02's "Late box options" table and
// the recipe book):
//  - snacks: the menu's seven Snack plates;
//  - late boxes: section 02's table (150–250 kcal, protein-first), with carbs and fat from the menu
//    day that serves the same box;
//  - breakfast extras, lunch fruit and the sides some recipes are served with: the menu's meal
//    minus the recipe (e.g. Monday's breakfast 600 kcal − overnight oats 519 = the egg-white
//    omelette's 81);
//  - two plates that are meals in the menu without a recipe (Thursday's scrambled-egg breakfast,
//    Sunday's 3-egg omelette dinner).
// Pure data (the tests check the arithmetic against plandata.ts and the food rules).

import type { Slot } from '../../recomp/lib/plandata.ts';
import type { DUnit, FoodName, Tx } from './types.ts';

export type { Slot };
export interface M4 {
  kcal: number;
  p: number;
  c: number;
  f: number;
}
/** One shopping line: a food in the hub's units, or a share of a Plan v7 recipe (hummus, frittata, soup). */
export type Item = { f: string; q: number | null; u: DUnit; g: number } | { rec: string; servings: number };

export interface Block {
  id: string;
  /** main: a plate on its own (scales like a recipe); extra: added to a meal; side: comes with a recipe; snack / late: the slot's plate */
  role: 'main' | 'extra' | 'side' | 'snack' | 'late';
  slots: Slot[];
  name: Tx;
  m: M4;
  /** portable: keeps in a box for work; nostarch: protein plus fruit or veg (after a night); quick: 10 min or made ahead */
  tags: ('portable' | 'nostarch' | 'quick' | 'night-shift')[];
  items: Item[];
  /** where the numbers come from in Plan v7 */
  from: Tx;
  /** needs this recipe cooked this week (a slice of the frittata, the spare soup) */
  needs?: string;
}

const T = (en: string, pt: string): Tx => ({ en, pt });
const MENU = (en: string, pt: string) => T(`Plan v7 menu · ${en}`, `Menu do Plano v7 · ${pt}`);
const LATE = T('Plan v7 · section 02, Late box options', 'Plano v7 · secção 02, opções de caixa da noite');

export const BLOCKS: Block[] = [
  // ---------------------------------------------------------------- plates that are meals
  {
    id: 'b-scramble', role: 'main', slots: ['Breakfast'], tags: ['quick'],
    name: T('3 eggs + 100 g egg whites, scrambled, with spinach, tomato, rye bread and a pear', '3 ovos + 100 g de claras, mexidos, com espinafres, tomate, pão de centeio e uma pera'),
    m: { kcal: 640, p: 43, c: 53, f: 24 }, from: MENU('Thursday breakfast', 'pequeno-almoço de quinta-feira'),
    items: [{ f: 'egg', q: 3, u: 'piece', g: 150 }, { f: 'egg-whites', q: 100, u: 'g', g: 100 }, { f: 'spinach', q: 100, u: 'g', g: 100 }, { f: 'tomato', q: 1, u: 'piece', g: 120 }, { f: 'olive-oil', q: 1, u: 'tsp', g: 5 }, { f: 'rye-bread', q: 60, u: 'g', g: 60 }, { f: 'pear', q: 1, u: 'piece', g: 170 }],
  },
  {
    id: 'd-omelette', role: 'main', slots: ['Dinner'], tags: ['quick'],
    name: T('3-egg omelette with mushrooms, spinach and light cheese, green salad and boiled potato', 'Omelete de 3 ovos com cogumelos, espinafres e queijo fresco light, salada verde e batata cozida'),
    m: { kcal: 590, p: 42, c: 40, f: 26 }, from: MENU('Sunday dinner', 'jantar de domingo'),
    items: [{ f: 'egg', q: 3, u: 'piece', g: 150 }, { f: 'mushrooms', q: 150, u: 'g', g: 150 }, { f: 'spinach', q: 100, u: 'g', g: 100 }, { f: 'queijo-fresco-light', q: 50, u: 'g', g: 50 }, { f: 'olive-oil', q: 1, u: 'tsp', g: 5 }, { f: 'salad-leaves', q: 75, u: 'g', g: 75 }, { f: 'potato', q: 200, u: 'g', g: 200 }],
  },

  // ---------------------------------------------------------------- breakfast extras and lunch fruit
  {
    id: 'x-whites', role: 'extra', slots: ['Breakfast'], tags: ['quick'],
    name: T('Egg-white omelette (150 g whites) with herbs', 'Omelete de claras (150 g de claras) com ervas'),
    m: { kcal: 81, p: 16, c: 2, f: 1 }, from: MENU('Monday breakfast', 'pequeno-almoço de segunda-feira'),
    items: [{ f: 'egg-whites', q: 150, u: 'g', g: 150 }, { f: 'parsley', q: null, u: 'taste', g: 0 }],
  },
  {
    id: 'x-rye-kiwi', role: 'extra', slots: ['Breakfast'], tags: ['quick', 'portable'],
    name: T('1 slice rye bread (50 g) · 2 kiwis', '1 fatia de pão de centeio (50 g) · 2 kiwis'),
    m: { kcal: 214, p: 6, c: 39, f: 1 }, from: MENU('Tuesday breakfast', 'pequeno-almoço de terça-feira'),
    items: [{ f: 'rye-bread', q: 50, u: 'g', g: 50 }, { f: 'kiwi', q: 2, u: 'piece', g: 150 }],
  },
  {
    id: 'x-rye-orange', role: 'extra', slots: ['Breakfast'], tags: ['quick', 'portable'],
    name: T('1 slice rye bread · 1 orange', '1 fatia de pão de centeio · 1 laranja'),
    m: { kcal: 204, p: 6, c: 37, f: 1 }, from: MENU('Saturday breakfast', 'pequeno-almoço de sábado'),
    items: [{ f: 'rye-bread', q: 50, u: 'g', g: 50 }, { f: 'orange', q: 1, u: 'piece', g: 140 }],
  },
  {
    id: 'x-berries', role: 'extra', slots: ['Breakfast'], tags: ['quick', 'portable'],
    name: T('100 g berries · 15 g almonds', '100 g de frutos vermelhos · 15 g de amêndoas'),
    m: { kcal: 131, p: 5, c: 9, f: 8 }, from: MENU('Sunday breakfast', 'pequeno-almoço de domingo'),
    items: [{ f: 'berries', q: 100, u: 'g', g: 100 }, { f: 'almonds', q: 15, u: 'g', g: 15 }],
  },
  {
    id: 'x-orange', role: 'extra', slots: ['Lunch'], tags: ['portable'],
    name: T('1 orange', '1 laranja'),
    m: { kcal: 88, p: 1, c: 16, f: 0 }, from: MENU('Monday lunch', 'almoço de segunda-feira'),
    items: [{ f: 'orange', q: 1, u: 'piece', g: 140 }],
  },
  {
    id: 'x-apple', role: 'extra', slots: ['Lunch'], tags: ['portable'],
    name: T('1 apple', '1 maçã'),
    m: { kcal: 81, p: 1, c: 17, f: 0 }, from: MENU('Friday lunch', 'almoço de sexta-feira'),
    items: [{ f: 'apple', q: 1, u: 'piece', g: 180 }],
  },

  // ---------------------------------------------------------------- what recipes are served with
  {
    id: 'sd-rice', role: 'side', slots: ['Lunch', 'Dinner'], tags: ['portable'],
    name: T('150 g cooked brown rice (50 g raw)', '150 g de arroz integral cozido (50 g cru)'),
    m: { kcal: 180, p: 3, c: 37, f: 1 }, from: MENU('Wednesday lunch', 'almoço de quarta-feira'),
    items: [{ f: 'brown-rice', q: 50, u: 'g', g: 50 }],
  },
  {
    id: 'sd-burger', role: 'side', slots: ['Lunch', 'Dinner'], tags: [],
    name: T('Big green salad · tomato · 150 g sweet potato wedges · 10 ml olive oil', 'Salada verde grande · tomate · 150 g de gomos de batata-doce · 10 ml de azeite'),
    m: { kcal: 271, p: 6, c: 33, f: 11 }, from: MENU('Saturday dinner', 'jantar de sábado'),
    items: [{ f: 'salad-leaves', q: 75, u: 'g', g: 75 }, { f: 'tomato', q: 1, u: 'piece', g: 120 }, { f: 'sweet-potato', q: 150, u: 'g', g: 150 }, { f: 'olive-oil', q: 10, u: 'ml', g: 9 }],
  },

  // ---------------------------------------------------------------- snacks (the menu's seven plates)
  {
    id: 'sn-cottage-apple', role: 'snack', slots: ['Snack'], tags: ['portable', 'nostarch'],
    name: T('150 g cottage cheese · 1 apple', '150 g de queijo cottage · 1 maçã'),
    m: { kcal: 210, p: 18, c: 22, f: 5 }, from: MENU('Monday snack', 'lanche de segunda-feira'),
    items: [{ f: 'cottage-cheese', q: 150, u: 'g', g: 150 }, { f: 'apple', q: 1, u: 'piece', g: 180 }],
  },
  {
    id: 'sn-yog-seeds', role: 'snack', slots: ['Snack'], tags: ['portable', 'nostarch'],
    name: T('200 g plain soy yoghurt · 100 g berries · 15 g pumpkin seeds · 1 apple', '200 g de iogurte de soja natural · 100 g de frutos vermelhos · 15 g de sementes de abóbora · 1 maçã'),
    m: { kcal: 300, p: 14, c: 30, f: 13 }, from: MENU('Tuesday snack', 'lanche de terça-feira'),
    items: [{ f: 'soy-yoghurt', q: 200, u: 'g', g: 200 }, { f: 'berries', q: 100, u: 'g', g: 100 }, { f: 'pumpkin-seeds', q: 15, u: 'g', g: 15 }, { f: 'apple', q: 1, u: 'piece', g: 180 }],
  },
  {
    id: 'sn-hummus-orange', role: 'snack', slots: ['Snack'], tags: ['portable'],
    name: T('Homemade hummus (60 g) · carrot and pepper sticks · 1 orange', 'Húmus caseiro (60 g) · palitos de cenoura e pimento · 1 laranja'),
    m: { kcal: 280, p: 8, c: 39, f: 7 }, from: MENU('Wednesday snack', 'lanche de quarta-feira'),
    items: [{ rec: 'v7-s1', servings: 1 }, { f: 'carrot', q: 1, u: 'piece', g: 80 }, { f: 'red-pepper', q: 0.5, u: 'piece', g: 80 }, { f: 'orange', q: 1, u: 'piece', g: 140 }],
  },
  {
    id: 'sn-yog-walnuts', role: 'snack', slots: ['Snack'], tags: ['portable', 'nostarch'],
    name: T('200 g soy yoghurt · 100 g berries · 15 g walnuts', '200 g de iogurte de soja · 100 g de frutos vermelhos · 15 g de nozes'),
    m: { kcal: 240, p: 11, c: 12, f: 15 }, from: MENU('Thursday snack', 'lanche de quinta-feira'),
    items: [{ f: 'soy-yoghurt', q: 200, u: 'g', g: 200 }, { f: 'berries', q: 100, u: 'g', g: 100 }, { f: 'walnuts', q: 15, u: 'g', g: 15 }],
  },
  {
    id: 'sn-cottage-kiwi', role: 'snack', slots: ['Snack'], tags: ['portable', 'nostarch'],
    name: T('150 g cottage cheese · 2 kiwis · 15 g pumpkin seeds', '150 g de queijo cottage · 2 kiwis · 15 g de sementes de abóbora'),
    m: { kcal: 300, p: 23, c: 23, f: 13 }, from: MENU('Friday snack', 'lanche de sexta-feira'),
    items: [{ f: 'cottage-cheese', q: 150, u: 'g', g: 150 }, { f: 'kiwi', q: 2, u: 'piece', g: 150 }, { f: 'pumpkin-seeds', q: 15, u: 'g', g: 15 }],
  },
  {
    id: 'sn-yog-almonds', role: 'snack', slots: ['Snack'], tags: ['portable', 'nostarch'],
    name: T('200 g soy yoghurt · 100 g berries · 20 g almonds', '200 g de iogurte de soja · 100 g de frutos vermelhos · 20 g de amêndoas'),
    m: { kcal: 260, p: 13, c: 13, f: 15 }, from: MENU('Saturday snack', 'lanche de sábado'),
    items: [{ f: 'soy-yoghurt', q: 200, u: 'g', g: 200 }, { f: 'berries', q: 100, u: 'g', g: 100 }, { f: 'almonds', q: 20, u: 'g', g: 20 }],
  },
  {
    id: 'sn-hummus-apple', role: 'snack', slots: ['Snack'], tags: ['portable'],
    name: T('Homemade hummus · pepper and carrot sticks · 1 apple · 15 g walnuts', 'Húmus caseiro · palitos de pimento e cenoura · 1 maçã · 15 g de nozes'),
    m: { kcal: 350, p: 10, c: 37, f: 17 }, from: MENU('Sunday snack', 'lanche de domingo'),
    items: [{ rec: 'v7-s1', servings: 1 }, { f: 'red-pepper', q: 0.5, u: 'piece', g: 80 }, { f: 'carrot', q: 1, u: 'piece', g: 80 }, { f: 'apple', q: 1, u: 'piece', g: 180 }, { f: 'walnuts', q: 15, u: 'g', g: 15 }],
  },

  // ---------------------------------------------------------------- late boxes (section 02)
  {
    id: 'lb-chicken-hummus', role: 'late', slots: ['Late box'], tags: ['portable'],
    name: T('100 g cold chicken breast · carrot sticks · 40 g hummus', '100 g de peito de frango frio · palitos de cenoura · 40 g de húmus'),
    m: { kcal: 260, p: 28, c: 19, f: 6 }, from: LATE,
    items: [{ f: 'chicken-breast', q: 100, u: 'g', g: 100 }, { f: 'carrot', q: 1, u: 'piece', g: 80 }, { rec: 'v7-s1', servings: 40 / 60 }],
  },
  {
    id: 'lb-frittata', role: 'late', slots: ['Late box'], tags: ['portable', 'night-shift', 'nostarch'], needs: 'v7-r4',
    name: T('1 slice oven frittata (R4) · cherry tomatoes', '1 fatia de fritada de forno (R4) · tomate-cereja'),
    m: { kcal: 221, p: 21, c: 9, f: 11 }, from: LATE,
    items: [{ rec: 'v7-r4', servings: 1 }, { f: 'cherry-tomato', q: 100, u: 'g', g: 100 }],
  },
  {
    id: 'lb-turkey-almonds', role: 'late', slots: ['Late box'], tags: ['portable', 'nostarch'],
    name: T('100 g roast turkey breast · cucumber · 20 g almonds', '100 g de peito de peru assado · pepino · 20 g de amêndoas'),
    m: { kcal: 240, p: 29, c: 6, f: 11 }, from: LATE,
    items: [{ f: 'turkey-breast', q: 100, u: 'g', g: 100 }, { f: 'cucumber', q: 0.5, u: 'piece', g: 150 }, { f: 'almonds', q: 20, u: 'g', g: 20 }],
  },
  {
    id: 'lb-turkey-peppers', role: 'late', slots: ['Late box'], tags: ['portable', 'nostarch'],
    name: T('100 g roast turkey breast · pepper strips · cucumber', '100 g de peito de peru assado · tiras de pimento · pepino'),
    m: { kcal: 160, p: 26, c: 10, f: 2 }, from: MENU('Friday late box', 'caixa da noite de sexta-feira'),
    items: [{ f: 'turkey-breast', q: 100, u: 'g', g: 100 }, { f: 'red-pepper', q: 0.5, u: 'piece', g: 80 }, { f: 'cucumber', q: 0.5, u: 'piece', g: 150 }],
  },
  {
    id: 'lb-edamame', role: 'late', slots: ['Late box'], tags: ['portable', 'nostarch'],
    name: T('150 g steamed edamame, sea salt', '150 g de edamame ao vapor, flor de sal'),
    m: { kcal: 180, p: 18, c: 8, f: 8 }, from: LATE,
    items: [{ f: 'edamame', q: 150, u: 'g', g: 150 }],
  },
  {
    id: 'lb-tuna', role: 'late', slots: ['Late box'], tags: ['portable', 'nostarch'],
    name: T('1½ cans tuna in water · cucumber · cherry tomatoes · lemon', '1½ lata de atum ao natural · pepino · tomate-cereja · limão'),
    m: { kcal: 150, p: 31, c: 4, f: 1 }, from: LATE,
    items: [{ f: 'tuna-canned', q: 120, u: 'g', g: 120 }, { f: 'cucumber', q: 0.5, u: 'piece', g: 150 }, { f: 'cherry-tomato', q: 100, u: 'g', g: 100 }, { f: 'lemon', q: 0.25, u: 'piece', g: 25 }],
  },
  {
    id: 'lb-cheese-tomato', role: 'late', slots: ['Late box'], tags: ['portable', 'nostarch'],
    name: T('100 g queijo fresco light · tomato with oregano', '100 g de queijo fresco light · tomate com orégãos'),
    m: { kcal: 130, p: 13, c: 8, f: 5 }, from: LATE,
    items: [{ f: 'queijo-fresco-light', q: 100, u: 'g', g: 100 }, { f: 'tomato', q: 1, u: 'piece', g: 120 }, { f: 'oregano', q: null, u: 'taste', g: 0 }],
  },
  {
    id: 'lb-cheese-cucumber', role: 'late', slots: ['Late box'], tags: ['portable', 'nostarch'],
    name: T('100 g queijo fresco light · cucumber', '100 g de queijo fresco light · pepino'),
    m: { kcal: 120, p: 13, c: 6, f: 5 }, from: MENU('Saturday late box', 'caixa da noite de sábado'),
    items: [{ f: 'queijo-fresco-light', q: 100, u: 'g', g: 100 }, { f: 'cucumber', q: 0.5, u: 'piece', g: 150 }],
  },
  {
    id: 'lb-soup-egg', role: 'late', slots: ['Late box'], tags: ['portable', 'night-shift'], needs: 'v7-r1',
    name: T('Soup thermos: 450 ml soup-base (R1) + 1 boiled egg', 'Termo de sopa: 450 ml de sopa-base (R1) + 1 ovo cozido'),
    m: { kcal: 212, p: 11, c: 19, f: 10 }, from: LATE,
    items: [{ rec: 'v7-r1', servings: 1 }, { f: 'egg', q: 1, u: 'piece', g: 50 }],
  },
];

export const blockById = (id: string) => BLOCKS.find((b) => b.id === id);

/** Plan v7 recipes that come with a side (the menu adds it to the meal). */
export const SIDES: Record<string, string> = { 'v7-r7': 'sd-rice', 'v7-r8': 'sd-rice', 'v7-r15': 'sd-burger' };
/** Servings that make one portion, where the plan eats more than one (the frittata: 2 slices). */
export const PORTION: Record<string, number> = { 'v7-r4': 2 };
/** Plan v7 recipes made several at a time (R2: "Make 3 jars at once on batch-cook day. They keep 3 days."). */
export const BATCH_SERVES: Record<string, number> = { 'v7-r2': 3 };
/** The soup-base before every lunch (Plan v7: a 450 ml bowl, 1 serving of R1). */
export const SOUP_ID = 'v7-r1';

// ---------------------------------------------------------------- Plan v7 recipes, line by line
const ln = (f: string, q: number | null, u: DUnit, g: number) => ({ f, q, u, g });
/** The 19 Plan v7 recipes' ingredients as structured lines, for the recipe's own servings. */
export const V7_LINES: Record<string, { f: string; q: number | null; u: DUnit; g: number }[]> = {
  'v7-r1': [ln('courgette', 800, 'g', 800), ln('squash', 600, 'g', 600), ln('cauliflower', 400, 'g', 400), ln('carrot', 300, 'g', 300), ln('onion', 2, 'piece', 300), ln('leek', 1, 'piece', 90), ln('garlic', 3, 'piece', 9), ln('olive-oil', 30, 'ml', 27), ln('spinach', 200, 'g', 200), ln('salt', 2, 'tsp', 12), ln('black-pepper', null, 'taste', 0)],
  'v7-r2': [ln('oats', 60, 'g', 60), ln('soy-drink', 250, 'ml', 250), ln('chia', 15, 'g', 15), ln('berries', 100, 'g', 100), ln('walnuts', 15, 'g', 15), ln('cinnamon', 1, 'tsp', 3), ln('salt', 1, 'pinch', 0.4)],
  'v7-r3': [ln('oats', 60, 'g', 60), ln('soy-drink', 250, 'ml', 250), ln('egg-whites', 150, 'g', 150), ln('apple', 1, 'piece', 150), ln('walnuts', 10, 'g', 10), ln('cinnamon', 1, 'tsp', 3), ln('salt', 1, 'pinch', 0.4)],
  'v7-r4': [ln('egg', 8, 'piece', 400), ln('egg-whites', 300, 'g', 300), ln('spinach', 200, 'g', 200), ln('red-pepper', 1, 'piece', 160), ln('green-pepper', 0.5, 'piece', 80), ln('onion', 1, 'piece', 150), ln('queijo-fresco-light', 150, 'g', 150), ln('olive-oil', 10, 'ml', 9), ln('oregano', null, 'taste', 0), ln('black-pepper', null, 'taste', 0), ln('salt', 0.5, 'tsp', 3)],
  'v7-r5': [ln('chickpeas', 150, 'g', 150), ln('tuna-canned', 120, 'g', 120), ln('egg', 1, 'piece', 50), ln('cherry-tomato', 150, 'g', 150), ln('cucumber', 0.5, 'piece', 150), ln('red-pepper', 0.25, 'piece', 40), ln('red-onion', 0.25, 'piece', 40), ln('olive-oil', 10, 'ml', 9), ln('lemon', 0.5, 'piece', 50), ln('parsley', null, 'taste', 0), ln('oregano', null, 'taste', 0), ln('salt', null, 'taste', 0), ln('black-pepper', null, 'taste', 0)],
  'v7-r16': [ln('black-eyed-beans', 200, 'g', 200), ln('mackerel-canned', 90, 'g', 90), ln('tomato', 1, 'piece', 120), ln('green-pepper', 0.5, 'piece', 80), ln('onion', 0.25, 'piece', 40), ln('olive-oil', 5, 'ml', 5), ln('parsley', null, 'taste', 0), ln('red-wine-vinegar', 1, 'tbsp', 15), ln('salt', null, 'taste', 0), ln('black-pepper', null, 'taste', 0)],
  'v7-r6': [ln('salt-cod', 450, 'g', 450), ln('chickpeas', 300, 'g', 300), ln('spinach', 300, 'g', 300), ln('egg', 2, 'piece', 100), ln('onion', 1, 'piece', 150), ln('garlic', 2, 'piece', 6), ln('olive-oil', 25, 'ml', 23), ln('parsley', null, 'taste', 0), ln('red-wine-vinegar', null, 'taste', 0), ln('black-pepper', null, 'taste', 0)],
  'v7-r7': [ln('turkey-breast', 700, 'g', 700), ln('red-lentils', 120, 'g', 120), ln('chickpeas', 300, 'g', 300), ln('passata', 400, 'g', 400), ln('onion', 2, 'piece', 300), ln('spinach', 200, 'g', 200), ln('garlic', 3, 'piece', 9), ln('ginger', 15, 'g', 15), ln('coconut-milk', 100, 'ml', 100), ln('olive-oil', 20, 'ml', 18), ln('curry-powder', 2, 'tbsp', 12), ln('turmeric', 1, 'tsp', 3), ln('cumin', 1, 'tsp', 2), ln('salt', null, 'taste', 0), ln('lemon', 0.5, 'piece', 50)],
  'v7-r8': [ln('turkey-mince', 700, 'g', 700), ln('kidney-beans', 500, 'g', 500), ln('passata', 500, 'g', 500), ln('mixed-peppers', 2, 'piece', 320), ln('onion', 2, 'piece', 300), ln('garlic', 3, 'piece', 9), ln('olive-oil', 20, 'ml', 18), ln('cumin', 2, 'tsp', 4), ln('smoked-paprika', 2, 'tsp', 5), ln('oregano', 1, 'tsp', 1), ln('chilli-powder', null, 'taste', 0), ln('cocoa', 1, 'tsp', 2), ln('salt', null, 'taste', 0)],
  'v7-r9': [ln('sardines', 700, 'g', 700), ln('potato', 450, 'g', 450), ln('red-pepper', 1, 'piece', 160), ln('salad-leaves', 150, 'g', 150), ln('tomato', 2, 'piece', 240), ln('onion', 0.5, 'piece', 75), ln('olive-oil', 20, 'ml', 18), ln('garlic', 2, 'piece', 6), ln('salt', null, 'taste', 0), ln('red-wine-vinegar', null, 'taste', 0), ln('oregano', null, 'taste', 0)],
  'v7-r10': [ln('mackerel', 450, 'g', 450), ln('broccoli', 500, 'g', 500), ln('potato', 400, 'g', 400), ln('olive-oil', 15, 'ml', 14), ln('parsley', 1, 'handful', 15), ln('coriander', 1, 'handful', 15), ln('garlic', 1, 'piece', 3), ln('lemon', 0.5, 'piece', 50), ln('red-wine-vinegar', 1, 'tsp', 5), ln('salt', null, 'taste', 0)],
  'v7-r11': [ln('salmon', 360, 'g', 360), ln('walnuts', 20, 'g', 20), ln('green-beans', 400, 'g', 400), ln('potato', 300, 'g', 300), ln('olive-oil', 5, 'ml', 5), ln('dijon', 1, 'tsp', 5), ln('parsley', null, 'taste', 0), ln('lemon', 1, 'piece', 100), ln('salt', null, 'taste', 0), ln('black-pepper', null, 'taste', 0)],
  'v7-r12': [ln('chicken-thigh', 900, 'g', 900), ln('potato', 800, 'g', 800), ln('mixed-peppers', 2, 'piece', 320), ln('red-onion', 2, 'piece', 300), ln('courgette', 2, 'piece', 400), ln('garlic', 10, 'piece', 30), ln('olive-oil', 30, 'ml', 27), ln('lemon', 1, 'piece', 100), ln('paprika', 1, 'tsp', 2), ln('rosemary', null, 'taste', 0), ln('thyme', null, 'taste', 0), ln('bay-leaf', 1, 'piece', 0.2), ln('salt', null, 'taste', 0)],
  'v7-r13': [ln('horse-mackerel', 800, 'g', 800), ln('brown-rice', 120, 'g', 120), ln('kidney-beans', 200, 'g', 200), ln('tomato', 2, 'piece', 240), ln('onion', 1, 'piece', 150), ln('garlic', 2, 'piece', 6), ln('olive-oil', 20, 'ml', 18), ln('salad-leaves', 100, 'g', 100), ln('bay-leaf', 1, 'piece', 0.2), ln('coriander', null, 'taste', 0), ln('salt', null, 'taste', 0), ln('lemon', 1, 'piece', 100)],
  'v7-r14': [ln('octopus', 1000, 'g', 1000), ln('potato', 500, 'g', 500), ln('grelos', 400, 'g', 400), ln('garlic', 4, 'piece', 12), ln('olive-oil', 30, 'ml', 27), ln('onion', 1, 'piece', 150), ln('bay-leaf', 1, 'piece', 0.2), ln('coriander', null, 'taste', 0), ln('salt', null, 'taste', 0)],
  'v7-r15': [ln('turkey-mince', 900, 'g', 900), ln('oats', 60, 'g', 60), ln('egg', 2, 'piece', 100), ln('onion', 1, 'piece', 150), ln('garlic', 2, 'piece', 6), ln('olive-oil', 10, 'ml', 9), ln('parsley', null, 'taste', 0), ln('smoked-paprika', 1, 'tsp', 2.5), ln('salt', 1, 'tsp', 6), ln('black-pepper', null, 'taste', 0)],
  'v7-s1': [ln('chickpeas', 480, 'g', 480), ln('tahini', 40, 'g', 40), ln('lemon', 1.5, 'piece', 150), ln('garlic', 2, 'piece', 6), ln('olive-oil', 20, 'ml', 18), ln('cumin', 0.5, 'tsp', 1), ln('salt', null, 'taste', 0)],
  'v7-s2': [ln('chickpeas', 400, 'g', 400), ln('olive-oil', 10, 'ml', 9), ln('smoked-paprika', 1, 'tsp', 2.5), ln('cumin', 0.5, 'tsp', 1), ln('garlic-powder', 0.5, 'tsp', 1.5), ln('salt', null, 'taste', 0)],
  'v7-s3': [ln('soy-drink', 300, 'ml', 300), ln('chia', 45, 'g', 45), ln('berries', 160, 'g', 160), ln('walnuts', 30, 'g', 30), ln('cinnamon', 1, 'tsp', 3), ln('vanilla', 1, 'tsp', 4), ln('salt', 1, 'pinch', 0.4)],
};

// ---------------------------------------------------------------- foods the plan uses that the library has no recipe with
const N = (en: string, pt: string, g: 'm' | 'f', o: Partial<FoodName> = {}): FoodName => {
  const two = (s: string): [string, string] => {
    const [a, b] = s.split('|');
    return [a, b ?? a];
  };
  return { en: two(en), pt: two(pt), g, ...o };
};
export const PLAN_FOODS: Record<string, FoodName> = {
  cauliflower: N('cauliflower', 'couve-flor', 'f'),
  oats: N('rolled oats', 'flocos de aveia', 'm', { mass: 'pl', ptMass: 'pl' }),
  chia: N('chia seeds', 'sementes de chia', 'f', { mass: 'pl', ptMass: 'pl' }),
  berries: N('frozen mixed berries', 'frutos vermelhos congelados', 'm', { mass: 'pl', ptMass: 'pl' }),
  walnuts: N('walnut|walnuts', 'noz|nozes', 'f', { mass: 'pl', ptMass: 'pl' }),
  almonds: N('almond|almonds', 'amêndoa|amêndoas', 'f', { mass: 'pl', ptMass: 'pl' }),
  'pumpkin-seeds': N('pumpkin seeds', 'sementes de abóbora', 'f', { mass: 'pl', ptMass: 'pl' }),
  'egg-whites': N('liquid egg whites', 'claras pasteurizadas', 'f', { mass: 'pl', ptMass: 'pl' }),
  apple: N('apple|apples', 'maçã|maçãs', 'f'),
  orange: N('orange|oranges', 'laranja|laranjas', 'f'),
  kiwi: N('kiwi|kiwis', 'kiwi|kiwis', 'm'),
  pear: N('pear|pears', 'pera|peras', 'f'),
  'green-pepper': N('green pepper|green peppers', 'pimento verde|pimentos verdes', 'm'),
  'black-eyed-beans': N('cooked black-eyed beans', 'feijão-frade cozido', 'm', { mass: 'pl' }),
  'mackerel-canned': N('canned mackerel in olive oil, drained', 'cavala em azeite, escorrida', 'f'),
  mackerel: N('mackerel fillet|mackerel fillets', 'filete de cavala|filetes de cavala', 'm', { mass: 'pl', ptMass: 'pl' }),
  'salt-cod': N('soaked salt cod', 'bacalhau demolhado', 'm'),
  'turkey-breast': N('turkey breast', 'peito de peru', 'm'),
  'turkey-mince': N('lean turkey mince', 'peito de peru picado', 'm'),
  'red-lentils': N('dried red lentils', 'lentilhas vermelhas secas', 'f', { mass: 'pl', ptMass: 'pl' }),
  'salad-leaves': N('lettuce or rocket', 'alface ou rúcula', 'f'),
  broccoli: N('broccoli', 'brócolos', 'm', { ptMass: 'pl' }),
  'horse-mackerel': N('horse mackerel (carapau)', 'carapau|carapaus', 'm', { ptMass: 'pl' }),
  octopus: N('frozen octopus', 'polvo congelado', 'm'),
  grelos: N('turnip greens (grelos) or broccoli', 'grelos ou brócolos', 'm', { mass: 'pl', ptMass: 'pl' }),
  dijon: N('Dijon mustard', 'mostarda Dijon', 'f'),
  'garlic-powder': N('garlic powder', 'alho em pó', 'm'),
  vanilla: N('vanilla extract', 'extrato de baunilha', 'm'),
  'cottage-cheese': N('cottage cheese', 'queijo cottage', 'm'),
  'rye-bread': N('rye bread', 'pão de centeio', 'm'),
  edamame: N('frozen edamame', 'edamame congelado', 'm'),
};
