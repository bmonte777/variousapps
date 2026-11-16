// Bruno's food rules (plan doc, section 3.2), applied to every TheMealDB recipe at build time
// and, since Phase 6, to Discover (Spoonacular) and your own recipes on the device:
//   - no dairy except very light cheeses          → milk → soy drink, cream → light soy cream,
//                                                    sour cream → light fresh cheese, butter → olive
//                                                    oil, yoghurt → soy yoghurt, feta → queijo fresco
//                                                    magro, hard cheeses → grated light cheese …
//   - no white rice or pasta (brown rice is fine)  → white rice → brown rice, rice noodles → brown
//                                                    rice noodles, long pasta/noodles → courgette
//                                                    "spaghetti", short pasta/couscous → brown rice
//   - potatoes baked or boiled only                → fried potatoes → boiled or oven-baked
//   - fish, chicken/turkey, eggs and pulses        → minced red meat → turkey mince, chorizo →
//                                                    chicken chorizo, sausages → turkey sausages,
//                                                    bacon/ham → turkey ham, beef/lamb stock →
//                                                    chicken stock; other red meat can't be swapped
//   - 30–45 min cooking                            → checked on the finished recipe (its time)
// What can't be swapped is left out, with the reason. Pure code: the tests run it.

export type Rule = 'dairy' | 'white-carbs' | 'potato' | 'protein' | 'time' | 'meal';

export interface Swap {
  /** TheMealDB's ingredient name */
  from: string;
  /** food key in foods.ts */
  to: string;
  /** new amount = old amount × ratio (by weight) */
  ratio: number;
  rule: Rule;
  prep?: string;
}
export interface Verdict {
  ok: boolean;
  /** why it was left out (one line each) */
  drop: { rule: Rule; why: string }[];
  swaps: Swap[];
  /** the recipe fries potatoes: the curated method must boil or bake them */
  potatoMethod: boolean;
  warnings: string[];
}

const W = (s: string) => new RegExp(`\\b(?:${s})\\b`, 'i');

// ---------------------------------------------------------------- what an ingredient name is
const NOT_DAIRY = W('coconut milk|coconut cream|almond milk|soy milk|soya milk|oat milk|rice milk|peanut butter|almond butter|cashew butter|nut butter|butter beans?|butternut|butterhead|cocoa butter|cream of tartar|creamed coconut|vegan|dairy[- ]free|cream crackers');
const LIGHT_CHEESE = W('fromage frais|quark|cottage cheese|queijo fresco|light cream cheese|low[- ]fat cream cheese|light mozzarella|reduced[- ]fat');
export type DairyKind = 'milk' | 'cream' | 'sour-cream' | 'butter' | 'ghee' | 'yoghurt' | 'feta' | 'mozzarella' | 'cream-cheese' | 'ricotta' | 'hard-cheese' | 'grill-cheese' | 'pastry' | 'sweet-dairy' | 'other';
export function dairyKind(name: string): DairyKind | null {
  const n = name.toLowerCase();
  if (NOT_DAIRY.test(n) || LIGHT_CHEESE.test(n)) return null;
  if (W('condensed milk|evaporated milk|ice cream|custard|dulce de leche|whipped cream|chocolate|milk chocolate|white chocolate|caramel').test(n)) return W('dark chocolate|cocoa').test(n) ? null : 'sweet-dairy';
  if (W('puff pastry|shortcrust pastry|pastry|brioche|croissants?|naan|pie crust|butter puff').test(n) && !W('filo|phyllo').test(n)) return 'pastry';
  if (W('ghee').test(n)) return 'ghee';
  if (W('butter|margarine').test(n)) return 'butter';
  if (W('sour cream|creme fraiche|crème fraîche|creme fraîche|crème fraiche|smetana').test(n)) return 'sour-cream';
  if (W('cream cheese|philadelphia|soft cheese|mascarpone').test(n)) return 'cream-cheese';
  if (W('cream').test(n)) return 'cream';
  if (W('buttermilk|milk|kefir').test(n)) return 'milk';
  if (W('yogh?urt|labneh|skyr').test(n)) return 'yoghurt';
  if (W('feta').test(n)) return 'feta';
  if (W('mozzarella|burrata|bocconcini').test(n)) return 'mozzarella';
  if (W('ricotta').test(n)) return 'ricotta';
  if (W('halloumi|paneer').test(n)) return 'grill-cheese';
  if (W('parmesan|parmigiano|pecorino|cheddar|gruy[eè]re|emmental|comt[eé]|gouda|edam|manchego|monterey jack|jack cheese|stilton|brie|camembert|goats? cheese|goat\'s cheese|blue cheese|gorgonzola|roquefort|raclette|fontina|provolone|grana padano|red leicester|double gloucester|wensleydale|cheese').test(n)) return 'hard-cheese';
  return null;
}
export function whiteCarb(name: string): 'rice' | 'rice-noodles' | 'long-pasta' | 'short-pasta' | 'filled-pasta' | null {
  const n = name.toLowerCase();
  if (W('brown rice|wild rice|wholegrain rice|whole grain rice|red rice|black rice|cauliflower rice|rice vinegar|rice wine|rice flour|rice paper|ground rice|rice bran|rice cakes?|puffed rice').test(n)) return null;
  if (W('brown rice noodles?').test(n)) return null;
  if (W('rice noodles?|rice vermicelli|vermicelli rice noodles|rice sticks|flat rice noodles|ho fun|chow fun').test(n)) return 'rice-noodles';
  if (W('rice|basmati|jasmine rice|arborio|carnaroli|paella rice|sushi rice|risotto rice|sticky rice|glutinous rice|long grain|short grain|bomba rice|calasparra').test(n)) return 'rice';
  if (W('ravioli|tortellini|tortelloni|cannelloni|gnocchi|dumpling wrappers?|wonton wrappers?|pierogi').test(n)) return 'filled-pasta';
  if (W('spaghetti|spaghettini|linguine|fettuccine|fettucine|tagliatelle|pappardelle|bucatini|capellini|angel hair|lasagne|lasagna|noodles?|udon|ramen|soba|vermicelli|fideos?|fideu[aà]').test(n)) return 'long-pasta';
  if (W('penne|fusilli|farfalle|macaroni|rigatoni|orzo|conchiglie|shells pasta|ditalini|orecchiette|pasta|couscous|giant couscous|risoni|elbow').test(n)) return 'short-pasta';
  return null;
}
export type MeatKind = 'mince' | 'chorizo' | 'sausage' | 'bacon-ham' | 'stock' | 'red-meat' | 'other-meat';
export function meatKind(name: string): MeatKind | null {
  const n = name.toLowerCase();
  if (W('chicken|turkey|kidney beans?|beef tomato(?:es)?|beefsteak tomato(?:es)?|vegetarian|vegan|plant[- ]based|quorn|fish|tuna|salmon|cod|prawns?|shrimp').test(n) && !W('beef stock|lamb stock|pork stock|beef broth|beef gravy').test(n)) return null;
  if (W('beef stock|lamb stock|pork stock|beef broth|veal stock|beef gravy|beef bouillon|oxo').test(n)) return 'stock';
  if (W('minced beef|beef mince|ground beef|minced lamb|lamb mince|ground lamb|minced pork|pork mince|ground pork|mince|minced meat|ground meat|minced veal').test(n)) return 'mince';
  if (W('chorizo|sobrassada|chouri[cç]o').test(n)) return 'chorizo';
  if (W('sausages?|frankfurters?|hot dogs?|bratwurst|kielbasa|salami|pepperoni|merguez|black pudding|morcilla|boudin').test(n)) return 'sausage';
  if (W('bacon|pancetta|lardons|prosciutto|parma ham|serrano ham|jam[oó]n|ham|gammon|guanciale|speck').test(n)) return 'bacon-ham';
  if (W('beef|steak|sirloin|brisket|oxtail|veal|lamb|mutton|pork|goat|venison|chuck|rump|short ribs?|spare ribs?|ribs|lard|suet|tripe|kidneys?|liver|bone marrow|ox|beef shin|skirt').test(n) && !W('chicken liver').test(n)) return 'red-meat';
  if (W('duck|goose|rabbit|frogs? legs|pigeon|quail|pheasant|snails?|escargots?').test(n)) return 'other-meat';
  return null;
}
/** The main proteins of the plan, found in an ingredient name. */
export function proteinOf(name: string): 'fish' | 'seafood' | 'poultry' | 'eggs' | 'pulses' | 'tofu' | null {
  const n = name.toLowerCase();
  if (W('stock|broth|bouillon|sauce|paste|cube|powder|gravy').test(n) && !W('fish fillets?').test(n)) return null;
  if (W('eggs?|egg yolks?|egg whites?').test(n)) return 'eggs';
  if (W('chicken|turkey|poussin|chicken thighs?|chicken breasts?').test(n)) return 'poultry';
  if (W('prawns?|shrimps?|squid|calamari|octopus|mussels?|clams?|scallops?|crab|lobster|cockles|langoustines?|crayfish|seafood|conch').test(n)) return 'seafood';
  if (W('fish|cod|salmon|tuna|sardines?|mackerel|haddock|hake|trout|sea bass|seabass|bream|monkfish|pollock|tilapia|halibut|plaice|sole|herrings?|anchov(?:y|ies)|pilchards?|barramundi|snapper|swordfish|kippers?|saltfish|salt cod|bacalhau|catfish|carp|perch|whiting|coley').test(n)) return 'fish';
  if (W('beans?|chickpeas?|chick peas|lentils?|dal|dhal|toor|split peas|black[- ]eyed peas|fava|edamame|garbanzo|cannellini|borlotti|haricot|pinto|butter beans|gigantes|ful').test(n) && !W('green beans?|french beans?|runner beans?|string beans?|vanilla beans?|coffee beans?|bean sprouts?|jelly beans?|beansprouts|cocoa beans?').test(n)) return 'pulses';
  if (W('tofu|tempeh').test(n)) return 'tofu';
  return null;
}

// ---------------------------------------------------------------- the swaps
const DAIRY_SWAP: Partial<Record<DairyKind, { to: string; ratio: number }>> = {
  milk: { to: 'soy-drink', ratio: 1 },
  cream: { to: 'soy-cream', ratio: 1 },
  'sour-cream': { to: 'fromage-frais', ratio: 1 },
  butter: { to: 'olive-oil', ratio: 0.8 }, // butter is about 80 % fat
  ghee: { to: 'sunflower-oil', ratio: 1 },
  yoghurt: { to: 'soy-yoghurt', ratio: 1 },
  feta: { to: 'queijo-fresco-light', ratio: 1 },
  mozzarella: { to: 'mozzarella-light', ratio: 1 },
  'cream-cheese': { to: 'cream-cheese-light', ratio: 1 },
  ricotta: { to: 'queijo-fresco-light', ratio: 1 },
  'grill-cheese': { to: 'tofu', ratio: 1 },
  'hard-cheese': { to: 'grated-light-cheese', ratio: 1 },
};
const CARB_SWAP: Record<string, { to: string; ratio: number; prep?: string } | null> = {
  rice: { to: 'brown-rice', ratio: 1 },
  'rice-noodles': { to: 'brown-rice-noodles', ratio: 1 },
  // about 80–100 g of dry pasta per person ≈ one medium courgette (200–250 g)
  'long-pasta': { to: 'courgette-noodles', ratio: 2.5, prep: 'spiralised' },
  'short-pasta': { to: 'brown-rice', ratio: 1 },
  'filled-pasta': null,
};
const MEAT_SWAP: Record<MeatKind, { to: string; ratio: number } | null> = {
  mince: { to: 'turkey-mince', ratio: 1 },
  chorizo: { to: 'chicken-chorizo', ratio: 1 },
  sausage: { to: 'turkey-sausage', ratio: 1 },
  'bacon-ham': { to: 'turkey-ham', ratio: 1 },
  stock: { to: 'chicken-stock', ratio: 1 },
  'red-meat': null,
  'other-meat': null,
};

/** Instructions that fry potatoes (chips, sautéed, hash browns…). */
export function friesPotatoes(ingredients: string[], instructions: string): boolean {
  const names = ingredients.join(' | ').toLowerCase();
  if (W('chips|fries|french fries|hash browns?|potato chips|crisps|tater tots').test(names)) return true;
  if (!W('potato(?:es)?|new potatoes|baby potatoes').test(names)) return false;
  const t = instructions.toLowerCase().replace(/\s+/g, ' ');
  return /(deep[- ]?fr|(?:shallow )?fr(?:y|ied|ying)|saut[eé]|pan[- ]?fr)[^.]{0,80}potato|potato[^.]{0,80}(deep[- ]?fr|\bfr(?:y|ied|ying)\b|saut[eé]|crisp(?:y|ed)? in (?:the )?(?:pan|oil))/.test(t);
}

export interface RuleInput {
  category: string;
  ingredients: { name: string; measure: string }[];
  instructions: string;
}
export function judge(m: RuleInput): Verdict {
  const v: Verdict = { ok: true, drop: [], swaps: [], potatoMethod: false, warnings: [] };
  if (m.category === 'Dessert') v.drop.push({ rule: 'meal', why: 'dessert (the library holds meals)' });
  const proteins = new Set<string>();
  for (const { name } of m.ingredients) {
    const p = proteinOf(name);
    if (p) proteins.add(p);
    const d = dairyKind(name);
    if (d) {
      const s = DAIRY_SWAP[d];
      if (s) v.swaps.push({ from: name, to: s.to, ratio: s.ratio, rule: 'dairy' });
      else v.drop.push({ rule: 'dairy', why: `${name}: ${d === 'pastry' ? 'pastry made with butter' : d === 'sweet-dairy' ? 'sweet dairy' : 'dairy'} — no light swap` });
    }
    const c = whiteCarb(name);
    if (c) {
      const s = CARB_SWAP[c];
      if (s) v.swaps.push({ from: name, to: s.to, ratio: s.ratio, rule: 'white-carbs', prep: s.prep });
      else v.drop.push({ rule: 'white-carbs', why: `${name}: filled pasta — can't be swapped` });
    }
    const mk = meatKind(name);
    if (mk) {
      const s = MEAT_SWAP[mk];
      if (s) v.swaps.push({ from: name, to: s.to, ratio: s.ratio, rule: 'protein' });
      else v.drop.push({ rule: 'protein', why: `${name}: ${mk === 'red-meat' ? 'red meat' : 'meat'} outside the plan's fish, poultry, eggs and pulses` });
    }
  }
  // turkey from a swap counts as poultry
  if (v.swaps.some((s) => s.rule === 'protein' && s.to !== 'chicken-stock')) proteins.add('poultry');
  if (!proteins.size) v.drop.push({ rule: 'protein', why: 'no protein from the plan (fish, seafood, chicken/turkey, eggs, pulses)' });
  if (friesPotatoes(m.ingredients.map((i) => i.name), m.instructions)) {
    v.potatoMethod = true;
    v.swaps.push({ from: 'fried potatoes', to: 'potato', ratio: 1, rule: 'potato', prep: 'boiled or oven-baked' });
  }
  const oil = m.ingredients.find((i) => /oil/i.test(i.name) && /(\d+)\s*(?:ml|l\b|litres?|cups?)/i.test(i.measure) && /deep|for frying|frying/i.test(m.instructions + ' ' + i.measure));
  if (oil || /deep[- ]?fr(?:y|ied|ying)|deep fat/i.test(m.instructions)) v.warnings.push('deep-fried: the curated method bakes or pan-fries with little oil');
  v.ok = v.drop.length === 0;
  return v;
}

/** A rough cooking time from the instructions (minutes), for the report only. */
export function guessMinutes(instructions: string): number | null {
  let total = 0;
  let any = false;
  const t = instructions.toLowerCase();
  for (const m of t.matchAll(/(\d+(?:\.\d+)?)\s*(?:-|–|to)?\s*(\d+(?:\.\d+)?)?\s*(hours?|hrs?|h\b|minutes?|mins?)/g)) {
    const v = Number(m[2] ?? m[1]);
    total += /^h/.test(m[3]) ? v * 60 : v;
    any = true;
  }
  if (/overnight/.test(t)) total += 480;
  return any ? Math.round(total) : null;
}
