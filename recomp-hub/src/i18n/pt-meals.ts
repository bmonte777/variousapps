// Portuguese (Portugal) for the Meals module's screens (looked up by L() after PT_PHRASES,
// PT_RECOMP and PT_TEA, so phrases those already have are not repeated here). The recipes
// themselves carry their own English and Portuguese (src/modules/meals/data/recipes.json, written
// by scripts/recipes/build.ts from scripts/recipes/curation and foods.ts); the small vocabularies
// (prep words, cuisines, tags, proteins, meals, food rules, units) are in
// src/modules/meals/lib/words.ts. The tests (scripts/meals.test.ts) check every phrase has its
// Portuguese and that nothing here is left over or shadowed.

export const PT_MEALS: Record<string, string> = {
  // ---------------------------------------------------------------- module and chips
  'Meals screens': 'Ecrãs das Refeições',
  Favourites: 'Favoritos',
  'Recipe library': 'Biblioteca de receitas',
  'Plan v7 recipes': 'Receitas do Plano v7',

  // ---------------------------------------------------------------- list
  '1 recipe': '1 receita',
  '{0} recipes': '{0} receitas',
  '{0} of {1} recipes': '{0} de {1} receitas',
  'Search recipes, ingredients, cuisines…': 'Procurar receitas, ingredientes, cozinhas…',
  Filters: 'Filtros',
  'Filters ({0})': 'Filtros ({0})',
  'Clear filters': 'Limpar filtros',
  Any: 'Qualquer',
  'Cooking time': 'Tempo de preparação',
  '{0} min or less': '{0} min ou menos',
  'kcal per serving': 'kcal por dose',
  '{0} kcal or less': '{0} kcal ou menos',
  'Protein per serving': 'Proteína por dose',
  '{0} g or more': '{0} g ou mais',
  Cuisine: 'Cozinha',
  Meal: 'Refeição',
  'Food rules': 'Regras alimentares',
  'Changed by the rules': 'Alteradas pelas regras',
  'Fits as written': 'Cumprem tal como estão',
  'Dairy swapped': 'Lacticínios trocados',
  'White rice or pasta swapped': 'Arroz branco ou massa trocados',
  'Fried potatoes swapped': 'Batata frita trocada',
  'Meat swapped': 'Carne trocada',
  'Quickest first': 'Mais rápidas primeiro',
  'Fewest kcal first': 'Menos kcal primeiro',
  'Most protein first': 'Mais proteína primeiro',
  'Most protein per kcal': 'Mais proteína por kcal',
  'Your rating': 'A sua classificação',
  '{0} kcal': '{0} kcal',
  '{0} g protein': '{0} g de proteína',
  '1 swap': '1 troca',
  '{0} swaps': '{0} trocas',
  '1 star': '1 estrela',
  '{0} stars': '{0} estrelas',
  'No favourites yet. Tap ★ on a recipe to keep it here.': 'Ainda não há favoritos. Toque em ★ numa receita para a guardar aqui.',
  'No recipes match. Try another word or clear the filters.': 'Nenhuma receita corresponde. Experimente outra palavra ou limpe os filtros.',
  'Every recipe fits your food rules: {0}.': 'Todas as receitas cumprem as suas regras alimentares: {0}.',
  'Photo and nutrition credits': 'Créditos das fotografias e da nutrição',

  // ---------------------------------------------------------------- one recipe
  'Photo and recipe: {0}': 'Fotografia e receita: {0}',
  'Shift Recomp Plan v7 · {0}': 'Shift Recomp Plan v7 · {0}',
  'Serves 1': 'Dá para 1',
  'Fits your food rules': 'Cumpre as suas regras alimentares',
  'Written for the plan: nothing to swap.': 'Escrita para o plano: nada a trocar.',
  'Fits as written: nothing to swap.': 'Cumpre tal como está: nada a trocar.',
  'fried potatoes': 'batata frita',
  'boiled or oven-baked potatoes': 'batata cozida ou no forno',
  'Per serving': 'Por dose',
  'Today’s target: {0} kcal · {1} g protein a meal': 'Objetivo de hoje: {0} kcal · {1} g de proteína por refeição',
  '{0} % of today’s kcal': '{0} % das kcal de hoje',
  '{0} % of the protein for a meal': '{0} % da proteína de uma refeição',
  'Worked out from USDA FoodData Central and Open Food Facts; carbs without fibre, as on Portuguese labels.': 'Calculado a partir do USDA FoodData Central e do Open Food Facts; hidratos sem a fibra, como nos rótulos portugueses.',
  Servings: 'Doses',
  'Fewer servings': 'Menos doses',
  'More servings': 'Mais doses',
  '1 serving': '1 dose',
  '{0} servings': '{0} doses',
  'Scaled from {0}; the macros stay per serving.': 'Ajustado a partir de {0}; os macros continuam a ser por dose.',
  'Open in Plan v7': 'Abrir no Plano v7',

  // ---------------------------------------------------------------- credits
  'Recipes and photos: TheMealDB (themealdb.com), adapted to your food rules and written in English and Portuguese for Recomp Hub.': 'Receitas e fotografias: TheMealDB (themealdb.com), adaptadas às suas regras alimentares e escritas em inglês e português para o Recomp Hub.',
  'Nutrition: USDA FoodData Central, SR Legacy (public domain), and Open Food Facts (Open Database Licence) for Portuguese products.': 'Nutrição: USDA FoodData Central, SR Legacy (domínio público), e Open Food Facts (Open Database Licence) para os produtos portugueses.',
  'Library refreshed on {0}.': 'Biblioteca atualizada a {0}.',
};
