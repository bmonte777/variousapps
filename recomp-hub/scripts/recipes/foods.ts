// The built-in ingredient table: every food the library's recipes use, with
//  - its English and Portuguese (Portugal) names (singular|plural; how it reads by weight),
//  - where its nutrition comes from: a USDA FoodData Central SR Legacy food (fdc id, per 100 g,
//    from cache/usda-sr.json), an Open Food Facts search for Portuguese products (cache/off.json,
//    with label-style fallback values if the search found nothing), or fixed values (salt, water),
//  - household weights the measure parser needs when USDA has none (one piece, a clove, a bunch…),
//  - what the food rules need to know (dairy, white rice, pasta, potato, red meat…) and the main
//    protein it brings (fish, seafood, poultry, eggs, pulses),
//  - the TheMealDB ingredient names that mean it.

import type { FoodWeights } from './measure.ts';
import { foodForIn } from '../../src/modules/meals/lib/foodtable.ts';

export type Kind =
  | 'milk' | 'cream' | 'sour-cream' | 'butter' | 'ghee' | 'yoghurt' | 'hard-cheese' | 'soft-cheese' | 'feta' | 'mozzarella' | 'cream-cheese' | 'light-cheese'
  | 'white-rice' | 'pasta' | 'noodles' | 'potato' | 'red-meat' | 'mince' | 'processed-meat' | 'red-stock' | 'sugar' | 'deep-fry-oil' | 'dried-pulse';
export type Protein = 'fish' | 'seafood' | 'poultry' | 'eggs' | 'pulses' | 'tofu';
export interface Nutr {
  kcal: number;
  p: number;
  f: number;
  c: number; // carbohydrate by difference (USDA) — fibre included
  fib: number;
  sat?: number;
}
export type Src = { usda: number } | { off: string; fallback: Nutr } | { fixed: Nutr; note: string };

export interface Food {
  key: string;
  en: [string, string]; // singular, plural
  pt: [string, string];
  /** Portuguese gender (prep words agree with it) */
  g: 'm' | 'f';
  /** reads in the plural by weight ("400 g cherry tomatoes", "200 g de espinafres") */
  mass?: 'pl';
  ptMass?: 'pl';
  /** counted in another noun: "3 garlic cloves" / "3 dentes de alho" */
  piece?: { en: [string, string]; pt: [string, string]; g: 'm' | 'f' };
  src: Src;
  /** a stand-in nutrition source (noted in the report) */
  proxy?: string;
  w?: FoodWeights;
  /** edible part of what is weighed (bones, shells) */
  yield?: number;
  /** canned pulses: one can drained, in grams */
  drainedCan?: number;
  liquid?: boolean;
  /** grams of alcohol per 100 g (wine, sake): 7 kcal a gram, outside the 4/4/9 */
  alc?: number;
  kind?: Kind[];
  protein?: Protein;
  aliases: string[];
}

type Opt = Partial<Omit<Food, 'key' | 'en' | 'pt' | 'src' | 'aliases'>> & { a?: string[] };
const two = (s: string): [string, string] => {
  const [a, b] = s.split('|');
  return [a, b ?? a];
};
function f(key: string, en: string, pt: string, src: Src | number, o: Opt = {}): Food {
  const { a, ...rest } = o;
  return { key, en: two(en), pt: two(pt), g: 'm', src: typeof src === 'number' ? { usda: src } : src, aliases: a ?? [], ...rest };
}
const off = (key: string, fallback: Nutr): Src => ({ off: key, fallback });
const fixed = (n: Nutr, note: string): Src => ({ fixed: n, note });
const Z: Nutr = { kcal: 0, p: 0, f: 0, c: 0, fib: 0, sat: 0 };

export const FOODS: Food[] = [
  // ---------------------------------------------------------------- fish and seafood
  f('salmon', 'salmon fillet|salmon fillets', 'filete de salmão|filetes de salmão', 175167, { mass: 'pl', ptMass: 'pl', protein: 'fish', w: { pieceG: 130 }, a: ['salmon', 'salmon fillet', 'salmon fillets'] }),
  f('sardines', 'sardine|sardines', 'sardinha|sardinhas', 175116, { g: 'f', mass: 'pl', ptMass: 'pl', proxy: 'Atlantic herring, raw (USDA has no raw sardine; same family, close values)', protein: 'fish', w: { pieceG: 60 }, yield: 0.65, a: ['sardines', 'fresh sardines'] }),
  f('pilchards', 'canned sardine in tomato sauce|canned sardines in tomato sauce', 'sardinha em molho de tomate|sardinhas em molho de tomate', 175140, { g: 'f', mass: 'pl', ptMass: 'pl', protein: 'fish', a: ['pilchards'] }),
  f('cod', 'cod fillet|cod fillets', 'filete de bacalhau fresco|filetes de bacalhau fresco', 171955, { mass: 'pl', ptMass: 'pl', protein: 'fish', w: { pieceG: 150 }, a: ['cod', 'cod fillet', 'cod fillets'] }),
  f('white-fish', 'white fish fillet (cod, hake)|white fish fillets (cod, hake)', 'filete de peixe branco (pescada, bacalhau fresco)|filetes de peixe branco (pescada, bacalhau fresco)', 171955, { mass: 'pl', ptMass: 'pl', proxy: 'Atlantic cod, raw', protein: 'fish', w: { pieceG: 140 }, a: ['white fish', 'white fish fillets', 'fish fillet'] }),
  f('hake', 'hake fillet|hake fillets', 'filete de pescada|filetes de pescada', 173713, { mass: 'pl', ptMass: 'pl', proxy: 'whiting, raw (USDA has no hake; same family)', protein: 'fish', w: { pieceG: 140 }, a: ['hake', 'hake fillets'] }),
  f('sea-bass', 'sea bass fillet|sea bass fillets', 'filete de robalo|filetes de robalo', 175142, { mass: 'pl', ptMass: 'pl', protein: 'fish', w: { pieceG: 100 }, a: ['sea bass fillets', 'sea bass', 'barramundi'] }),
  f('sea-bass-whole', 'whole sea bass, cleaned|whole sea bass, cleaned', 'robalo inteiro, amanhado|robalos inteiros, amanhados', 175142, { protein: 'fish', w: { pieceG: 400 }, yield: 0.5, a: [] }),
  f('trout', 'whole trout, cleaned|whole trout, cleaned', 'truta inteira, amanhada|trutas inteiras, amanhadas', 173717, { g: 'f', protein: 'fish', w: { pieceG: 300 }, yield: 0.55, a: ['trout'] }),
  f('smoked-haddock', 'smoked haddock fillet|smoked haddock fillets', 'filete de arinca fumada|filetes de arinca fumada', 174199, { mass: 'pl', ptMass: 'pl', protein: 'fish', w: { pieceG: 150 }, a: ['smoked haddock'] }),
  f('tuna-steak', 'tuna steak|tuna steaks', 'posta de atum|postas de atum', 175159, { g: 'f', protein: 'fish', w: { pieceG: 150 }, a: ['tuna steak', 'tuna steaks'] }),
  f('tuna-canned', 'canned tuna in water, drained|canned tuna in water, drained', 'atum ao natural, escorrido|atum ao natural, escorrido', 173709, { protein: 'fish', w: { canG: 112 }, a: ['tuna', 'canned tuna', 'tinned tuna'] }),
  f('mackerel-canned', 'canned mackerel in olive oil, drained|canned mackerel in olive oil, drained', 'cavala em azeite, escorrida|cavala em azeite, escorrida', off('cavala-azeite', { kcal: 202, p: 24.7, f: 11, c: 0, fib: 0, sat: 2 }), { g: 'f', protein: 'fish', w: { canG: 90 }, a: ['canned mackerel', 'mackerel in olive oil'] }),
  f('prawns', 'raw peeled prawn|raw peeled prawns', 'camarão cru descascado|camarões crus descascados', 175179, { mass: 'pl', protein: 'seafood', w: { pieceG: 18 }, a: ['raw king prawns', 'king prawns', 'raw tiger prawns', 'tiger prawns', 'raw frozen prawns', 'prawns', 'shrimp', 'raw prawns'] }),
  f('squid', 'squid, cleaned|squid, cleaned', 'lulas, limpas|lulas, limpas', 174223, { g: 'f', ptMass: 'pl', protein: 'seafood', a: ['squid'] }),
  f('clams', 'clam in the shell|clams in the shell', 'amêijoa com casca|amêijoas com casca', 174214, { g: 'f', mass: 'pl', ptMass: 'pl', protein: 'seafood', yield: 0.3, a: ['clams'] }),
  f('mussels', 'mussel in the shell|mussels in the shell', 'mexilhão com casca|mexilhões com casca', 174216, { mass: 'pl', ptMass: 'pl', protein: 'seafood', yield: 0.3, a: ['mussels'] }),
  f('haddock', 'haddock fillet|haddock fillets', 'filete de arinca|filetes de arinca', 171964, { mass: 'pl', ptMass: 'pl', protein: 'fish', w: { pieceG: 150 }, a: ['haddock'] }),
  f('salt-cod', 'soaked salt cod|soaked salt cod', 'bacalhau demolhado|bacalhau demolhado', 171955, { proxy: 'Atlantic cod, raw (salt cod soaked and desalted is close to fresh cod)', protein: 'fish', w: { pieceG: 150 }, a: ['salt cod', 'saltfish', 'bacalhau'] }),
  f('mackerel-whole', 'whole mackerel, gutted|whole mackerel, gutted', 'cavala inteira, amanhada|cavalas inteiras, amanhadas', 175119, { g: 'f', protein: 'fish', w: { pieceG: 300 }, yield: 0.6, a: [] }),
  f('trout-fillet', 'trout fillet|trout fillets', 'filete de truta|filetes de truta', 173717, { mass: 'pl', ptMass: 'pl', protein: 'fish', w: { pieceG: 120 }, a: ['rainbow trout', 'trout fillets'] }),
  f('smoked-salmon', 'smoked salmon|smoked salmon', 'salmão fumado|salmão fumado', 173687, { protein: 'fish', w: { sliceG: 25 }, a: ['smoked salmon'] }),
  f('seafood-mix', 'frozen seafood mix (prawns, squid, mussels)|frozen seafood mix (prawns, squid, mussels)', 'mistura de marisco congelada (camarão, lulas, mexilhão)|mistura de marisco congelada (camarão, lulas, mexilhão)', 175179, { g: 'f', proxy: 'shrimp, raw (the mix is mostly prawns and squid; close values)', protein: 'seafood', a: ['frozen seafood mix', 'seafood mix'] }),

  // ---------------------------------------------------------------- poultry and eggs
  f('chicken-breast', 'chicken breast|chicken breasts', 'peito de frango|peitos de frango', 171077, { protein: 'poultry', w: { pieceG: 180 }, a: ['chicken breast', 'chicken breasts', 'chicken breast fillets'] }),
  f('chicken-thigh', 'boneless, skinless chicken thigh|boneless, skinless chicken thighs', 'perna de frango desossada, sem pele|pernas de frango desossadas, sem pele', 173627, { g: 'f', mass: 'pl', ptMass: 'pl', protein: 'poultry', w: { pieceG: 110 }, a: ['chicken thighs', 'chicken thigh'] }),
  f('chicken', 'chicken (breast and thigh meat)|chicken (breast and thigh meat)', 'frango (carne de peito e perna)|frango (carne de peito e perna)', 171052, { protein: 'poultry', a: ['chicken'] }),
  f('chicken-whole', 'chicken, jointed into 8 pieces|chickens, jointed into 8 pieces', 'frango, cortado em 8 pedaços|frangos, cortados em 8 pedaços', 171447, { protein: 'poultry', w: { pieceG: 1500 }, yield: 0.68, a: ['whole chicken'] }),
  f('chicken-leg', 'chicken leg|chicken legs', 'perna de frango|pernas de frango', 172378, { g: 'f', protein: 'poultry', w: { pieceG: 300 }, yield: 0.7, a: ['chicken legs', 'chicken leg'] }),
  f('egg', 'egg|eggs', 'ovo|ovos', 171287, { protein: 'eggs', w: { pieceG: 55, smallG: 45, largeG: 60 }, a: ['egg', 'eggs', 'large eggs', 'free-range eggs'] }),
  f('egg-yolk', 'egg yolk|egg yolks', 'gema de ovo|gemas de ovo', 172184, { g: 'f', protein: 'eggs', w: { pieceG: 17 }, a: ['egg yolks', 'egg yolk'] }),
  f('chicken-chorizo', 'chicken chorizo|chicken chorizo', 'chouriço de frango|chouriço de frango', off('chourico-frango', { kcal: 220, p: 18, f: 15, c: 3, fib: 0, sat: 5 }), { protein: 'poultry', kind: ['processed-meat'], a: [] }),
  f('chorizo', 'pork chorizo|pork chorizo', 'chouriço de porco|chouriço de porco', fixed({ kcal: 455, p: 24, f: 38, c: 2, fib: 0, sat: 14 }, 'pork chorizo, label values (the rules swap it)'), { kind: ['processed-meat', 'red-meat'], a: ['chorizo'] }),
  f('turkey-sausage', 'turkey sausage|turkey sausages', 'salsicha de peru|salsichas de peru', 174617, { g: 'f', protein: 'poultry', kind: ['processed-meat'], w: { pieceG: 57 }, a: [] }),
  f('turkey-ham', 'turkey ham|turkey ham', 'fiambre de peru|fiambre de peru', 168092, { protein: 'poultry', kind: ['processed-meat'], w: { sliceG: 20 }, a: [] }),
  f('turkey-mince', 'turkey mince|turkey mince', 'carne picada de peru|carne picada de peru', 171505, { g: 'f', protein: 'poultry', a: ['turkey mince', 'minced turkey', 'ground turkey'] }),

  // ---------------------------------------------------------------- pulses and tofu
  f('chickpeas', 'cooked chickpeas|cooked chickpeas', 'grão-de-bico cozido|grão-de-bico cozido', 173757, { protein: 'pulses', drainedCan: 240, a: ['chickpeas', 'chick peas', 'canned chickpeas', 'can of chickpeas'] }),
  f('kidney-beans', 'cooked red kidney beans|cooked red kidney beans', 'feijão-encarnado cozido|feijão-encarnado cozido', 175194, { protein: 'pulses', drainedCan: 240, a: ['kidney beans', 'red kidney beans'] }),
  f('black-beans', 'cooked black beans|cooked black beans', 'feijão-preto cozido|feijão-preto cozido', 173735, { protein: 'pulses', drainedCan: 240, a: ['black beans'] }),
  f('butter-beans', 'cooked butter beans|cooked butter beans', 'feijão-manteiga cozido|feijão-manteiga cozido', 174253, { protein: 'pulses', drainedCan: 240, a: ['butter beans', 'lima beans', 'gigantes beans'] }),
  f('white-beans', 'cooked white beans|cooked white beans', 'feijão-branco cozido|feijão-branco cozido', 175203, { protein: 'pulses', drainedCan: 240, a: ['cannellini beans', 'white beans', 'haricot beans', 'dried white beans'] }),
  f('pinto-beans', 'cooked pinto beans|cooked pinto beans', 'feijão-catarino cozido|feijão-catarino cozido', 173797, { protein: 'pulses', drainedCan: 240, a: ['pinto beans'] }),
  f('broad-beans', 'cooked dried broad beans (fava beans)|cooked dried broad beans (fava beans)', 'favas secas cozidas|favas secas cozidas', 173798, { g: 'f', ptMass: 'pl', protein: 'pulses', drainedCan: 240, a: ['broad beans', 'fava beans'] }),
  f('lentils-dry', 'dried green or brown lentils|dried green or brown lentils', 'lentilhas secas, verdes ou castanhas|lentilhas secas, verdes ou castanhas', 172420, { g: 'f', mass: 'pl', ptMass: 'pl', protein: 'pulses', a: ['brown lentils', 'green lentils', 'french lentils', 'puy lentils'] }),
  f('lentils-cooked', 'cooked lentils|cooked lentils', 'lentilhas cozidas|lentilhas cozidas', 172421, { g: 'f', mass: 'pl', ptMass: 'pl', protein: 'pulses', a: ['lentils'] }),
  f('red-lentils', 'dried red lentils|dried red lentils', 'lentilhas vermelhas secas|lentilhas vermelhas secas', 174284, { g: 'f', mass: 'pl', ptMass: 'pl', protein: 'pulses', a: ['red lentils'] }),
  f('toor-dal', 'toor dal (split pigeon peas)|toor dal (split pigeon peas)', 'toor dal (ervilha-de-angola partida)|toor dal (ervilha-de-angola partida)', 172436, { protein: 'pulses', a: ['toor dal'] }),
  f('tofu', 'firm tofu|firm tofu', 'tofu firme|tofu firme', 172448, { protein: 'tofu', a: ['tofu', 'firm tofu'] }),

  // ---------------------------------------------------------------- grains, bread, swaps' targets
  f('brown-rice', 'brown rice|brown rice', 'arroz integral|arroz integral', 169703, { a: ['brown rice'] }),
  f('brown-rice-noodles', 'brown rice noodles|brown rice noodles', 'massa de arroz integral|massa de arroz integral', 169742, { g: 'f', proxy: 'rice noodles, dry', a: ['brown rice noodle', 'brown rice noodles'] }),
  f('quinoa', 'quinoa|quinoa', 'quinoa|quinoa', 168874, { g: 'f', a: ['quinoa'] }),
  f('corn-tortilla', 'corn tortilla|corn tortillas', 'tortilha de milho|tortilhas de milho', 175036, { g: 'f', w: { pieceG: 26 }, a: ['corn tortillas', 'corn tortilla'] }),
  f('flour-tortilla', 'flour tortilla wrap|flour tortilla wraps', 'tortilha de trigo|tortilhas de trigo', 175037, { g: 'f', w: { pieceG: 48 }, a: ['flour tortilla', 'flour tortillas', 'tortilla wraps'] }),
  f('wholewheat-tortilla', 'wholemeal tortilla wrap|wholemeal tortilla wraps', 'tortilha integral|tortilhas integrais', 173242, { g: 'f', proxy: 'flour tortilla', w: { pieceG: 40 }, a: [] }),
  f('wholegrain-bread', 'wholegrain bread|wholegrain bread', 'pão integral|pão integral', 172688, { w: { sliceG: 35 }, a: ['wholegrain bread', 'wholemeal bread', 'bread', 'baguette', 'crusty bread', 'stale bread'] }),
  f('cornflour', 'cornflour|cornflour', 'amido de milho|amido de milho', 169698, { a: ['corn flour', 'cornflour', 'cornstarch'] }),
  f('flour', 'plain flour|plain flour', 'farinha de trigo|farinha de trigo', 168894, { g: 'f', w: { tbspG: 8, tspG: 2.6 }, a: ['flour', 'plain flour', 'all purpose flour'] }),
  f('breadcrumbs', 'dried breadcrumbs|dried breadcrumbs', 'pão ralado|pão ralado', 174928, { mass: 'pl', a: ['breadcrumbs'] }),
  f('pitta', 'wholemeal pitta|wholemeal pittas', 'pão pita integral|pães pita integrais', 174916, { w: { pieceG: 64 }, a: ['pita bread', 'pitta bread'] }),
  f('english-muffin', 'wholemeal English muffin|wholemeal English muffins', 'muffin inglês integral|muffins ingleses integrais', 172762, { w: { pieceG: 66 }, a: ['english muffins', 'english muffin'] }),
  f('burger-bun', 'wholemeal burger bun|wholemeal burger buns', 'pão de hambúrguer integral|pães de hambúrguer integrais', 174090, { w: { pieceG: 56 }, a: ['bun', 'buns', 'burger buns'] }),
  f('bulgur', 'bulgur wheat|bulgur wheat', 'trigo bulgur|trigo bulgur', 170688, { a: ['bulgur wheat', 'bulgur'] }),
  // the food rules' targets for white rice and pasta (never in a TheMealDB list as such)
  f('courgette-noodles', 'courgette|courgettes', 'courgette|courgettes', 169291, { g: 'f', w: { pieceG: 200 }, a: [] }),

  // ---------------------------------------------------------------- vegetables
  f('onion', 'onion|onions', 'cebola|cebolas', 170000, { g: 'f', w: { pieceG: 150, smallG: 100, largeG: 200 }, a: ['onion', 'onions', 'chopped onion', 'brown onion', 'white onion'] }),
  f('red-onion', 'red onion|red onions', 'cebola roxa|cebolas roxas', 170000, { g: 'f', w: { pieceG: 150, smallG: 100, largeG: 200 }, a: ['red onions', 'red onion'] }),
  f('shallot', 'shallot|shallots', 'chalota|chalotas', 170499, { g: 'f', w: { pieceG: 30, tbspG: 10 }, a: ['shallots', 'shallot'] }),
  f('spring-onion', 'spring onion|spring onions', 'cebola nova|cebolas novas', 170005, { g: 'f', w: { pieceG: 15, bunchG: 100 }, a: ['spring onions', 'spring onion', 'scallions'] }),
  f('leek', 'leek|leeks', 'alho-francês|alhos-franceses', 169246, { w: { pieceG: 150 }, a: ['leek', 'leeks'] }),
  f('garlic', 'garlic|garlic', 'alho|alho', 169230, { piece: { en: ['garlic clove', 'garlic cloves'], pt: ['dente de alho', 'dentes de alho'], g: 'm' }, w: { pieceG: 3, cloveG: 3, tbspG: 9, tspG: 3 }, a: ['garlic', 'garlic clove', 'garlic cloves', 'minced garlic'] }),
  f('ginger', 'fresh ginger|fresh ginger', 'gengibre fresco|gengibre fresco', 169231, { w: { pieceG: 15, tspG: 2, tbspG: 6 }, a: ['ginger', 'fresh ginger', 'root ginger'] }),
  f('galangal', 'galangal paste|galangal paste', 'pasta de galanga|pasta de galanga', 169231, { g: 'f', proxy: 'fresh ginger (same family; USDA has no galangal)', w: { tbspG: 15 }, a: ['galangal paste', 'galangal'] }),
  f('lemongrass', 'lemongrass stalk|lemongrass stalks', 'pé de erva-príncipe|pés de erva-príncipe', 168573, { w: { pieceG: 20, stalkG: 20 }, a: ['lemongrass stalks', 'lemongrass', 'lemon grass'] }),
  f('red-chilli', 'red chilli|red chillies', 'malagueta vermelha|malaguetas vermelhas', 170106, { g: 'f', w: { pieceG: 15, smallG: 8, largeG: 25 }, a: ['red chilli', 'red chillies', 'red chili', 'chilli'] }),
  f('green-chilli', 'green chilli|green chillies', 'malagueta verde|malaguetas verdes', 170497, { g: 'f', w: { pieceG: 15, tbspG: 9 }, a: ['green chilli', 'green chillies'] }),
  f('birds-eye-chilli', 'bird’s-eye chilli|bird’s-eye chillies', 'piripíri fresco|piripíris frescos', 170106, { w: { pieceG: 2 }, a: ['birds-eye chillies', 'bird eye chilli'] }),
  f('jalapeno', 'jalapeño|jalapeños', 'jalapeño|jalapeños', 168576, { w: { pieceG: 14 }, a: ['jalapeno', 'jalapeño'] }),
  f('red-pepper', 'red pepper|red peppers', 'pimento vermelho|pimentos vermelhos', 170108, { w: { pieceG: 160, largeG: 200 }, a: ['red pepper', 'red peppers', 'red bell pepper'] }),
  f('yellow-pepper', 'yellow pepper|yellow peppers', 'pimento amarelo|pimentos amarelos', 169383, { w: { pieceG: 160, largeG: 186 }, a: ['yellow pepper', 'yellow peppers'] }),
  f('green-pepper', 'green pepper|green peppers', 'pimento verde|pimentos verdes', 170427, { w: { pieceG: 160 }, a: ['green pepper', 'green peppers'] }),
  f('mixed-peppers', 'pepper (mixed colours)|peppers (mixed colours)', 'pimento (cores variadas)|pimentos (cores variadas)', 170108, { proxy: 'red pepper', w: { pieceG: 160 }, a: ['mixed peppers'] }),
  f('tomato', 'tomato|tomatoes', 'tomate|tomates', 170457, { w: { pieceG: 120, largeG: 180, smallG: 90 }, a: ['tomato', 'tomatoes', 'vine tomatoes', 'plum tomatoes', 'large tomatoes'] }),
  f('cherry-tomato', 'cherry tomato|cherry tomatoes', 'tomate-cereja|tomates-cereja', 170457, { mass: 'pl', w: { pieceG: 15 }, a: ['cherry tomatoes', 'cherry tomato'] }),
  f('tomato-canned', 'canned chopped tomatoes|canned chopped tomatoes', 'tomate pelado picado em lata|tomate pelado picado em lata', 170051, { w: { canG: 400, cupG: 240 }, a: ['chopped tomatoes', 'canned tomatoes', 'tinned tomatos', 'tinned tomatoes', 'diced tomatoes', 'canned chopped tomatoes'] }),
  f('passata', 'passata (sieved tomatoes)|passata (sieved tomatoes)', 'polpa de tomate|polpa de tomate', 170460, { g: 'f', liquid: true, a: ['passata', 'tomato sauce'] }),
  f('tomato-paste', 'tomato purée (concentrate)|tomato purée (concentrate)', 'concentrado de tomate|concentrado de tomate', 170459, { w: { tbspG: 16 }, a: ['tomato puree', 'tomato paste'] }),
  f('sun-dried-tomato', 'sun-dried tomato|sun-dried tomatoes', 'tomate seco|tomates secos', 168567, { mass: 'pl', w: { pieceG: 3 }, a: ['sun-dried tomatoes'] }),
  f('courgette', 'courgette|courgettes', 'courgette|courgettes', 169291, { g: 'f', w: { pieceG: 200 }, a: ['courgettes', 'courgette', 'zucchini'] }),
  f('aubergine', 'aubergine|aubergines', 'beringela|beringelas', 169228, { g: 'f', w: { pieceG: 300 }, a: ['aubergine', 'eggplant'] }),
  f('squash', 'butternut squash|butternut squashes', 'abóbora-manteiga|abóboras-manteiga', 169295, { g: 'f', w: { pieceG: 900, smallG: 700 }, yield: 0.85, a: ['squash', 'butternut squash'] }),
  f('sweet-potato', 'sweet potato|sweet potatoes', 'batata-doce|batatas-doces', 168482, { g: 'f', w: { pieceG: 200, largeG: 300 }, a: ['sweet potatoes', 'sweet potato'] }),
  f('potato', 'potato|potatoes', 'batata|batatas', 170028, { g: 'f', mass: 'pl', ptMass: 'pl', w: { pieceG: 170 }, kind: ['potato'], a: ['potatoes', 'potato', 'new potatoes', 'baby potatoes', 'jersey royal potatoes', 'baby new potatoes'] }),
  f('carrot', 'carrot|carrots', 'cenoura|cenouras', 170393, { g: 'f', w: { pieceG: 80 }, a: ['carrots', 'carrot'] }),
  f('celery', 'celery|celery', 'aipo|aipo', 169988, { piece: { en: ['celery stick', 'celery sticks'], pt: ['talo de aipo', 'talos de aipo'], g: 'm' }, w: { pieceG: 40, stalkG: 40, stickG: 40 }, a: ['celery'] }),
  f('fennel', 'fennel bulb|fennel bulbs', 'bolbo de funcho|bolbos de funcho', 169385, { w: { pieceG: 234 }, a: ['fennel'] }),
  f('beetroot', 'raw beetroot|raw beetroots', 'beterraba crua|beterrabas cruas', 169145, { g: 'f', w: { pieceG: 100 }, a: ['beetroot', 'beetroots'] }),
  f('cabbage', 'white cabbage|white cabbage', 'couve branca|couve branca', 169975, { g: 'f', w: { leafG: 25, headG: 900, pieceG: 900 }, a: ['cabbage', 'white cabbage'] }),
  f('savoy-cabbage', 'savoy cabbage|savoy cabbages', 'couve-lombarda|couves-lombardas', 170388, { g: 'f', w: { leafG: 25, headG: 700, pieceG: 700 }, a: ['savoy cabbage'] }),
  f('kale', 'kale|kale', 'couve kale|couve kale', 168421, { g: 'f', a: ['kale', 'cavolo nero'] }),
  f('spinach', 'spinach|spinach', 'espinafres|espinafres', 168462, { ptMass: 'pl', w: { handfulG: 30, bunchG: 300 }, a: ['spinach', 'baby spinach'] }),
  f('pak-choi', 'pak choi|pak choi', 'pak choi|pak choi', 170390, { w: { pieceG: 120, headG: 120 }, a: ['pak choi', 'baby pak koi', 'bok choy', 'baby pak choi', 'bok choi'] }),
  f('lettuce', 'little gem lettuce|little gem lettuces', 'alface pequena (little gem)|alfaces pequenas (little gem)', 168429, { g: 'f', w: { pieceG: 120, leafG: 10, headG: 120 }, a: ['little gem lettuce', 'lettuce', 'romaine lettuce'] }),
  f('cucumber', 'cucumber|cucumbers', 'pepino|pepinos', 168409, { w: { pieceG: 300 }, a: ['cucumber'] }),
  f('radish', 'radish|radishes', 'rabanete|rabanetes', 169276, { mass: 'pl', w: { pieceG: 5 }, a: ['radish', 'radishes'] }),
  f('green-beans', 'green beans|green beans', 'feijão-verde|feijão-verde', 169961, { mass: 'pl', a: ['green beans'] }),
  f('sugar-snap', 'sugar snap peas|sugar snap peas', 'ervilhas tortas|ervilhas tortas', 170010, { g: 'f', mass: 'pl', ptMass: 'pl', a: ['sugar snap peas', 'mangetout', 'snow peas'] }),
  f('peas', 'frozen peas|frozen peas', 'ervilhas congeladas|ervilhas congeladas', 170016, { g: 'f', mass: 'pl', ptMass: 'pl', a: ['peas', 'frozen peas', 'petit pois'] }),
  f('bean-sprouts', 'bean sprouts|bean sprouts', 'rebentos de feijão-mungo|rebentos de feijão-mungo', 169957, { mass: 'pl', ptMass: 'pl', a: ['bean sprouts', 'beansprouts'] }),
  f('bamboo-shoots', 'canned bamboo shoots, drained|canned bamboo shoots, drained', 'rebentos de bambu em lata, escorridos|rebentos de bambu em lata, escorridos', 169212, { mass: 'pl', ptMass: 'pl', a: ['bamboo shoot', 'bamboo shoots'] }),
  f('water-chestnuts', 'canned water chestnuts, drained|canned water chestnuts, drained', 'castanhas-de-água em lata, escorridas|castanhas-de-água em lata, escorridas', 170067, { g: 'f', mass: 'pl', ptMass: 'pl', a: ['water chestnut', 'water chestnuts'] }),
  f('mushrooms', 'mushrooms|mushrooms', 'cogumelos|cogumelos', 169251, { mass: 'pl', ptMass: 'pl', w: { pieceG: 18 }, a: ['mushrooms', 'button mushrooms', 'chestnut mushrooms'] }),
  f('oyster-mushrooms', 'oyster mushrooms|oyster mushrooms', 'cogumelos pleurotus|cogumelos pleurotus', 168580, { mass: 'pl', ptMass: 'pl', a: ['oyster mushrooms'] }),
  f('avocado', 'avocado|avocados', 'abacate|abacates', 171705, { w: { pieceG: 150 }, yield: 1, a: ['avocado', 'avocados'] }),
  f('olives-black', 'black olives|black olives', 'azeitonas pretas|azeitonas pretas', 169094, { g: 'f', mass: 'pl', ptMass: 'pl', w: { pieceG: 4, handfulG: 30 }, a: ['black olives', 'kalamata olives'] }),
  f('olives-green', 'green olives|green olives', 'azeitonas verdes|azeitonas verdes', 169096, { g: 'f', mass: 'pl', ptMass: 'pl', w: { pieceG: 3 }, a: ['green olives'] }),
  f('capers', 'capers|capers', 'alcaparras|alcaparras', 172238, { g: 'f', mass: 'pl', ptMass: 'pl', a: ['capers'] }),
  f('roasted-peppers', 'roasted red peppers from a jar, drained|roasted red peppers from a jar, drained', 'pimentos vermelhos assados de frasco, escorridos|pimentos vermelhos assados de frasco, escorridos', 168546, { mass: 'pl', ptMass: 'pl', proxy: 'canned sweet red peppers', a: ['roasted pepper', 'roasted peppers', 'roasted red peppers'] }),
  f('sweetcorn', 'canned sweetcorn, drained|canned sweetcorn, drained', 'milho doce em lata, escorrido|milho doce em lata, escorrido', 169214, { a: ['sweetcorn', 'corn'] }),

  // ---------------------------------------------------------------- fruit, nuts, seeds
  f('lemon', 'lemon|lemons', 'limão|limões', 167746, { w: { pieceG: 85, juiceG: 45, zestG: 3 }, a: ['lemon', 'lemons'] }),
  f('lemon-juice', 'lemon juice|lemon juice', 'sumo de limão|sumo de limão', 167747, { liquid: true, a: ['lemon juice'] }),
  f('lime', 'lime|limes', 'lima|limas', 168155, { g: 'f', w: { pieceG: 67, juiceG: 30, zestG: 2 }, a: ['lime', 'limes'] }),
  f('lime-juice', 'lime juice|lime juice', 'sumo de lima|sumo de lima', 168156, { liquid: true, a: ['lime juice'] }),
  f('lime-leaves', 'makrut (kaffir) lime leaf|makrut (kaffir) lime leaves', 'folha de lima kaffir|folhas de lima kaffir', fixed({ kcal: 50, p: 2, f: 1, c: 10, fib: 5, sat: 0 }, 'a few leaves: under 1 kcal'), { g: 'f', w: { pieceG: 0.5, leafG: 0.5 }, a: ['lime leaves', 'makrut lime leaves', 'kaffir lime leaves'] }),
  f('raisins', 'raisins|raisins', 'passas|passas', 168166, { g: 'f', mass: 'pl', ptMass: 'pl', w: { cupG: 145 }, a: ['raisins', 'sultanas'] }),
  f('prunes', 'pitted prunes|pitted prunes', 'ameixas secas sem caroço|ameixas secas sem caroço', 168162, { g: 'f', mass: 'pl', ptMass: 'pl', a: ['prunes'] }),
  f('dried-apricots', 'dried apricot|dried apricots', 'alperce seco|alperces secos', 173941, { mass: 'pl', ptMass: 'pl', w: { pieceG: 7 }, a: ['dried apricots'] }),
  f('cashews', 'unsalted cashews|unsalted cashews', 'cajus sem sal|cajus sem sal', 170162, { mass: 'pl', ptMass: 'pl', w: { cupG: 137 }, a: ['cashews', 'cashew nuts'] }),
  f('peanuts', 'unsalted peanuts|unsalted peanuts', 'amendoins sem sal|amendoins sem sal', 172430, { mass: 'pl', ptMass: 'pl', a: ['peanuts'] }),
  f('peanut-butter', 'peanut butter (no added sugar)|peanut butter (no added sugar)', 'manteiga de amendoim (sem açúcar)|manteiga de amendoim (sem açúcar)', 172470, { g: 'f', w: { tbspG: 16, tspG: 5.3 }, a: ['peanut butter'] }),
  f('almonds', 'almond|almonds', 'amêndoa|amêndoas', 170567, { g: 'f', mass: 'pl', ptMass: 'pl', w: { pieceG: 1.2 }, a: ['almonds'] }),
  f('hazelnuts', 'hazelnut|hazelnuts', 'avelã|avelãs', 170581, { g: 'f', mass: 'pl', ptMass: 'pl', w: { pieceG: 1.4 }, a: ['shelled hazelnuts', 'hazelnuts'] }),
  f('walnuts', 'walnut|walnuts', 'noz|nozes', 170187, { g: 'f', mass: 'pl', ptMass: 'pl', a: ['walnuts'] }),
  f('pine-nuts', 'pine nuts|pine nuts', 'pinhões|pinhões', 170591, { mass: 'pl', ptMass: 'pl', a: ['pine nuts'] }),
  f('sesame', 'sesame seeds|sesame seeds', 'sementes de sésamo|sementes de sésamo', 170150, { g: 'f', mass: 'pl', ptMass: 'pl', a: ['sesame seed', 'sesame seeds'] }),
  f('tahini', 'tahini|tahini', 'tahini (pasta de sésamo)|tahini (pasta de sésamo)', 168604, { a: ['tahini'] }),

  // ---------------------------------------------------------------- dairy that the rules allow, and the swaps' targets
  f('queijo-fresco-light', 'light fresh cheese (queijo fresco magro)|light fresh cheese (queijo fresco magro)', 'queijo fresco magro|queijo fresco magro', off('queijo-fresco-light', { kcal: 79, p: 12, f: 1, c: 4, fib: 0, sat: 0.6 }), { kind: ['light-cheese'], a: [] }),
  f('fromage-frais', 'fat-free fromage frais|fat-free fromage frais', 'queijo fresco batido magro|queijo fresco batido magro', off('queijo-fresco-light', { kcal: 79, p: 12, f: 1, c: 4, fib: 0, sat: 0.6 }), { proxy: 'light fresh cheese (Open Food Facts, Portugal)', kind: ['light-cheese'], a: ['fromage frais'] }),
  f('cream-cheese-light', 'light cream cheese|light cream cheese', 'queijo creme light|queijo creme light', off('queijo-creme-light', { kcal: 137, p: 9.6, f: 8.2, c: 6.3, fib: 0, sat: 5 }), { kind: ['light-cheese'], a: [] }),
  f('grated-light-cheese', 'grated light cheese|grated light cheese', 'queijo flamengo light ralado|queijo flamengo light ralado', off('flamengo-light', { kcal: 263, p: 30, f: 16, c: 0.5, fib: 0, sat: 10 }), { kind: ['light-cheese'], w: { tbspG: 6, tspG: 2 }, a: [] }),
  f('mozzarella-light', 'light mozzarella|light mozzarella', 'mozzarella light|mozzarella light', off('mozzarella-light', { kcal: 157, p: 19, f: 9, c: 1, fib: 0, sat: 6 }), { g: 'f', kind: ['light-cheese'], a: ['light mozzarella'] }),
  f('soy-drink', 'unsweetened soy drink|unsweetened soy drink', 'bebida de soja sem açúcar|bebida de soja sem açúcar', off('bebida-soja', { kcal: 33, p: 3.3, f: 1.8, c: 0.5, fib: 0.6, sat: 0.3 }), { g: 'f', liquid: true, a: ['soy milk', 'soya milk', 'almond milk', 'oat milk'] }),
  f('soy-cream', 'light soy cooking cream|light soy cooking cream', 'natas de soja light|natas de soja light', off('natas-soja', { kcal: 98, p: 2.4, f: 9, c: 2, fib: 0.3, sat: 1.2 }), { g: 'f', ptMass: 'pl', liquid: true, a: [] }),
  f('soy-yoghurt', 'plain soy yoghurt|plain soy yoghurt', 'iogurte de soja natural|iogurte de soja natural', off('iogurte-soja-natural', { kcal: 45, p: 3.9, f: 2.2, c: 1.5, fib: 1, sat: 0.4 }), { a: ['soy yogurt', 'soya yoghurt'] }),
  // dairy as TheMealDB lists it (the rules swap or drop these; nutrition kept for the report)
  f('milk', 'milk|milk', 'leite|leite', 171265, { liquid: true, kind: ['milk'], a: ['milk', 'whole milk', 'semi-skimmed milk', 'full fat milk'] }),
  f('double-cream', 'double cream|double cream', 'natas|natas', 170859, { g: 'f', ptMass: 'pl', liquid: true, kind: ['cream'], a: ['double cream', 'heavy cream', 'single cream', 'whipping cream', 'cream', 'thickened cream'] }),
  f('sour-cream', 'sour cream|sour cream', 'natas azedas|natas azedas', 171257, { g: 'f', ptMass: 'pl', kind: ['sour-cream'], w: { packG: 300 }, a: ['sour cream', 'creme fraiche', 'crème fraîche', 'creme fraîche'] }),
  f('butter', 'butter|butter', 'manteiga|manteiga', 173410, { g: 'f', kind: ['butter'], w: { tbspG: 14.2, tspG: 4.7 }, a: ['butter', 'unsalted butter', 'salted butter'] }),
  f('ghee', 'ghee|ghee', 'ghee|ghee', 173412, { kind: ['ghee'], a: ['ghee'] }),
  f('greek-yoghurt', 'Greek yoghurt|Greek yoghurt', 'iogurte grego|iogurte grego', 171284, { proxy: 'plain whole-milk yoghurt', kind: ['yoghurt'], a: ['greek yogurt', 'greek yoghurt', 'natural yogurt', 'natural yoghurt', 'yogurt', 'plain yogurt'] }),
  f('feta', 'feta|feta', 'queijo feta|queijo feta', 173420, { kind: ['feta'], w: { packG: 200 }, a: ['feta', 'cubed feta cheese', 'feta cheese'] }),
  f('parmesan', 'parmesan|parmesan', 'parmesão|parmesão', 171247, { kind: ['hard-cheese'], w: { tbspG: 5, tspG: 1.7 }, a: ['parmesan', 'parmesan cheese', 'parmigiano reggiano'] }),
  f('gruyere', 'Gruyère|Gruyère', 'gruyère|gruyère', 171242, { kind: ['hard-cheese'], w: { tbspG: 6 }, a: ['gruyère', 'gruyere', 'cheddar cheese', 'cheddar', 'cheese'] }),
  f('mayonnaise', 'mayonnaise|mayonnaise', 'maionese|maionese', 171009, { g: 'f', a: ['mayonnaise', 'smoky aïoli', 'aioli'] }),
  f('light-mayo', 'light mayonnaise|light mayonnaise', 'maionese light|maionese light', 173594, { g: 'f', a: ['light mayonnaise'] }),

  // ---------------------------------------------------------------- white rice and pasta as TheMealDB lists them
  f('white-rice', 'white rice|white rice', 'arroz branco|arroz branco', 168877, { kind: ['white-rice'], a: ['rice', 'basmati rice', 'jasmine rice', 'long grain rice', 'white rice', 'arborio rice', 'paella rice', 'sushi rice'] }),
  f('pasta', 'pasta|pasta', 'massa|massa', 169736, { g: 'f', kind: ['pasta'], a: ['spaghetti', 'linguine pasta', 'linguine', 'penne rigate', 'penne', 'fettuccine', 'tagliatelle', 'macaroni', 'pasta', 'farfalle', 'fusilli', 'rigatoni', 'lasagne sheets', 'orzo', 'couscous'] }),
  f('rice-noodles', 'rice noodles|rice noodles', 'massa de arroz|massa de arroz', 169742, { g: 'f', kind: ['noodles'], a: ['rice noodles', 'rice vermicelli', 'egg noodles', 'udon noodles', 'noodles'] }),

  // ---------------------------------------------------------------- oils, sauces, condiments
  f('olive-oil', 'olive oil|olive oil', 'azeite|azeite', 171413, { liquid: true, w: { tbspG: 13.5, tspG: 4.5, density: 0.91 }, a: ['olive oil', 'extra virgin olive oil'] }),
  f('sunflower-oil', 'sunflower oil|sunflower oil', 'óleo de girassol|óleo de girassol', 171025, { liquid: true, w: { tbspG: 13.6, tspG: 4.5, density: 0.92 }, a: ['sunflower oil', 'vegetable oil', 'oil', 'ground nut oil', 'groundnut oil', 'rapeseed oil', 'canola oil', 'peanut oil'] }),
  f('sesame-oil', 'toasted sesame oil|toasted sesame oil', 'óleo de sésamo torrado|óleo de sésamo torrado', 171016, { liquid: true, w: { tbspG: 13.6, tspG: 4.5, density: 0.92 }, a: ['sesame seed oil', 'sesame oil'] }),
  f('coconut-oil', 'coconut oil|coconut oil', 'óleo de coco|óleo de coco', 171412, { w: { tbspG: 13.6, tspG: 4.5 }, a: ['coconut oil'] }),
  f('soy-sauce', 'soy sauce|soy sauce', 'molho de soja|molho de soja', 174277, { liquid: true, w: { tbspG: 16, tspG: 5.3 }, a: ['soy sauce', 'light soy sauce', 'dark soy sauce'] }),
  f('fish-sauce', 'fish sauce|fish sauce', 'molho de peixe|molho de peixe', 174531, { liquid: true, w: { tbspG: 18, tspG: 6 }, a: ['fish sauce', 'thai fish sauce'] }),
  f('sake', 'sake (or dry sherry)|sake (or dry sherry)', 'saqué (ou xerez seco)|saqué (ou xerez seco)', 167723, { liquid: true, alc: 16, a: ['sake', 'rice wine', 'shaoxing wine'] }),
  f('sherry', 'dry sherry|dry sherry', 'xerez seco|xerez seco', 175112, { liquid: true, alc: 15, a: ['dry sherry', 'sherry'] }),
  f('white-wine', 'dry white wine|dry white wine', 'vinho branco seco|vinho branco seco', 174837, { liquid: true, alc: 10.3, a: ['dry white wine', 'white wine'] }),
  f('red-wine-vinegar', 'red wine vinegar|red wine vinegar', 'vinagre de vinho tinto|vinagre de vinho tinto', 172240, { liquid: true, a: ['red wine vinegar', 'white wine vinegar', 'sherry vinegar'] }),
  f('cider-vinegar', 'cider vinegar|cider vinegar', 'vinagre de sidra|vinagre de sidra', 173469, { liquid: true, a: ['apple cider vinegar', 'cider vinegar'] }),
  f('rice-vinegar', 'rice vinegar|rice vinegar', 'vinagre de arroz|vinagre de arroz', 172237, { liquid: true, proxy: 'distilled vinegar', a: ['rice vinegar'] }),
  f('white-vinegar', 'white vinegar|white vinegar', 'vinagre branco|vinagre branco', 172237, { liquid: true, a: ['white vinegar', 'vinegar'] }),
  f('balsamic', 'balsamic vinegar|balsamic vinegar', 'vinagre balsâmico|vinagre balsâmico', 172241, { liquid: true, w: { tbspG: 16, tspG: 5.3 }, a: ['balsamic vinegar'] }),
  f('worcestershire', 'Worcestershire sauce|Worcestershire sauce', 'molho inglês|molho inglês', 171610, { liquid: true, w: { tbspG: 17, tspG: 5.7 }, a: ['worcestershire sauce'] }),
  f('bbq-sauce', 'barbecue sauce|barbecue sauce', 'molho barbecue|molho barbecue', 174523, { w: { tbspG: 17, tspG: 5.7 }, a: ['barbeque sauce', 'barbecue sauce', 'bbq sauce'] }),
  f('sweet-chilli-sauce', 'sweet chilli sauce|sweet chilli sauce', 'molho de malagueta doce|molho de malagueta doce', 174066, { proxy: 'sweet and sour sauce, ready-to-serve (close sugar content)', w: { tbspG: 17, tspG: 5.7 }, a: ['sweet chilli sauce'] }),
  f('hot-sauce', 'chilli sauce (sriracha)|chilli sauce (sriracha)', 'molho picante (sriracha)|molho picante (sriracha)', 171186, { w: { tspG: 6.5, tbspG: 19.5 }, a: ['hotsauce', 'hot sauce', 'sriracha', 'chilli sauce'] }),
  f('dijon', 'Dijon mustard|Dijon mustard', 'mostarda Dijon|mostarda Dijon', 172234, { g: 'f', proxy: 'prepared mustard', w: { tspG: 5, tbspG: 15 }, a: ['dijon mustard'] }),
  f('mustard', 'mustard|mustard', 'mostarda|mostarda', 172234, { g: 'f', w: { tspG: 5, tbspG: 15 }, a: ['mustard', 'english mustard'] }),
  f('molasses', 'black treacle (molasses)|black treacle (molasses)', 'melaço de cana|melaço de cana', 168820, { w: { tbspG: 20, tspG: 7 }, a: ['black treacle', 'molasses'] }),
  f('tamarind', 'tamarind pulp|tamarind pulp', 'polpa de tamarindo|polpa de tamarindo', 167763, { g: 'f', w: { tbspG: 18, pieceG: 10 }, a: ['tamarind ball', 'tamarind paste', 'tamarind'] }),
  f('green-curry-paste', 'Thai green curry paste|Thai green curry paste', 'pasta de caril verde tailandês|pasta de caril verde tailandês', off('green-curry-paste', { kcal: 120, p: 2, f: 6, c: 13, fib: 4, sat: 1 }), { g: 'f', w: { tbspG: 15, tspG: 5 }, a: ['thai green curry paste', 'green curry paste'] }),
  f('red-curry-paste', 'Thai red curry paste|Thai red curry paste', 'pasta de caril vermelho tailandês|pasta de caril vermelho tailandês', off('red-curry-paste', { kcal: 110, p: 2, f: 5, c: 13, fib: 4, sat: 1 }), { g: 'f', w: { tbspG: 15, tspG: 5 }, a: ['thai red curry paste', 'red curry paste'] }),
  f('chilli-jam', 'Thai chilli jam|Thai chilli jam', 'doce de malagueta tailandês|doce de malagueta tailandês', off('chilli-jam', { kcal: 250, p: 1, f: 5, c: 50, fib: 1, sat: 0.5 }), { w: { tbspG: 20 }, a: ['thai chilli jam', 'chilli jam'] }),
  f('salsa', 'tomato salsa|tomato salsa', 'molho salsa de tomate|molho salsa de tomate', 174524, { a: ['salsa'] }),
  f('coconut-milk', 'light coconut milk|light coconut milk', 'leite de coco light|leite de coco light', fixed({ kcal: 73, p: 0.7, f: 7, c: 2, fib: 0, sat: 6.2 }, 'light coconut milk, label values (about 7% fat)'), { liquid: true, a: [] }),
  f('coconut-milk-full', 'coconut milk|coconut milk', 'leite de coco|leite de coco', 170173, { liquid: true, a: ['coconut milk'] }),
  f('coconut-cream', 'coconut cream|coconut cream', 'creme de coco|creme de coco', 170173, { proxy: 'canned coconut milk (unsweetened; USDA’s canned coconut cream is sweetened)', a: ['coconut cream'] }),
  f('honey', 'honey|honey', 'mel|mel', 169640, { w: { tbspG: 21, tspG: 7 }, a: ['honey'] }),
  f('sugar', 'sugar|sugar', 'açúcar|açúcar', 169655, { kind: ['sugar'], w: { tspG: 4.2, tbspG: 12.5 }, a: ['sugar', 'caster sugar', 'white sugar', 'granulated sugar', 'golden caster sugar'] }),
  f('brown-sugar', 'brown sugar|brown sugar', 'açúcar mascavado|açúcar mascavado', 168833, { kind: ['sugar'], w: { tspG: 4, tbspG: 12 }, a: ['brown sugar', 'light brown sugar', 'dark brown sugar'] }),
  f('cocoa', 'unsweetened cocoa powder|unsweetened cocoa powder', 'cacau em pó sem açúcar|cacau em pó sem açúcar', 169593, { a: ['cocoa', 'cocoa powder'] }),

  // ---------------------------------------------------------------- stocks
  f('chicken-stock', 'chicken stock|chicken stock', 'caldo de galinha|caldo de galinha', 172924, { liquid: true, proxy: 'chicken bouillon made with water (as from a cube or a supermarket stock)', a: ['chicken stock', 'chicken broth'] }),
  f('vegetable-stock', 'vegetable stock|vegetable stock', 'caldo de legumes|caldo de legumes', 171583, { liquid: true, a: ['vegetable stock', 'vegetable broth'] }),
  f('fish-stock', 'fish stock|fish stock', 'caldo de peixe|caldo de peixe', 172885, { liquid: true, a: ['fish stock', 'seafood stock'] }),
  f('stock-cube', 'chicken stock cube|chicken stock cubes', 'cubo de caldo de galinha|cubos de caldo de galinha', 171562, { w: { pieceG: 10, cubeG: 10 }, a: ['chicken stock cube', 'stock cube'] }),
  f('bouillon-powder', 'chicken bouillon powder|chicken bouillon powder', 'caldo de galinha em pó|caldo de galinha em pó', 171562, { w: { tspG: 3 }, a: ['chicken bouillon powder'] }),
  f('water', 'water|water', 'água|água', fixed(Z, 'water'), { g: 'f', liquid: true, a: ['water', 'cold water', 'boiling water'] }),
  f('beef-stock', 'beef stock|beef stock', 'caldo de carne|caldo de carne', 172924, { liquid: true, kind: ['red-stock'], a: ['beef stock', 'beef stock cube'] }),

  // ---------------------------------------------------------------- herbs
  f('parsley', 'fresh parsley|fresh parsley', 'salsa fresca|salsa fresca', 170416, { g: 'f', w: { bunchG: 30, handfulG: 15, sprigG: 1, packG: 30 }, a: ['parsley', 'chopped parsley', 'freshly chopped parsley', 'flat leaf parsley', 'fresh parsley'] }),
  f('coriander', 'fresh coriander|fresh coriander', 'coentros frescos|coentros frescos', 169997, { ptMass: 'pl', w: { bunchG: 30, handfulG: 15, sprigG: 1, packG: 30 }, a: ['coriander', 'coriander leaves', 'cilantro', 'fresh coriander'] }),
  f('basil', 'fresh basil|fresh basil', 'manjericão fresco|manjericão fresco', 172232, { w: { bunchG: 25, handfulG: 15, leafG: 0.5 }, a: ['basil', 'basil leaves', 'thai basil', 'fresh basil'] }),
  f('mint', 'fresh mint|fresh mint', 'hortelã fresca|hortelã fresca', 173475, { g: 'f', w: { bunchG: 25, handfulG: 10, tbspG: 2 }, a: ['mint', 'fresh mint'] }),
  f('dried-mint', 'dried mint|dried mint', 'hortelã seca|hortelã seca', 173474, { g: 'f', proxy: 'peppermint, fresh (a teaspoon: negligible)', w: { tspG: 1 }, a: ['dried mint'] }),
  f('chives', 'chives|chives', 'cebolinho|cebolinho', 169994, { mass: 'pl', w: { tbspG: 3, bunchG: 20 }, a: ['chives'] }),
  f('tarragon', 'fresh tarragon|fresh tarragon', 'estragão fresco|estragão fresco', 170937, { proxy: 'dried tarragon (a few leaves: negligible)', w: { sprigG: 1, leafG: 0.2 }, a: ['tarragon leaves', 'tarragon'] }),
  f('rosemary', 'fresh rosemary|fresh rosemary', 'alecrim fresco|alecrim fresco', 173473, { piece: { en: ['rosemary sprig', 'rosemary sprigs'], pt: ['raminho de alecrim', 'raminhos de alecrim'], g: 'm' }, w: { sprigG: 1, pieceG: 1 }, a: ['rosemary'] }),
  f('thyme', 'fresh thyme|fresh thyme', 'tomilho fresco|tomilho fresco', 173470, { piece: { en: ['thyme sprig', 'thyme sprigs'], pt: ['raminho de tomilho', 'raminhos de tomilho'], g: 'm' }, w: { sprigG: 0.5, pieceG: 0.5, handfulG: 5 }, a: ['fresh thyme'] }),
  f('dried-thyme', 'dried thyme|dried thyme', 'tomilho seco|tomilho seco', 170938, { a: ['thyme', 'dried thyme'] }),
  f('bay-leaf', 'bay leaf|bay leaves', 'folha de louro|folhas de louro', 170917, { g: 'f', w: { pieceG: 0.2, leafG: 0.2 }, a: ['bay leaf', 'bay leaves'] }),
  f('oregano', 'dried oregano|dried oregano', 'orégãos secos|orégãos secos', 171328, { ptMass: 'pl', a: ['oregano', 'dried oregano'] }),
  f('summer-savory', 'dried savory|dried savory', 'segurelha seca|segurelha seca', 170936, { g: 'f', a: ['summer savoury', 'summer savory', 'savory'] }),

  // ---------------------------------------------------------------- spices and seasoning
  f('salt', 'salt|salt', 'sal|sal', fixed(Z, 'salt: no energy'), { w: { tspG: 6, tbspG: 18 }, a: ['salt', 'sea salt', 'kosher salt', 'table salt'] }),
  f('black-pepper', 'black pepper|black pepper', 'pimenta-preta|pimenta-preta', 170931, { g: 'f', a: ['black pepper', 'pepper', 'ground black pepper', 'white pepper'] }),
  f('paprika', 'sweet paprika|sweet paprika', 'colorau|colorau', 171329, { a: ['paprika', 'sweet paprika'] }),
  f('smoked-paprika', 'smoked paprika|smoked paprika', 'pimentão-doce fumado|pimentão-doce fumado', 171329, { a: ['smoked paprika', 'sweet smoked paprika'] }),
  f('cayenne', 'cayenne pepper|cayenne pepper', 'pimenta-de-caiena|pimenta-de-caiena', 170932, { g: 'f', a: ['cayenne pepper', 'cayenne', 'red pepper flakes', 'chilli flakes', 'chili flakes'] }),
  f('chilli-powder', 'chilli powder|chilli powder', 'malagueta em pó|malagueta em pó', 171319, { g: 'f', a: ['chilli powder', 'chili powder'] }),
  f('cumin', 'ground cumin|ground cumin', 'cominhos em pó|cominhos em pó', 170923, { ptMass: 'pl', a: ['cumin', 'ground cumin'] }),
  f('cumin-seeds', 'cumin seeds|cumin seeds', 'sementes de cominhos|sementes de cominhos', 170923, { g: 'f', mass: 'pl', ptMass: 'pl', a: ['cumin seeds'] }),
  f('coriander-ground', 'ground coriander|ground coriander', 'coentros em pó|coentros em pó', 170922, { ptMass: 'pl', a: ['ground coriander'] }),
  f('turmeric', 'ground turmeric|ground turmeric', 'curcuma em pó|curcuma em pó', 172231, { g: 'f', a: ['turmeric', 'ground turmeric'] }),
  f('ginger-ground', 'ground ginger|ground ginger', 'gengibre em pó|gengibre em pó', 170926, { a: ['ground ginger'] }),
  f('cinnamon', 'ground cinnamon|ground cinnamon', 'canela em pó|canela em pó', 171320, { g: 'f', a: ['cinnamon', 'ground cinnamon'] }),
  f('curry-powder', 'curry powder|curry powder', 'caril em pó|caril em pó', 170924, { a: ['curry powder'] }),
  f('garam-masala', 'garam masala|garam masala', 'garam masala|garam masala', 170924, { proxy: 'curry powder (a spice blend; a teaspoon: negligible)', a: ['garam masala'] }),
  f('ras-el-hanout', 'ras el hanout|ras el hanout', 'ras el hanout (mistura de especiarias)|ras el hanout (mistura de especiarias)', 170924, { proxy: 'curry powder (a spice blend; a teaspoon: negligible)', a: ['ras el hanout'] }),
  f('harissa', 'harissa spice mix|harissa spice mix', 'harissa em pó|harissa em pó', 171329, { g: 'f', proxy: 'paprika', a: ['harissa spice', 'harissa'] }),
  f('cajun', 'Cajun spice mix|Cajun spice mix', 'tempero cajun|tempero cajun', 171329, { proxy: 'paprika', a: ['cajun', 'cajun seasoning'] }),
  f('mustard-seeds', 'black mustard seeds|black mustard seeds', 'sementes de mostarda preta|sementes de mostarda preta', 170929, { g: 'f', mass: 'pl', ptMass: 'pl', a: ['mustard seeds'] }),
  f('fennel-seeds', 'fennel seeds|fennel seeds', 'sementes de funcho|sementes de funcho', 171323, { g: 'f', mass: 'pl', ptMass: 'pl', a: ['fennel seeds'] }),
  f('saffron', 'saffron|saffron', 'açafrão|açafrão', 170934, { a: ['saffron'] }),
  f('cinnamon-stick', 'cinnamon stick|cinnamon sticks', 'pau de canela|paus de canela', 171320, { w: { pieceG: 3 }, a: ['cinnamon stick'] }),
  f('cloves', 'whole clove|whole cloves', 'cravinho|cravinhos', 171321, { mass: 'pl', ptMass: 'pl', w: { pieceG: 0.1 }, a: ['cloves'] }),
  f('cardamom', 'ground cardamom|ground cardamom', 'cardamomo em pó|cardamomo em pó', 170919, { a: ['cardamom', 'ground cardomom', 'ground cardamom'] }),
  f('allspice', 'ground allspice|ground allspice', 'pimenta-da-jamaica em pó|pimenta-da-jamaica em pó', 171315, { g: 'f', a: ['allspice', 'ground allspice'] }),
  f('nutmeg', 'ground nutmeg|ground nutmeg', 'noz-moscada|noz-moscada', 171326, { g: 'f', a: ['nutmeg', 'ground nutmeg'] }),
  f('five-spice', 'Chinese five-spice powder|Chinese five-spice powder', 'cinco especiarias chinesas|cinco especiarias chinesas', 171320, { g: 'f', ptMass: 'pl', proxy: 'ground cinnamon (a spice blend; half a teaspoon: negligible)', a: ['chinese five spice powder', 'five spice'] }),
  // ---------------------------------------------------------------- Plan v7's own foods, for your own recipes and Discover (Phase 6)
  // (named as blocks.ts › PLAN_FOODS names them, so the shopping list reads the same)
  f('turkey-breast', 'turkey breast|turkey breasts', 'peito de peru|peitos de peru', 171098, { protein: 'poultry', w: { pieceG: 300 }, a: ['turkey breast', 'turkey breasts', 'turkey breast steaks', 'turkey steaks', 'turkey'] }),
  f('mackerel', 'mackerel fillet|mackerel fillets', 'filete de cavala|filetes de cavala', 175119, { mass: 'pl', ptMass: 'pl', protein: 'fish', w: { pieceG: 110 }, a: ['mackerel', 'mackerel fillets', 'mackerel fillet', 'fresh mackerel'] }),
  f('horse-mackerel', 'horse mackerel (carapau)|horse mackerel (carapau)', 'carapau|carapaus', 173673, { ptMass: 'pl', proxy: 'Spanish mackerel, raw (USDA has no horse mackerel; a lean mackerel)', protein: 'fish', w: { pieceG: 150 }, yield: 0.6, a: ['horse mackerel', 'scad'] }),
  f('octopus', 'octopus|octopus', 'polvo|polvo', 174218, { protein: 'seafood', a: ['octopus', 'frozen octopus'] }),
  f('egg-whites', 'liquid egg whites|liquid egg whites', 'claras pasteurizadas|claras pasteurizadas', 172183, { g: 'f', mass: 'pl', ptMass: 'pl', protein: 'eggs', w: { pieceG: 33, density: 1.03 }, liquid: true, a: ['egg whites', 'egg white', 'liquid egg whites'] }),
  f('cottage-cheese', 'cottage cheese|cottage cheese', 'queijo cottage|queijo cottage', 172182, { kind: ['light-cheese'], w: { packG: 200 }, a: ['cottage cheese', 'low fat cottage cheese'] }),
  f('edamame', 'frozen edamame|frozen edamame', 'edamame congelado|edamame congelado', 168410, { protein: 'pulses', a: ['edamame', 'edamame beans', 'soybeans'] }),
  f('black-eyed-beans', 'cooked black-eyed beans|cooked black-eyed beans', 'feijão-frade cozido|feijão-frade cozido', 173759, { mass: 'pl', protein: 'pulses', drainedCan: 240, a: ['black-eyed beans', 'black eyed beans', 'black-eyed peas', 'black eyed peas'] }),
  f('oats', 'rolled oats|rolled oats', 'flocos de aveia|flocos de aveia', 173904, { mass: 'pl', ptMass: 'pl', a: ['oats', 'rolled oats', 'porridge oats', 'oatmeal'] }),
  f('rye-bread', 'rye bread|rye bread', 'pão de centeio|pão de centeio', 172684, { a: ['rye bread'] }),
  f('apple', 'apple|apples', 'maçã|maçãs', 171688, { g: 'f', a: ['apple', 'apples'] }),
  f('orange', 'orange|oranges', 'laranja|laranjas', 169097, { g: 'f', w: { juiceG: 85, zestG: 6 }, a: ['orange', 'oranges'] }),
  f('banana', 'banana|bananas', 'banana|bananas', 173944, { g: 'f', a: ['banana', 'bananas'] }),
  f('kiwi', 'kiwi|kiwis', 'kiwi|kiwis', 168153, { w: { pieceG: 75 }, a: ['kiwi', 'kiwis', 'kiwi fruit'] }),
  f('pear', 'pear|pears', 'pera|peras', 167776, { g: 'f', w: { pieceG: 178 }, a: ['pear', 'pears'] }),
  f('berries', 'frozen mixed berries|frozen mixed berries', 'frutos vermelhos congelados|frutos vermelhos congelados', 167762, { mass: 'pl', ptMass: 'pl', proxy: 'strawberries, raw', a: ['berries', 'mixed berries', 'strawberries', 'blueberries', 'raspberries'] }),
  f('broccoli', 'broccoli|broccoli', 'brócolos|brócolos', 170379, { ptMass: 'pl', w: { pieceG: 300 }, a: ['broccoli', 'broccoli florets', 'tenderstem broccoli'] }),
  f('cauliflower', 'cauliflower|cauliflower', 'couve-flor|couve-flor', 169986, { g: 'f', a: ['cauliflower', 'cauliflower florets'] }),
  f('grelos', 'turnip greens (grelos) or broccoli|turnip greens (grelos) or broccoli', 'grelos ou brócolos|grelos ou brócolos', 170061, { mass: 'pl', ptMass: 'pl', a: ['turnip greens', 'grelos'] }),
  f('salad-leaves', 'lettuce or rocket|lettuce or rocket', 'alface ou rúcula|alface ou rúcula', 169249, { g: 'f', a: ['salad leaves', 'mixed salad leaves', 'rocket', 'arugula', 'mixed greens'] }),
  f('chia', 'chia seeds|chia seeds', 'sementes de chia|sementes de chia', 170554, { g: 'f', mass: 'pl', ptMass: 'pl', a: ['chia seeds', 'chia'] }),
  f('pumpkin-seeds', 'pumpkin seeds|pumpkin seeds', 'sementes de abóbora|sementes de abóbora', 170556, { g: 'f', mass: 'pl', ptMass: 'pl', a: ['pumpkin seeds'] }),
];

export const FOOD: Record<string, Food> = Object.fromEntries(FOODS.map((x) => [x.key, x]));

/** TheMealDB's ingredient name (+ its measure, for the ambiguous ones) → food key (the matcher the device uses too). */
export function foodFor(name: string, measure = ''): string | null {
  return foodForIn(FOODS, name, measure);
}
