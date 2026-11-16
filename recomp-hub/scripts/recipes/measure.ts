// The measure parser: TheMealDB's free-text measures ("1 1/2 cups", "2 tbs", "400g can",
// "Juice of 1", "3 cloves chopped", "to taste") → a number, a unit, a size and prep words; and the
// unit maths that turns a measure into grams for one food (with the food's own cup, spoon and piece
// weights from USDA's household portions, or the food table's). Pure code: the tests run it.

export type Unit =
  | 'g' | 'kg' | 'oz' | 'lb' // weight
  | 'ml' | 'l' | 'tsp' | 'tbsp' | 'dsp' | 'cup' | 'floz' | 'pint' | 'dash' | 'pinch' // volume
  | 'piece' | 'clove' | 'can' | 'slice' | 'handful' | 'bunch' | 'sprig' | 'stick' | 'leaf' | 'pack' | 'head' | 'knob' | 'fillet' | 'breast' | 'thigh' | 'drumstick' | 'stalk' | 'cube' | 'cm'
  | 'taste';
export type Size = 'small' | 'medium' | 'large';

export interface Measure {
  qty: number | null; // null = "to taste", "to serve", "" …
  unit: Unit | null; // null with a qty = a count of the ingredient itself ("2" onions)
  size?: Size;
  /** a can / pack weight written in the measure ("400g can", "1 x 400g tin") */
  packG?: number;
  prep: string[];
  part?: 'juice' | 'zest';
  raw: string;
}

const FRAC: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875, '⅕': 0.2 };

const UNITS: [RegExp, Unit][] = [
  [/^(?:kgs?|kilo(?:gram)?s?)\b/, 'kg'],
  [/^(?:g|gr|grs|gm|gms|grams?|grammes?)\b/, 'g'],
  [/^(?:oz|ozs|ounces?)\b/, 'oz'],
  [/^(?:lbs?|pounds?)\b/, 'lb'],
  [/^(?:ml|mls|millilitres?|milliliters?)\b/, 'ml'],
  [/^(?:cl)\b/, 'ml'], // handled as ×10 below
  [/^(?:dl)\b/, 'ml'], // ×100
  [/^(?:l|ltr|litres?|liters?)\b/, 'l'],
  [/^(?:fl\.? ?oz|fluid ounces?)\b/, 'floz'],
  [/^(?:pints?|pt)\b/, 'pint'],
  [/^(?:tsps?|teaspoons?|t)\b/, 'tsp'],
  [/^(?:tbsps?|tbs|tbls?|tblsp|tblsps|tablespoons?|tbl|tbsn)\b/, 'tbsp'],
  [/^(?:dsps?|dessert ?spoons?)\b/, 'dsp'],
  [/^(?:cups?|c)\b/, 'cup'],
  [/^(?:dash(?:es)?|splash(?:es)?|drizzle)\b/, 'dash'],
  [/^(?:pinch(?:es)?)\b/, 'pinch'],
  [/^(?:cloves?)\b/, 'clove'],
  [/^(?:cans?|tins?|jars?)\b/, 'can'],
  [/^(?:slices?|rashers?)\b/, 'slice'],
  [/^(?:handfull?s?|large handfull?s?|small handfull?s?)\b/, 'handful'],
  [/^cm\b/, 'cm'],
  [/^(?:bunch(?:es)?|small bunch|large bunch)\b/, 'bunch'],
  [/^(?:sprigs?)\b/, 'sprig'],
  [/^(?:sticks?)\b/, 'stick'],
  [/^(?:stalks?|ribs?)\b/, 'stalk'],
  [/^(?:leaf|leaves)\b/, 'leaf'],
  [/^(?:packs?|packets?|pkgs?|packages?|sachets?|bags?|pots?|tubs?|cartons?)\b/, 'pack'],
  [/^(?:heads?)\b/, 'head'],
  [/^(?:knobs?)\b/, 'knob'],
  [/^(?:fillets?|filets?)\b/, 'fillet'],
  [/^(?:breasts?)\b/, 'breast'],
  [/^(?:thighs?)\b/, 'thigh'],
  [/^(?:drumsticks?)\b/, 'drumstick'],
  [/^(?:cubes?)\b/, 'cube'],
  [/^(?:pieces?|whole|pcs?|items?|nos?)\b/, 'piece'],
];

/** Prep words found in measures and ingredient names. Keys are the prep vocabulary (prep.ts). */
export const PREP_WORDS: [RegExp, string][] = [
  [/\bfinely (?:chopped|diced)\b/, 'finely chopped'],
  [/\broughly chopped\b/, 'roughly chopped'],
  [/\bchopped\b/, 'chopped'],
  [/\bdiced\b|\bcubed\b/, 'diced'],
  [/\bthinly sliced\b/, 'thinly sliced'],
  [/\bsliced\b/, 'sliced'],
  [/\bminced\b/, 'minced'],
  [/\bcrushed\b/, 'crushed'],
  [/\bgrated\b/, 'grated'],
  [/\bshredded\b/, 'shredded'],
  [/\bbeaten\b|\bwhisked\b/, 'beaten'],
  [/\bpeeled\b/, 'peeled'],
  [/\bdrained\b/, 'drained'],
  [/\brinsed\b/, 'rinsed'],
  [/\bhalved\b/, 'halved'],
  [/\bquartered\b/, 'quartered'],
  [/\bjulienned?\b|\bmatchsticks?\b/, 'in matchsticks'],
  [/\bto serve\b|\bfor serving\b/, 'to serve'],
  [/\bto garnish\b|\bfor garnish\b|\bgarnish\b/, 'to garnish'],
  [/\bsoaked\b/, 'soaked'],
  [/\bmelted\b/, 'melted'],
  [/\bseeded\b|\bdeseeded\b/, 'deseeded'],
  [/\btrimmed\b/, 'trimmed'],
  [/\bskinned\b|\bskinless\b/, 'skinless'],
  [/\bboneless\b/, 'boneless'],
];

function num(s: string): [number | null, string] {
  s = s.trim();
  // "1 1/2", "1½", "1 ½", "1/2", "½", "1.5", "1,5", "2-3", "2 to 3"
  const one = String.raw`(\d+\s*-?\s*\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?(?:\s*[½¼¾⅓⅔⅛⅜⅝⅞⅕])?|[½¼¾⅓⅔⅛⅜⅝⅞⅕])`;
  const m = new RegExp(`^${one}(?:\\s*(?:-|–|to|or)\\s*${one})?`).exec(s);
  if (!m) return [null, s];
  const val = (t: string): number => {
    t = t.trim();
    let v = 0;
    const uni = /[½¼¾⅓⅔⅛⅜⅝⅞⅕]/.exec(t);
    if (uni) {
      v += FRAC[uni[0]];
      t = t.replace(uni[0], '').trim();
    }
    const mixed = /^(\d+)\s*-?\s*(\d+)\/(\d+)$/.exec(t);
    if (mixed) return v + Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
    const frac = /^(\d+)\/(\d+)$/.exec(t);
    if (frac) return v + Number(frac[1]) / Number(frac[2]);
    if (t) v += Number(t.replace(',', '.'));
    return v;
  };
  const a = val(m[1]);
  const b = m[2] ? val(m[2]) : null;
  return [b != null && b > a ? (a + b) / 2 : a, s.slice(m[0].length).trim()];
}

export function parseMeasure(raw: string, ingredient = ''): Measure {
  const out: Measure = { qty: null, unit: null, prep: [], raw };
  let s = ' ' + (raw || '').toLowerCase().replace(/\s+/g, ' ').trim() + ' ';
  const both = (s + ' ' + ingredient.toLowerCase()).replace(/\s+/g, ' ');
  let left = both;
  for (const [re, p] of PREP_WORDS) {
    if (!re.test(left)) continue;
    left = left.replace(re, " ");
    if (!out.prep.includes(p)) out.prep.push(p);
  }
  for (const [re] of PREP_WORDS) s = s.replace(re, ' ');
  const juice = /\bjuice\b|\bjuiced\b/.test(s);
  const zest = /\bzest\b|\bzested\b/.test(s);
  if (juice && zest) {
    out.part = 'juice';
    out.prep.push('zest and juice');
  } else if (juice) out.part = 'juice';
  else if (zest) out.part = 'zest';
  s = s.replace(/\b(one)\b/g, '1').replace(/\b(two)\b/g, '2').replace(/\b(three)\b/g, '3').replace(/\bhalf(?: an?| of)?\b/g, '1/2');
  // "2 x 400g" / "1 x 300ml": count × weight
  const times = /^\s*(\d+)\s*(?:x|×)\s*(\d+(?:[.,]\d+)?)\s*(g|ml|kg)\b(?![^a-z]*(?:can|tin|jar))/.exec(s);
  if (times) {
    out.qty = Number(times[1]) * Number(times[2].replace(',', '.'));
    out.unit = times[3] as Unit;
    return out;
  }
  // a pack weight inside the measure: "400g can", "1 x 400g tin", "1 can (400g)"
  const pack = /(\d+(?:[.,]\d+)?)\s*(g|ml|oz)\b[^a-z]*(?:can|tin|jar|pack|packet|carton|bag|tub)|(?:can|tin|jar|pack|packet|carton|bag|tub)[^\d]*\(?\s*(\d+(?:[.,]\d+)?)\s*(g|ml|oz)\b/.exec(s);
  if (pack) {
    const v = Number((pack[1] ?? pack[3]).replace(',', '.'));
    const u = pack[2] ?? pack[4];
    out.packG = u === 'oz' ? v * 28.35 : v;
    const count = /^\s*(\d+)\s*(?:x|×)/.exec(s);
    out.qty = count ? Number(count[1]) : /^\s*(\d+(?:[.,]\d+)?)\s*(?:g|ml|oz)\b/.test(s) ? 1 : (num(s.replace(/^\s*/, ''))[0] ?? 1);
    out.unit = 'can';
    return out;
  }
  if (/\b(to taste|as needed|as required|for frying|for greasing|optional|garnish|to serve|for serving|dusting|for brushing|season)\b/.test(s) && !/\d|[½¼¾⅓⅔]/.test(s)) {
    out.unit = 'taste';
    return out;
  }
  // "juice of 1", "zest of 2", "a pinch", "a handful"
  s = s.replace(/\b(?:juice|zest|juiced|zested)(?:\s*(?:\/|and|&)\s*(?:juice|zest))? (?:of|from)\b/g, ' ').replace(/^\s*(?:a|an|one)\s+(?=[a-z])/, '1 ').replace(/\b(?:heaped|level|scant|generous|good|big|heaping|rounded|about|approx\.?|around|thick|thin|fresh|freshly)\b/g, ' ').replace(/\s+/g, ' ').trim();
  // "x2", "2x"
  s = s.replace(/^x\s*(\d)/, '$1').replace(/^(\d+)\s*x\s+/, '$1 ');
  const [q, rest0] = num(s);
  let rest = rest0;
  if (q == null) {
    // unit without a number ("pinch", "dash", "handful"), or only prep words / free text
    for (const [re, u] of UNITS) if (re.test(rest)) {
      out.qty = 1;
      out.unit = u;
      return out;
    }
    if (/^(?:small|medium|large)\b/.test(rest)) {
      out.qty = 1;
      out.size = /^small/.test(rest) ? 'small' : /^large/.test(rest) ? 'large' : 'medium';
      return out;
    }
    out.unit = 'taste';
    return out;
  }
  out.qty = q;
  // "200g" style: number glued to the unit was split by num()
  const size = /^(small|medium|large|big|extra large|xl)\b\s*/.exec(rest);
  if (size) {
    out.size = size[1] === 'small' ? 'small' : size[1] === 'medium' ? 'medium' : 'large';
    rest = rest.slice(size[0].length);
  }
  for (const [re, u] of UNITS) {
    const m = re.exec(rest);
    if (!m) continue;
    // a lone "t" or "c" only counts when nothing else follows that could be a word
    if ((m[0] === 't' || m[0] === 'c') && /^[tc]\s*[a-z]/.test(rest)) continue;
    out.unit = u;
    if (/^cl\b/.test(rest)) out.qty = q * 10;
    if (/^dl\b/.test(rest)) out.qty = q * 100;
    rest = rest.slice(m[0].length).trim();
    break;
  }
  if (!out.size) {
    const s2 = /^(small|medium|large)\b/.exec(rest);
    if (s2) out.size = s2[1] as Size;
  }
  return out;
}

// ---------------------------------------------------------------- grams
/** What the unit maths needs to know about one food (from foods.ts + USDA portions). */
export interface FoodWeights {
  /** grams in one millilitre (1 for water-like liquids) */
  density?: number;
  cupG?: number;
  tbspG?: number;
  tspG?: number;
  pieceG?: number; // one medium piece
  smallG?: number;
  largeG?: number;
  cloveG?: number;
  sliceG?: number;
  handfulG?: number;
  bunchG?: number;
  sprigG?: number;
  stickG?: number;
  stalkG?: number;
  leafG?: number;
  packG?: number;
  headG?: number;
  canG?: number; // one can, drained when the food is a drained one
  juiceG?: number; // juice of one piece
  zestG?: number; // zest of one piece
  cubeG?: number;
  liquid?: boolean;
}

export const ML: Partial<Record<Unit, number>> = { ml: 1, l: 1000, tsp: 5, tbsp: 15, dsp: 10, cup: 240, floz: 29.57, pint: 568, dash: 1 };

/** Grams of the food in this measure (null when the measure carries no amount, e.g. "to taste"). */
export function grams(m: Pick<Measure, 'qty' | 'unit' | 'size' | 'packG' | 'part'>, w: FoodWeights): number | null {
  if (m.qty == null || m.unit === 'taste') return null;
  const q = m.qty;
  const piece = () => (m.size === 'small' ? w.smallG ?? (w.pieceG ? w.pieceG * 0.7 : null) : m.size === 'large' ? w.largeG ?? (w.pieceG ? w.pieceG * 1.3 : null) : w.pieceG ?? null);
  if (m.part === 'juice' && (m.unit == null || m.unit === 'piece')) return w.juiceG != null ? q * w.juiceG : null;
  if (m.part === 'zest' && (m.unit == null || m.unit === 'piece')) return w.zestG != null ? q * w.zestG : null;
  switch (m.unit) {
    case 'g': return q;
    case 'kg': return q * 1000;
    case 'oz': return q * 28.35;
    case 'lb': return q * 453.6;
    case 'cup': return q * (w.cupG ?? 240 * (w.density ?? 1));
    case 'tbsp': return q * (w.tbspG ?? (w.tspG ? w.tspG * 3 : w.cupG ? w.cupG / 16 : 15 * (w.density ?? 1)));
    case 'tsp': return q * (w.tspG ?? (w.tbspG ? w.tbspG / 3 : w.cupG ? w.cupG / 48 : 5 * (w.density ?? 1)));
    case 'dsp': return q * (w.tspG ? w.tspG * 2 : 10 * (w.density ?? 1));
    case 'ml': case 'l': case 'floz': case 'pint': case 'dash':
      return q * ML[m.unit]! * (w.density ?? (w.cupG ? w.cupG / 240 : 1));
    case 'pinch': return q * 0.36;
    case 'clove': return q * (w.cloveG ?? 3);
    case 'can': return q * (m.packG ?? w.canG ?? 400) * (w.canG && m.packG ? w.canG / 400 : 1);
    case 'slice': return w.sliceG != null ? q * w.sliceG : null;
    case 'handful': return q * (w.handfulG ?? 30);
    case 'bunch': return q * (w.bunchG ?? 30);
    case 'sprig': return q * (w.sprigG ?? 1);
    case 'stick': return w.stickG != null ? q * w.stickG : null;
    case 'stalk': return q * (w.stalkG ?? w.pieceG ?? 40);
    case 'leaf': return q * (w.leafG ?? 0.5);
    case 'pack': return w.packG != null ? q * w.packG : null;
    case 'head': return w.headG != null ? q * w.headG : piece() != null ? q * piece()! : null;
    case 'knob': return q * 15;
    case 'cube': return q * (w.cubeG ?? 10);
    case 'cm': return q * 5; // a piece of ginger or galangal, about 5 g a centimetre
    case 'fillet': case 'breast': case 'thigh': case 'drumstick': case 'piece': case null: case undefined: {
      const p = piece();
      return p != null ? q * p : null;
    }
  }
  return null;
}

/** Household weights from USDA's portions ([amount, label, grams]) — "1 cup, chopped", "1 large". */
export function usdaWeights(portions: [number, string, number][]): FoodWeights {
  const w: FoodWeights = {};
  const per = (re: RegExp) => {
    const hit = portions.find(([, label]) => re.test(label.toLowerCase()));
    return hit ? hit[2] / (hit[0] || 1) : undefined;
  };
  w.cupG = per(/^cups?\b(?!.*(?:packed|melted|whipped|pieces? \(|slices?))/) ?? per(/^cups?\b/);
  w.tbspG = per(/^tbsps?\b|^tablespoons?\b/);
  w.tspG = per(/^tsps?\b|^teaspoons?\b/);
  w.pieceG = per(/^medium\b/) ?? per(/^(?:whole|fruit|each|item)\b/) ?? per(/^large\b/);
  w.smallG = per(/^small\b/);
  w.largeG = per(/^large\b/) ?? per(/^extra large\b/);
  w.cloveG = per(/^cloves?\b/);
  w.sliceG = per(/^slices?\b/);
  w.stalkG = per(/^stalks?\b/);
  w.leafG = per(/^leaf\b|^leaves\b/);
  w.sprigG = per(/^sprigs?\b/);
  w.headG = per(/^heads?\b/);
  w.stickG = per(/^sticks?\b/);
  for (const k of Object.keys(w) as (keyof FoodWeights)[]) if (w[k] == null) delete w[k];
  return w;
}
