// Ingredient lines typed in English or Portuguese ("2 cebolas picadas", "1 colher de sopa de
// azeite", "sal q.b.", "400g can chickpeas, drained", "juice of 1 lemon") → the food of the table
// they name, and the measure in the words the measure parser reads (measure.ts). The same
// matcher reads Spoonacular's ingredient names. Lines that name no food of the table are glossed
// to English for the food rules ("carne de vaca" → "beef"), so the rules still see them.
// Pure code: the tests run it.

import type { Table, TFood } from './foodtable.ts';
import { foodForIn } from './foodtable.ts';
import { PREP } from './words.ts';

/** Lower case, no accents, hyphens and punctuation as spaces. */
export const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/(?<!\d)\/|\/(?!\d)/g, ' ')
    .replace(/(?<!\d)\.|\.(?!\d)(?![a-z]\.)/g, (m, i, str) => (/[a-z]/.test(str[i - 1] ?? '') && /[a-z]/.test(str[i + 1] ?? '') ? '.' : m === '.' && /\b[a-z]$/.test(str.slice(Math.max(0, i - 2), i)) ? '.' : ' '))
    .replace(/[-,;:()[\]"!?*•·]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const PT_MARKS = /[ãõçáéíóúâêô]|\b(?:de|da|do|dos|das|q\.? ?b\.?|colher(?:es)?|chavenas?|dentes?|latas?|pitadas?|sumo|raspa|picad[oa]s?|cozid[oa]s?|um|uma|dois|duas|tres|meio|meia|e|com|sem|frango|cebolas?|alho|azeite|sal|ovos?)\b/i;
/** Is this line written in Portuguese? (a guess from its words) */
export const looksPt = (s: string) => PT_MARKS.test(s.toLowerCase());

// ---------------------------------------------------------------- the food index
interface Entry {
  name: string; // normalised
  key: string;
  lang: 'en' | 'pt' | 'any';
  /** one of the extra names people type (wins a tie) */
  extra?: boolean;
}
/** Names that are only adjectives when cut from a longer name ("boneless, skinless chicken thigh"). */
const NOT_A_NAME = new Set(['boneless', 'skinless', 'whole', 'fresh', 'cooked', 'raw', 'canned', 'dried', 'frozen', 'light', 'sem pele', 'inteiro', 'inteira']);
/** Portuguese names people type that the table words differently. */
const PT_EXTRA: Record<string, string> = {
  atum: 'tuna-canned', 'atum em lata': 'tuna-canned', 'atum ao natural': 'tuna-canned', bacalhau: 'salt-cod', 'bacalhau fresco': 'cod', pescada: 'hake', robalo: 'sea-bass', truta: 'trout', salmao: 'salmon',
  cavala: 'mackerel', 'cavala em lata': 'mackerel-canned', camarao: 'prawns', camaroes: 'prawns', lulas: 'squid', lula: 'squid', ameijoas: 'clams', mexilhoes: 'mussels', polvo: 'octopus',
  frango: 'chicken', 'peito de frango': 'chicken-breast', 'peitos de frango': 'chicken-breast', 'coxas de frango': 'chicken-thigh', 'coxa de frango': 'chicken-thigh', 'perninhas de frango': 'chicken-leg',
  peru: 'turkey-breast', 'bife de peru': 'turkey-breast', 'bifes de peru': 'turkey-breast', 'peru picado': 'turkey-mince', 'carne picada de peru': 'turkey-mince', 'salsichas de peru': 'turkey-sausage',
  claras: 'egg-whites', 'claras de ovo': 'egg-whites', 'grao': 'chickpeas', 'grao de bico': 'chickpeas', feijao: 'kidney-beans', 'feijao vermelho': 'kidney-beans', 'feijao encarnado': 'kidney-beans', 'feijao frade': 'black-eyed-beans',
  lentilhas: 'lentils-cooked', aveia: 'oats', 'flocos de aveia': 'oats', 'arroz integral': 'brown-rice', arroz: 'white-rice', 'arroz agulha': 'white-rice', 'arroz carolino': 'white-rice', 'arroz basmati': 'white-rice',
  massa: 'pasta', esparguete: 'pasta', macarrao: 'pasta', talharim: 'pasta', penne: 'pasta', 'massa de arroz': 'rice-noodles', pao: 'wholegrain-bread', 'pao integral': 'wholegrain-bread', 'pao de centeio': 'rye-bread',
  leite: 'milk', 'leite meio gordo': 'milk', 'leite magro': 'milk', natas: 'double-cream', 'natas de soja': 'soy-cream', manteiga: 'butter', iogurte: 'greek-yoghurt', 'iogurte natural': 'greek-yoghurt', 'iogurte de soja': 'soy-yoghurt',
  'bebida de soja': 'soy-drink', 'leite de soja': 'soy-drink', 'leite de coco': 'coconut-milk-full', 'queijo fresco': 'queijo-fresco-light', 'queijo ralado': 'parmesan', queijo: 'gruyere', 'queijo flamengo': 'gruyere', requeijao: 'queijo-fresco-light',
  'tomate pelado': 'tomato-canned', 'tomate em lata': 'tomato-canned', 'tomate triturado': 'passata', 'concentrado de tomate': 'tomato-paste', pimento: 'red-pepper', pimentos: 'mixed-peppers', curgete: 'courgette', curgetes: 'courgette',
  abobora: 'squash', espinafre: 'spinach', brocolos: 'broccoli', 'couve flor': 'cauliflower', cogumelo: 'mushrooms', cenoura: 'carrot', alface: 'lettuce', rucula: 'salad-leaves', milho: 'sweetcorn',
  azeite: 'olive-oil', 'azeite virgem extra': 'olive-oil', oleo: 'sunflower-oil', vinagre: 'red-wine-vinegar', 'molho de soja': 'soy-sauce', mel: 'honey', 'caldo de galinha': 'chicken-stock', 'caldo de legumes': 'vegetable-stock',
  agua: 'water', sal: 'salt', 'sal grosso': 'salt', pimenta: 'black-pepper', 'pimenta preta': 'black-pepper', colorau: 'paprika', 'pimentao doce': 'paprika', cominhos: 'cumin', curcuma: 'turmeric', caril: 'curry-powder', canela: 'cinnamon',
  louro: 'bay-leaf', oregaos: 'oregano', salsa: 'parsley', coentros: 'coriander', hortela: 'mint', manjericao: 'basil', alecrim: 'rosemary', tomilho: 'thyme', gengibre: 'ginger', malagueta: 'red-chilli', piripiri: 'birds-eye-chilli',
  limao: 'lemon', lima: 'lime', laranja: 'orange', maca: 'apple', macas: 'apple', banana: 'banana', kiwi: 'kiwi', pera: 'pear', 'frutos vermelhos': 'berries', morangos: 'berries', mirtilos: 'berries',
  nozes: 'walnuts', amendoas: 'almonds', 'sementes de chia': 'chia', 'sementes de abobora': 'pumpkin-seeds', 'sementes de sesamo': 'sesame', azeitonas: 'olives-black',
};
/** English names Spoonacular and English recipes use that the table words differently. */
const EN_EXTRA: Record<string, string> = {
  'extra virgin olive oil': 'olive-oil', 'olive oil spray': 'olive-oil', 'canola oil': 'sunflower-oil', 'coconut oil': 'sunflower-oil', 'boneless skinless chicken breast': 'chicken-breast', 'boneless skinless chicken breasts': 'chicken-breast',
  'boneless skinless chicken thighs': 'chicken-thigh', 'chicken breast halves': 'chicken-breast', 'chicken tenders': 'chicken-breast', 'ground chicken': 'turkey-mince', 'canned chickpeas': 'chickpeas', garbanzo: 'chickpeas', 'garbanzo beans': 'chickpeas',
  'canned black beans': 'black-beans', 'canned tomatoes': 'tomato-canned', 'diced tomatoes': 'tomato-canned', 'crushed tomatoes': 'passata', 'tomato sauce': 'passata', 'bell pepper': 'red-pepper', 'red bell peppers': 'red-pepper', 'green bell pepper': 'green-pepper',
  'yellow onion': 'onion', 'white onion': 'onion', 'sweet onion': 'onion', scallion: 'spring-onion', 'green onions': 'spring-onion', 'green onion': 'spring-onion', 'cilantro leaves': 'coriander', 'fresh cilantro': 'coriander', 'italian parsley': 'parsley',
  'kosher salt': 'salt', 'sea salt': 'salt', 'salt and pepper': 'salt', 'freshly ground black pepper': 'black-pepper', 'red pepper flakes': 'cayenne', 'crushed red pepper': 'cayenne', 'chili flakes': 'cayenne', 'low sodium soy sauce': 'soy-sauce', tamari: 'soy-sauce',
  'low sodium chicken broth': 'chicken-stock', 'chicken bouillon': 'stock-cube', 'vegetable broth': 'vegetable-stock', 'lemon zest': 'lemon', 'lime zest': 'lime', 'baby spinach leaves': 'spinach', 'shrimp': 'prawns', 'large shrimp': 'prawns', 'cod fillets': 'cod',
  'salmon fillets': 'salmon', 'tilapia fillets': 'white-fish', tilapia: 'white-fish', 'white fish fillets': 'white-fish', haddock: 'white-fish', pollock: 'white-fish', 'egg whites': 'egg-whites', 'greek yogurt': 'greek-yoghurt', 'plain greek yogurt': 'greek-yoghurt',
  'nonfat greek yogurt': 'greek-yoghurt', 'unsweetened almond milk': 'soy-drink', 'heavy whipping cream': 'double-cream', 'parmesan cheese': 'parmesan', 'shredded cheddar cheese': 'gruyere', 'mozzarella cheese': 'mozzarella-light', 'ricotta cheese': 'queijo-fresco-light',
  'quick oats': 'oats', 'old fashioned oats': 'oats', 'whole wheat tortillas': 'wholewheat-tortilla', 'whole wheat bread': 'wholegrain-bread', 'brown rice': 'brown-rice', 'cooked brown rice': 'brown-rice', 'cooked quinoa': 'quinoa',
};
const tablesIdx = new WeakMap<Table, Entry[]>();
function namesOf(fd: TFood): Entry[] {
  const out: Entry[] = [];
  const add = (s: string, lang: Entry['lang']) => {
    const n = norm(s);
    if (n.length >= 2 && !NOT_A_NAME.has(n)) out.push({ name: n, key: fd.key, lang });
  };
  const variants = (s: string, lang: Entry['lang']) => {
    add(s, lang);
    const paren = /^(.*?)\s*\((.*)\)\s*$/.exec(s);
    if (paren) {
      add(paren[1], lang);
      if (!/,| or | ou /.test(paren[2])) add(paren[2], 'any');
    }
    if (s.includes(',')) add(s.split(',')[0], lang);
    const bare = s
      .replace(/^(?:fresh|cooked|canned|dried|frozen|raw|unsalted|plain|ground|whole) /i, '')
      .replace(/ (?:frescos?|frescas?|cozid[oa]s?|congelad[oa]s?|em pó|ao natural)$/i, '')
      .replace(/^(?:filetes? de|postas? de) /i, '');
    if (bare !== s) variants2(bare, lang);
  };
  const variants2 = (s: string, lang: Entry['lang']) => {
    add(s, lang);
    if (s.includes(',')) add(s.split(',')[0], lang);
  };
  variants(fd.en[0], 'en');
  variants(fd.en[1], 'en');
  variants(fd.pt[0], 'pt');
  variants(fd.pt[1], 'pt');
  for (const a of fd.aliases) add(a, 'en');
  return out;
}
export function foodIndex(t: Table): Entry[] {
  let idx = tablesIdx.get(t);
  if (idx) return idx;
  const seen = new Set<string>();
  idx = [];
  for (const fd of t.list) for (const e of namesOf(fd)) {
    const k = `${e.name}|${e.lang}`;
    if (seen.has(k)) continue;
    seen.add(k);
    idx.push(e);
  }
  for (const [n, key] of Object.entries(PT_EXTRA)) if (t.food[key]) idx.push({ name: norm(n), key, lang: 'pt', extra: true });
  for (const [n, key] of Object.entries(EN_EXTRA)) if (t.food[key]) idx.push({ name: norm(n), key, lang: 'en', extra: true });
  // longest names first, so "red onion" wins over "onion"
  idx.sort((a, b) => b.name.length - a.name.length);
  tablesIdx.set(t, idx);
  return idx;
}

export interface FoodHit {
  key: string;
  /** the words matched, normalised */
  name: string;
  /** where they start and end in the normalised text */
  at: number;
  end: number;
}
/** The food of the table a phrase names (the longest name found as whole words; the line's language breaks ties). */
export function matchFood(t: Table, text: string, pt = looksPt(text)): FoodHit | null {
  const s = ` ${norm(text)} `;
  let best: (FoodHit & { score: number }) | null = null;
  for (const e of foodIndex(t)) {
    if (best && e.name.length + 3 < best.score) break;
    const i = s.indexOf(` ${e.name} `);
    const plural = i < 0 ? s.indexOf(` ${e.name}s `) : -1;
    // "red lentil" names the food the table calls "red lentils"
    const single = i < 0 && plural < 0 && e.name.length > 4 && e.name.endsWith('s') ? s.indexOf(` ${e.name.slice(0, -1)} `) : -1;
    const at = i >= 0 ? i : plural >= 0 ? plural : single;
    if (at < 0) continue;
    const len = e.name.length + (i >= 0 ? 0 : plural >= 0 ? 1 : -1);
    const score = len - (single >= 0 && at === single ? 0.5 : 0) + (e.lang === 'any' || (e.lang === 'pt') === pt ? 2 : 0) + (e.extra ? 1 : 0);
    if (!best || score > best.score) best = { key: e.key, name: e.name, at, end: at + len + 1, score };
  }
  return best && { key: best.key, name: best.name, at: best.at, end: best.end };
}

// ---------------------------------------------------------------- Portuguese → the measure parser's words
const PREP_PT: [RegExp, string][] = (() => {
  const out: [string, string][] = [];
  for (const [k, v] of Object.entries(PREP)) {
    const forms = typeof v.pt === 'string' ? [v.pt] : v.pt;
    for (const f of forms) out.push([norm(f), k]);
  }
  out.push(['laminado', 'sliced'], ['laminada', 'sliced'], ['laminados', 'sliced'], ['laminadas', 'sliced'], ['fatiado', 'sliced'], ['fatiada', 'sliced'], ['fatiados', 'sliced'], ['fatiadas', 'sliced'], ['aos cubos', 'diced'], ['cortado em cubos', 'diced'], ['cortada em cubos', 'diced'], ['cortados em cubos', 'diced'], ['cortadas em cubos', 'diced'], ['as tiras', 'in strips'], ['em tiras', 'in strips'], ['em rodelas', 'in rings'], ['desfiado', 'shredded'], ['desfiada', 'shredded'], ['picadinho', 'finely chopped'], ['picadinha', 'finely chopped']);
  out.sort((a, b) => b[0].length - a[0].length);
  return out.map(([pt, k]) => [new RegExp(`(?:^| )${pt.replace(/ /g, ' ')}(?= |$)`, 'g'), k] as [RegExp, string]);
})();
/** English prep words parseMeasure does not know but the vocabulary has ("in strips", "spiralised"). */
const PREP_EN: [RegExp, string][] = Object.keys(PREP)
  .sort((a, b) => PREP[b].en.length - PREP[a].en.length)
  .map((k) => [new RegExp(`(?:^| )${norm(PREP[k].en)}(?= |$)`, 'g'), k] as [RegExp, string]);
const PT_UNITS: [RegExp, string][] = [
  [/\b(?:sumo e raspa|raspa e sumo) de\b/g, ' zest and juice of '],
  [/\bsumo de\b/g, ' juice of '],
  [/\braspa de\b/g, ' zest of '],
  [/\bcolher(?:es)? (?:de )?sopa\b|\bc\.? ?(?:de )?sopa\b|\bc\.s\.?(?= |$)/g, ' tbsp '],
  [/\bcolher(?:es)? (?:de )?(?:cha|cafe)\b|\bc\.? ?(?:de )?cha\b|\bc\.c\.?(?= |$)/g, ' tsp '],
  [/\bcolher(?:es)? (?:de )?sobremesa\b/g, ' dsp '],
  [/\bchavenas?\b|\bxicaras?\b/g, ' cup '],
  [/\bcopos?\b/g, ' cup '],
  [/\bdentes?\b/g, ' cloves '],
  [/\blatas?\b|\bfrascos?\b/g, ' can '],
  [/\bembalage(?:m|ns)\b|\bpacotes?\b|\bsaquetas?\b|\bembalagens?\b/g, ' pack '],
  [/\bmolhos?\b|\bramos?\b/g, ' bunch '],
  [/\bpunhados?\b|\bmao cheia\b/g, ' handful '],
  [/\bpitadas?\b/g, ' pinch '],
  [/\braminhos?\b/g, ' sprig '],
  [/\bfolhas?\b/g, ' leaves '],
  [/\bfatias?\b/g, ' slices '],
  [/\bfiletes?\b|\bpostas?\b/g, ' fillets '],
  [/\bunidades?\b|\bunid\b/g, ' '],
  [/\bq\.? ?b\b\.?|\ba gosto\b/g, ' to taste '],
  [/\blitros?\b/g, ' l '],
  [/\bgramas?\b/g, ' g '],
  [/\bquilos?\b/g, ' kg '],
  [/\bpequen[oa]s?\b/g, ' small '],
  [/\bmedi[oa]s?\b/g, ' medium '],
  [/\bgrandes?\b/g, ' large '],
  [/\bmeio\b|\bmeia\b/g, ' 1/2 '],
  [/\bum\b|\buma\b/g, ' 1 '],
  [/\bdois\b|\bduas\b/g, ' 2 '],
  [/\btres\b/g, ' 3 '],
  [/\bquatro\b/g, ' 4 '],
  [/\bcinco\b/g, ' 5 '],
  [/\bseis\b/g, ' 6 '],
  [/\b(?:de|do|da|dos|das|e|com|ou|cerca|aprox|aproximadamente)\b/g, ' '],
];

export interface Parsed {
  /** the line as typed */
  text: string;
  /** the food of the table it names (null: none found) */
  food: string | null;
  /** the measure, in the words measure.ts reads ("2 tbsp", "juice of 1", "400 g can drained") */
  measure: string;
  /** the name the food rules and the line maths get (the food's English name, or the line glossed to English) */
  name: string;
  /** prep words of the vocabulary (words.ts › PREP) found in the line */
  prep: string[];
}

/** One typed line → its food, measure and prep words. */
export function parseLine(t: Table, text: string): Parsed {
  const pt = looksPt(text);
  // "1 ½" and "1½" read the same; "1,5" is one and a half
  const s0 = norm(text.replace(/(\d),(\d)/g, '$1.$2').replace(/(\d)\s*\/\s*(\d)/g, '$1/$2'));
  const hit = matchFood(t, s0, pt);
  let rest = hit ? ` ${s0} `.slice(0, hit.at) + ' ' + ` ${s0} `.slice(hit.end) : ` ${s0} `;
  // prep words (both languages), kept for the line and handed to the measure parser in English
  const prep: string[] = [];
  for (const [re, k] of [...PREP_PT, ...PREP_EN]) {
    re.lastIndex = 0;
    if (!re.test(rest)) continue;
    rest = rest.replace(re, ` ${PREP[k].en} `);
    if (!prep.includes(k) && !(k === 'chopped' && (prep.includes('finely chopped') || prep.includes('roughly chopped')))) prep.push(k);
  }
  let measure = rest;
  for (const [re, w] of PT_UNITS) measure = measure.replace(re, w);
  measure = measure.replace(/\b(?:of|a pinch of)\b(?= *$)/g, ' ').replace(/\s+/g, ' ').trim();
  let food = hit?.key ?? null;
  let name: string;
  if (food) {
    const fd = t.food[food];
    const alias = fd.aliases.find((a) => norm(a) === hit!.name);
    // the matcher's special cases (a teaspoon of coriander is ground coriander…)
    if (alias) food = foodForIn(t.list, alias, measure) ?? food;
    name = t.food[food].aliases[0] ?? t.food[food].en[0];
    // "3 garlic cloves": the cloves were part of the name
    if (/\bcloves?\b/.test(hit!.name) && !/[a-z]/.test(measure)) measure = `${measure} cloves`.trim();
  } else {
    name = glossEn(text);
  }
  return { text: text.trim(), food, measure, name, prep };
}

// ---------------------------------------------------------------- what the food rules need from a line with no food
const GLOSS: [RegExp, string][] = [
  [/\bcarne picada\b/, 'minced beef'], [/\bcarne de vaca\b|\bnovilho\b|\bbifes?\b(?! de (?:peru|frango))|\bvaca\b|\bacem\b|\balcatra\b/, 'beef'], [/\bvitela\b/, 'veal'],
  [/\bporco\b|\blombo\b|\bentrecosto\b|\bfebras?\b|\bcostelet/, 'pork'], [/\bborrego\b|\bcordeiro\b|\bcarneiro\b|\bcabrito\b/, 'lamb'], [/\bpresunto\b/, 'prosciutto'], [/\bfiambre\b(?! de peru)/, 'ham'],
  [/\bbacon\b|\btoucinho\b|\bentremeada\b/, 'bacon'], [/\bsalsichas?\b(?! de peru)|\balheira\b|\bmorcela\b/, 'sausages'], [/\bchouri[cç]o\b(?! de frango)|\bchouri[cç]a\b|\blingui[cç]a\b|\bpaio\b/, 'chorizo'],
  [/\bpato\b/, 'duck'], [/\bcoelho\b/, 'rabbit'], [/\bnatas\b/, 'cream'], [/\bleite\b(?! de (?:soja|coco|aveia|amendoa))/, 'milk'], [/\bmanteiga\b(?! de amendoim)/, 'butter'], [/\biogurte\b(?! de soja)/, 'yogurt'],
  [/\brequeij[aã]o\b/, 'ricotta'], [/\bqueijo (?:fresco|cottage|creme light)\b/, 'queijo fresco'], [/\bqueijo\b/, 'cheese'], [/\barroz integral\b/, 'brown rice'], [/\barroz\b/, 'rice'],
  [/\besparguete\b|\bmassa\b(?! de (?:tomate|pimento|arroz integral))|\bmacarr[aã]o\b|\btalharim\b|\blasanha\b|\bpenne\b/, 'pasta'], [/\bbatatas? fritas\b/, 'chips'], [/\bmassa folhada\b/, 'puff pastry'],
  [/\bfrango\b/, 'chicken'], [/\bperu\b/, 'turkey'], [/\bovos?\b|\bclaras\b|\bgemas?\b/, 'eggs'], [/\bpescada\b/, 'hake'], [/\bdourada\b/, 'bream'], [/\brobalo\b/, 'sea bass'], [/\batum\b/, 'tuna'], [/\bsalm[aã]o\b/, 'salmon'],
  [/\bcavala\b/, 'mackerel'], [/\bsardinhas?\b/, 'sardines'], [/\bcarapau/, 'mackerel'], [/\bbacalhau\b/, 'cod'], [/\bpeixe\b/, 'fish'], [/\bcamar[aã]o|\bcamar[oõ]es\b|\bgambas?\b/, 'prawns'], [/\blulas?\b|\bchocos?\b/, 'squid'],
  [/\bpolvo\b/, 'octopus'], [/\bmexilh/, 'mussels'], [/\bam[eê]ijoas?\b/, 'clams'], [/\bfeij[aã]o\b(?! verde)/, 'beans'], [/\bgr[aã]o\b/, 'chickpeas'], [/\blentilhas?\b/, 'lentils'], [/\btofu\b/, 'tofu'], [/\ba[cç][uú]car\b/, 'sugar'],
];
/** A line that names no food of the table, in the English words the food rules read ("carne de vaca" → "beef"). */
export function glossEn(text: string): string {
  const s = text.toLowerCase();
  if (!looksPt(s)) return s.replace(/^[\d\s.,/½¼¾⅓⅔-]+(?:g|kg|ml|l|oz|lb|cups?|tbsp|tsp|tablespoons?|teaspoons?)?\b\s*/, '').trim() || s;
  const words: string[] = [];
  for (const [re, en] of GLOSS) if (re.test(s) && !words.includes(en)) words.push(en);
  return words.length ? words.join(' ') : s;
}
