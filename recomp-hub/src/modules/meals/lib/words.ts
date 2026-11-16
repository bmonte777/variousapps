// The recipe library's small vocabularies, in English and Portuguese: prep words (which agree with
// the food in Portuguese), cuisines, tags, proteins, meals and the food-rule badges.

import type { MealSlot, Protein, RecipeSrc, Rule, Tx } from './types.ts';

/** Portuguese: one word for all, or [masc. sing., fem. sing., masc. pl., fem. pl.]. */
export type PtWord = string | [string, string, string, string];
export const PREP: Record<string, { en: string; pt: PtWord }> = {
  'finely chopped': { en: 'finely chopped', pt: ['picado finamente', 'picada finamente', 'picados finamente', 'picadas finamente'] },
  'roughly chopped': { en: 'roughly chopped', pt: ['picado grosseiramente', 'picada grosseiramente', 'picados grosseiramente', 'picadas grosseiramente'] },
  chopped: { en: 'chopped', pt: ['picado', 'picada', 'picados', 'picadas'] },
  diced: { en: 'diced', pt: 'em cubos' },
  'thinly sliced': { en: 'thinly sliced', pt: 'em fatias finas' },
  sliced: { en: 'sliced', pt: 'às fatias' },
  'in rings': { en: 'in rings', pt: 'às rodelas' },
  'in strips': { en: 'in strips', pt: 'às tiras' },
  'in chunks': { en: 'in chunks', pt: 'em pedaços' },
  'in wedges': { en: 'in wedges', pt: 'em gomos' },
  'bite-sized': { en: 'in bite-sized pieces', pt: 'em pedaços pequenos' },
  minced: { en: 'minced', pt: ['picado muito fino', 'picada muito fina', 'picados muito finos', 'picadas muito finas'] },
  crushed: { en: 'crushed', pt: ['esmagado', 'esmagada', 'esmagados', 'esmagadas'] },
  grated: { en: 'grated', pt: ['ralado', 'ralada', 'ralados', 'raladas'] },
  shredded: { en: 'shredded', pt: 'em tiras finas' },
  beaten: { en: 'beaten', pt: ['batido', 'batida', 'batidos', 'batidas'] },
  peeled: { en: 'peeled', pt: ['descascado', 'descascada', 'descascados', 'descascadas'] },
  drained: { en: 'drained', pt: ['escorrido', 'escorrida', 'escorridos', 'escorridas'] },
  rinsed: { en: 'rinsed', pt: ['passado por água', 'passada por água', 'passados por água', 'passadas por água'] },
  halved: { en: 'halved', pt: ['cortado ao meio', 'cortada ao meio', 'cortados ao meio', 'cortadas ao meio'] },
  quartered: { en: 'quartered', pt: ['cortado em quartos', 'cortada em quartos', 'cortados em quartos', 'cortadas em quartos'] },
  'in matchsticks': { en: 'in matchsticks', pt: 'em palitos' },
  spiralised: { en: 'spiralised', pt: 'em esparguete' },
  'to serve': { en: 'to serve', pt: 'para servir' },
  'to garnish': { en: 'to garnish', pt: 'para decorar' },
  soaked: { en: 'soaked', pt: ['demolhado', 'demolhada', 'demolhados', 'demolhadas'] },
  deseeded: { en: 'deseeded', pt: 'sem sementes' },
  trimmed: { en: 'trimmed', pt: ['aparado', 'aparada', 'aparados', 'aparadas'] },
  skinless: { en: 'skinless', pt: 'sem pele' },
  boneless: { en: 'boneless', pt: 'sem osso' },
  'skin on': { en: 'skin on', pt: 'com pele' },
  cooked: { en: 'cooked', pt: ['cozido', 'cozida', 'cozidos', 'cozidas'] },
  frozen: { en: 'frozen', pt: ['congelado', 'congelada', 'congelados', 'congeladas'] },
  'leaves picked': { en: 'leaves picked', pt: 'só as folhas' },
  'stalks and leaves separated': { en: 'stalks and leaves separated', pt: 'pés e folhas separados' },
  bruised: { en: 'bruised', pt: ['pisado', 'pisada', 'pisados', 'pisadas'] },
  torn: { en: 'torn', pt: ['rasgado', 'rasgada', 'rasgados', 'rasgadas'] },
  'cleaned and scrubbed': { en: 'cleaned and scrubbed', pt: ['limpo e escovado', 'limpa e escovada', 'limpos e escovados', 'limpas e escovadas'] },
  'gutted and scaled': { en: 'gutted and scaled', pt: ['amanhado e sem escamas', 'amanhada e sem escamas', 'amanhados e sem escamas', 'amanhadas e sem escamas'] },
  'in large chunks': { en: 'in large chunks', pt: 'em pedaços grandes' },
  'in rings or strips': { en: 'in rings or strips', pt: 'às rodelas ou tiras' },
  'zest and juice': { en: 'zest and juice', pt: 'raspa e sumo' },
  toasted: { en: 'toasted', pt: ['torrado', 'torrada', 'torrados', 'torradas'] },
  flaked: { en: 'flaked', pt: ['lascado', 'lascada', 'lascados', 'lascadas'] },
};

export function ptWord(w: PtWord, g: 'm' | 'f', plural: boolean): string {
  if (typeof w === 'string') return w;
  return w[(g === 'f' ? 1 : 0) + (plural ? 2 : 0)];
}

export const CUISINES: Record<string, Tx> = {
  portuguese: { en: 'Portuguese', pt: 'Portuguesa' },
  spanish: { en: 'Spanish', pt: 'Espanhola' },
  french: { en: 'French', pt: 'Francesa' },
  italian: { en: 'Italian', pt: 'Italiana' },
  greek: { en: 'Greek', pt: 'Grega' },
  british: { en: 'British', pt: 'Britânica' },
  turkish: { en: 'Turkish', pt: 'Turca' },
  'north-african': { en: 'North African', pt: 'Norte-africana' },
  'middle-eastern': { en: 'Middle Eastern', pt: 'Médio Oriente' },
  indian: { en: 'Indian', pt: 'Indiana' },
  thai: { en: 'Thai', pt: 'Tailandesa' },
  vietnamese: { en: 'Vietnamese', pt: 'Vietnamita' },
  chinese: { en: 'Chinese', pt: 'Chinesa' },
  japanese: { en: 'Japanese', pt: 'Japonesa' },
  mexican: { en: 'Mexican', pt: 'Mexicana' },
  american: { en: 'American', pt: 'Americana' },
  caribbean: { en: 'Caribbean', pt: 'Caribenha' },
  australian: { en: 'Australian', pt: 'Australiana' },
  african: { en: 'African', pt: 'Africana' },
  brazilian: { en: 'Brazilian', pt: 'Brasileira' },
  'latin-american': { en: 'Latin American', pt: 'Latino-americana' },
  nordic: { en: 'Nordic', pt: 'Nórdica' },
  'eastern-european': { en: 'Eastern European', pt: 'Europa de Leste' },
  // Discover and your own recipes: a cuisine the library has no name for
  world: { en: 'Other', pt: 'Outra' },
};

/** Where a recipe comes from (the badge on its card and the Library's source filter). */
export const SOURCES: Record<RecipeSrc, Tx> = {
  v7: { en: 'Plan v7', pt: 'Plano v7' },
  mealdb: { en: 'TheMealDB', pt: 'TheMealDB' },
  spoon: { en: 'Spoonacular', pt: 'Spoonacular' },
  own: { en: 'Yours', pt: 'Sua' },
};

export const TAGS: Record<string, Tx> = {
  quick: { en: 'Under 25 min', pt: 'Menos de 25 min' },
  'one-pot': { en: 'One pot', pt: 'Uma só panela' },
  batch: { en: 'Batch cook', pt: 'Para fazer em lote' },
  portable: { en: 'Takes to work', pt: 'Para levar' },
  grill: { en: 'Grill or barbecue', pt: 'Grelhador ou churrasco' },
  oven: { en: 'Oven', pt: 'Forno' },
  soup: { en: 'Soup', pt: 'Sopa' },
  salad: { en: 'Salad', pt: 'Salada' },
  curry: { en: 'Curry', pt: 'Caril' },
  stew: { en: 'Stew', pt: 'Guisado' },
  'stir-fry': { en: 'Stir-fry', pt: 'Salteado' },
  spicy: { en: 'Spicy', pt: 'Picante' },
  'no-cook': { en: 'No cooking', pt: 'Sem cozinhar' },
  'omega-3': { en: 'Oily fish', pt: 'Peixe gordo' },
  'high-fibre': { en: 'High fibre', pt: 'Rico em fibra' },
  light: { en: 'Light', pt: 'Leve' },
  freezes: { en: 'Freezes', pt: 'Congela' },
  'night-shift': { en: 'Night-shift box', pt: 'Caixa do turno da noite' },
  breakfast: { en: 'Breakfast', pt: 'Pequeno-almoço' },
};

export const PROTEINS: Record<Protein, Tx> = {
  fish: { en: 'Fish', pt: 'Peixe' },
  seafood: { en: 'Seafood', pt: 'Marisco' },
  poultry: { en: 'Chicken & turkey', pt: 'Frango e peru' },
  eggs: { en: 'Eggs', pt: 'Ovos' },
  pulses: { en: 'Pulses', pt: 'Leguminosas' },
  tofu: { en: 'Tofu', pt: 'Tofu' },
};

export const MEALS: Record<MealSlot, Tx> = {
  breakfast: { en: 'Breakfast', pt: 'Pequeno-almoço' },
  lunch: { en: 'Lunch', pt: 'Almoço' },
  dinner: { en: 'Dinner', pt: 'Jantar' },
  snack: { en: 'Snack', pt: 'Lanche' },
};

/** The food rules, as badges. */
export const RULES: Record<Rule, Tx> = {
  dairy: { en: 'No dairy (light cheese only)', pt: 'Sem lacticínios (só queijo light)' },
  'white-carbs': { en: 'No white rice or pasta', pt: 'Sem arroz branco nem massa' },
  potato: { en: 'Potatoes boiled or baked', pt: 'Batata cozida ou no forno' },
  protein: { en: 'Fish, poultry, eggs, pulses', pt: 'Peixe, aves, ovos, leguminosas' },
  time: { en: '45 min or less', pt: '45 min ou menos' },
  meal: { en: 'A meal', pt: 'Uma refeição' },
};

/** Unit words: [singular, plural]. */
export const UNIT: Record<string, { en: [string, string]; pt: [string, string] }> = {
  tsp: { en: ['tsp', 'tsp'], pt: ['c. chá', 'c. chá'] },
  tbsp: { en: ['tbsp', 'tbsp'], pt: ['c. sopa', 'c. sopa'] },
  pinch: { en: ['pinch', 'pinches'], pt: ['pitada', 'pitadas'] },
  bunch: { en: ['bunch', 'bunches'], pt: ['molho', 'molhos'] },
  handful: { en: ['handful', 'handfuls'], pt: ['punhado', 'punhados'] },
  sprig: { en: ['sprig', 'sprigs'], pt: ['raminho', 'raminhos'] },
  leaf: { en: ['leaf', 'leaves'], pt: ['folha', 'folhas'] },
  slice: { en: ['slice', 'slices'], pt: ['fatia', 'fatias'] },
};
