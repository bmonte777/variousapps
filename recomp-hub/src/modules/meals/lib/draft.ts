// A recipe on its way into your on-device library — typed in the Add recipe form, read from a
// recipe page (schema.org), or picked in Discover (Spoonacular) — checked against your food rules
// with the same code the library build runs (rules.ts, measure.ts, foodtable.ts): every swap,
// every reason it can't fit, our nutrition from the ingredient table (the source's own shown next
// to it), and then the library recipe it becomes. Pure code: the tests run it.

import { breaksRules, macrosIn, makeLineIn, nameOf, proteinsIn, swapsIn, type Line, type Nutr, type Table } from './foodtable.ts';
import { glossEn, looksPt, parseLine, type Parsed } from './parse.ts';
import { enName, ptName } from './ptname.ts';
import { Ph } from './phrase.ts';
import { judge, type Verdict } from './rules.ts';
import type { FoodName, Ing, Lang, LibRecipe, Macros, MealSlot, Protein, Rule, Tx } from './types.ts';

export const MAX_MINUTES = 45;
/** Tags you choose on the form; the others are worked out from the recipe. */
export const USER_TAGS = ['batch', 'freezes', 'portable', 'night-shift', 'no-cook'] as const;

export interface DraftItem {
  /** the line as written (any language) */
  text: string;
  /** a food of the table picked by hand for this line */
  food?: string | null;
  /** the source's nutrition for this line, whole recipe (Spoonacular), used when the table has no food for it */
  srcN?: Nutr;
}
export interface Draft {
  src: 'spoon' | 'own';
  /** set when editing a saved recipe */
  id?: string;
  /** Spoonacular's recipe id */
  ref?: string;
  name: Tx;
  desc?: Tx;
  serves: number;
  time: number;
  /** marinating, soaking… on top of the time, as written */
  wait?: string;
  meal: MealSlot[];
  cuisine: string;
  /** the tags you chose (USER_TAGS) */
  tags: string[];
  items: DraftItem[];
  steps: string[];
  stepsLang: Lang;
  notes?: string;
  img?: string;
  link?: string;
  /** who the recipe and photo are from ("Spoonacular · Foodista", "bbcgoodfood.com") */
  credit?: string;
  /** the source's own nutrition per serving */
  srcM?: Partial<Macros>;
  /** the source calls it a dessert, a drink or a sauce */
  notMeal?: boolean;
}

/** Why a recipe can't fit, as a phrase with its ingredient (translated on the screen). */
export interface Reason {
  rule: Rule | 'form';
  /** English template (the screen shows it with L()) */
  key: string;
  vars: string[];
}
export interface LineCheck {
  text: string;
  parsed: Parsed;
  /** the line as the library holds it (null: no food of the table) */
  line: Line | null;
  counted: boolean;
  /** the nutrition comes from the source for this line */
  fromSrc: boolean;
  /** why it is not counted */
  why?: 'no-food' | 'no-weight';
}
export interface Checked {
  ok: boolean;
  verdict: Verdict;
  reasons: Reason[];
  lines: LineCheck[];
  /** per serving, our count */
  m: Macros;
  protein: Protein[];
  swaps: { from: string; to: string; rule: Rule }[];
  /** the recipe as the library will hold it (also when it can't fit, for the preview) */
  recipe: LibRecipe;
  foods: Record<string, FoodName>;
}

/** How much heavier a dry grain or pulse of the table gets when cooked (cooked weight ÷ dry weight). */
export const COOKED: Record<string, number> = { 'brown-rice': 2.7, quinoa: 2.7, 'lentils-dry': 2.5, 'red-lentils': 2.3, oats: 3, 'brown-rice-noodles': 2.4 };
const nid = () => `own-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const PT_FRY = /\bfrit(?:ar|a|as|o|os|ura)\b|\bsalte(?:ar|ie|ado)\b/gi;

/** Reasons from the rules' own lines ("Milk: dairy — no light swap"), as phrases for the screen. */
function reasonOf(d: { rule: Rule; why: string }, textOf: (name: string) => string): Reason {
  const m = /^(.*?): (.*)$/.exec(d.why);
  const who = m ? textOf(m[1]) : '';
  const what = m ? m[2] : d.why;
  if (d.rule === 'meal') return { rule: 'meal', key: Ph('A dessert, drink or sauce: the library holds meals'), vars: [] };
  if (d.rule === 'dairy') return { rule: 'dairy', key: /pastry/.test(what) ? Ph('{0}: pastry made with butter has no light swap') : /sweet/.test(what) ? Ph('{0}: sweet dairy has no light swap') : Ph('{0}: dairy with no light swap'), vars: [who] };
  if (d.rule === 'white-carbs') return { rule: 'white-carbs', key: Ph('{0}: filled pasta can’t be swapped'), vars: [who] };
  if (d.rule === 'protein' && m) return { rule: 'protein', key: /red meat/.test(what) ? Ph('{0}: red meat is outside your plan') : Ph('{0}: meat outside your plan'), vars: [who] };
  if (d.rule === 'protein') return { rule: 'protein', key: Ph('No protein from your plan (fish, seafood, chicken or turkey, eggs, pulses)'), vars: [] };
  return { rule: d.rule, key: Ph('Doesn’t fit your food rules: {0}'), vars: [d.why] };
}

/** The method tags, from the name and the method (English or Portuguese). */
function methodTags(text: string): string[] {
  const s = text.toLowerCase();
  const t: string[] = [];
  if (/\bsoup|\bsopa|\bcaldo\b|\bbroth\b|chowder/.test(s)) t.push('soup');
  if (/\bsalad|\bsalada/.test(s)) t.push('salad');
  if (/\bcurry|\bcaril|\bdal\b|\bdhal\b|masala|korma|tikka/.test(s)) t.push('curry');
  if (/\bstew|\bestufad|\bguisad|\bchili\b|\bchilli con|tagine|casserole|caçarola/.test(s)) t.push('stew');
  if (/stir[- ]?fr|\bwok\b|\bsaltead/.test(s)) t.push('stir-fry');
  if (/\bgrill|\bgrelh|barbecue|\bbbq\b|churrasco/.test(s)) t.push('grill');
  if (/\boven\b|\bbake[ds]?\b|\broast|\bforno\b|\bassad|traybake|sheet pan/.test(s)) t.push('oven');
  if (/one[- ]pot|one[- ]pan|numa só panela/.test(s)) t.push('one-pot');
  return t;
}

/** Check a draft against the rules and work out the recipe it becomes. */
export function checkDraft(t: Table, d: Draft): Checked {
  const items = d.items.filter((it) => it.text.trim());
  const parsed: Parsed[] = items.map((it) => {
    const p = parseLine(t, it.text);
    if (it.food && t.food[it.food]) return { ...p, food: it.food, name: t.food[it.food].aliases[0] ?? t.food[it.food].en[0] };
    return p;
  });
  const textOf = (name: string) => items[parsed.findIndex((p) => p.name === name)]?.text.trim() || name;
  const steps = d.steps.map((s) => s.trim()).filter(Boolean);
  // the potato rule reads the method in English: Portuguese frying words and potatoes are glossed, and "batatas fritas" in the list counts
  const friedItems = items.filter((it) => /\bbatatas? fritas\b|\bfrench fries\b|\bchips\b/i.test(it.text)).map(() => 'fried potatoes.');
  const method = [...steps, ...friedItems].join(' ').replace(PT_FRY, (w) => (/^salte/i.test(w) ? 'sauté' : 'fry')).replace(/\bbatatas?\b/gi, 'potatoes');
  const v = judge({ category: d.notMeal ? 'Dessert' : 'Main', ingredients: parsed.map((p) => ({ name: p.name, measure: p.measure })), instructions: method });
  // foods of the table the rules allow (light cheeses, soy cream…) are not swapped "into themselves"
  const allowed = new Set(parsed.filter((p) => p.food && !breaksRules(t.food[p.food]) && !(t.food[p.food].kind || []).includes('potato')).map((p) => p.name));
  v.swaps = v.swaps.filter((s) => s.rule === 'potato' || !allowed.has(s.from));
  v.drop = v.drop.filter((x) => !allowed.has((/^(.*?):/.exec(x.why) || [])[1] ?? '\u0000'));
  if (parsed.some((p) => p.food && t.food[p.food].protein)) v.drop = v.drop.filter((x) => !/^no protein/.test(x.why));
  if (d.time > MAX_MINUTES) v.drop.push({ rule: 'time', why: `takes ${d.time} min` });

  const lines: LineCheck[] = parsed.map((p, i) => {
    const hasSwap = v.swaps.some((s) => s.from === p.name);
    if (!p.food && !hasSwap) return { text: items[i].text.trim(), parsed: p, line: null, counted: false, fromSrc: !!items[i].srcN, why: 'no-food' as const };
    const l = makeLineIn(t, p.name, p.measure, v, undefined, p.food, true);
    if ('error' in l) return { text: items[i].text.trim(), parsed: p, line: null, counted: false, fromSrc: !!items[i].srcN, why: /no weight/.test(l.error) ? ('no-weight' as const) : ('no-food' as const) };
    const fname = t.food[l.f].en[0];
    for (const k of p.prep) if (!(l.prep || []).includes(k) && !(k === 'chopped' && l.prep?.some((x) => /chopped/.test(x))) && k !== 'skinless' && k !== 'boneless' && !fname.includes(k)) l.prep = [...(l.prep || []), k];
    // "2 cans, drained" already says drained; "grated light cheese" is already grated
    if (l.prep) l.prep = l.prep.filter((x) => !(l.cans && x === 'drained') && !fname.includes(x));
    if (l.prep && !l.prep.length) delete l.prep;
    // "2 cups cooked rice": the table counts dry grains and pulses, so the cooked weight is turned back into dry
    if (l.prep?.includes('cooked') && COOKED[l.f]) l.g = Math.round((l.g / COOKED[l.f]) * 10) / 10;
    return { text: items[i].text.trim(), parsed: p, line: l, counted: true, fromSrc: false };
  });
  const real = lines.filter((x) => x.line).map((x) => x.line!);
  for (const l of real) {
    const fd = t.food[l.f];
    if (breaksRules(fd)) v.drop.push({ rule: (fd.kind || []).some((k) => /meat|stock/.test(k)) ? 'protein' : (fd.kind || []).some((k) => /rice|pasta|noodle/.test(k)) ? 'white-carbs' : 'dairy', why: `${l.name}: ${fd.en[0]}` });
  }
  v.ok = v.drop.length === 0;

  const reasons: Reason[] = v.drop.map((x) => (x.rule === 'time' ? { rule: 'time' as const, key: Ph('Takes {0} min: your rules say {1} min or less'), vars: [String(d.time), String(MAX_MINUTES)] } : /^.*?: (?!dairy|pastry|sweet|filled|red meat|meat)/.test(x.why) ? { rule: x.rule, key: Ph('{0} is against your food rules'), vars: [textOf(x.why.split(':')[0])] } : reasonOf(x, textOf)));
  const nameEn = d.name.en.trim();
  const namePt = d.name.pt.trim();
  if (!nameEn && !namePt) reasons.push({ rule: 'form', key: Ph('Give it a name'), vars: [] });
  if (!real.length) reasons.push({ rule: 'form', key: Ph('Add at least one ingredient the table knows'), vars: [] });
  if (!(d.serves >= 1)) reasons.push({ rule: 'form', key: Ph('Servings: 1 or more'), vars: [] });

  // nutrition: our table, plus the source's own numbers for the lines the table doesn't know
  const serves = Math.max(1, d.serves || 1);
  const extra: Nutr = { kcal: 0, p: 0, f: 0, c: 0, fib: 0, sat: 0 };
  let anyExtra = false;
  items.forEach((it, i) => {
    if (lines[i].counted || !it.srcN) return;
    anyExtra = true;
    for (const k of Object.keys(extra) as (keyof Nutr)[]) extra[k] += it.srcN[k] ?? 0;
  });
  const mac = macrosIn(t, real, serves, anyExtra ? extra : undefined);
  const { kcalCalc: _k, ...m } = mac;
  const protein = proteinsIn(t, real, serves);
  const swaps = swapsIn(t, v, real).map((s) => (t.food[s.from] || s.from === 'fried-potato' ? s : { ...s, from: textOf(s.from) }));

  // the recipe as the library holds it
  const id = d.id ?? (d.src === 'spoon' && d.ref ? `sp-${d.ref}` : nid());
  const en = nameEn || enName(t, namePt);
  const pt = namePt || ptName(t, nameEn);
  const foods: Record<string, FoodName> = {};
  for (const l of real) foods[l.f] = nameOf(t.food[l.f]);
  for (const s of swaps) for (const k of [s.from, s.to]) if (t.food[k]) foods[k] = nameOf(t.food[k]);
  const ing: Ing[] = lines.map((x, i) => (x.line ? stripLine(x.line) : { f: `x-${id}-${i}`, q: null, u: 'taste', g: 0, raw: x.text }));
  const all = `${en} ${pt} ${steps.join(' ')}`;
  const fishy = real.some((l) => ['salmon', 'mackerel', 'sardines', 'pilchards', 'mackerel-canned', 'horse-mackerel'].includes(l.f));
  const spicy = real.some((l) => /chilli|cayenne|jalapeno|curry-paste|harissa|cajun/.test(l.f));
  const tags = [...new Set([...(d.time <= 25 ? ['quick'] : []), ...methodTags(all), ...(fishy ? ['omega-3'] : []), ...(spicy ? ['spicy'] : []), ...(m.fib >= 10 ? ['high-fibre'] : []), ...d.tags.filter((x) => (USER_TAGS as readonly string[]).includes(x))])];
  const stepsTx = { en: steps, pt: steps };
  const notes = d.notes?.trim();
  const recipe: LibRecipe = {
    id,
    src: d.src,
    ...(d.ref ? { ref: d.ref } : {}),
    name: { en, pt },
    ...(d.desc && (d.desc.en || d.desc.pt) ? { desc: { en: d.desc.en || d.desc.pt, pt: d.desc.pt || d.desc.en } } : {}),
    serves,
    time: d.time,
    ...(d.wait?.trim() ? { timeText: { en: `${d.time} min + ${d.wait.trim()}`, pt: `${d.time} min + ${d.wait.trim()}` } } : {}),
    protein,
    cuisine: d.cuisine || 'world',
    meal: d.meal.length ? d.meal : ['lunch', 'dinner'],
    tags,
    m,
    ing,
    steps: stepsTx,
    stepsLang: d.stepsLang,
    ...(notes ? { notes: { en: notes, pt: notes } } : {}),
    swaps,
    ...(d.img ? { img: d.img } : {}),
    ...(d.credit || d.link ? { photo: { by: d.credit || hostOf(d.link || ''), url: d.link || '' } } : {}),
    ...(d.srcM ? { srcM: d.srcM } : {}),
    ...(lines.some((x) => !x.counted && !x.fromSrc) ? { uncounted: lines.filter((x) => !x.counted && !x.fromSrc).map((x) => x.text) } : {}),
    ...(d.link ? { link: d.link } : {}),
  };
  return { ok: v.ok && !reasons.some((r) => r.rule === 'form'), verdict: v, reasons, lines, m, protein, swaps, recipe, foods };
}

function stripLine(l: Line): Ing {
  const { name: _n, measure: _m, ...rest } = l;
  return rest;
}
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** A blank form. */
export function emptyDraft(lang: Lang): Draft {
  return { src: 'own', name: { en: '', pt: '' }, serves: 2, time: 30, meal: ['lunch', 'dinner'], cuisine: 'portuguese', tags: [], items: [], steps: [], stepsLang: lang };
}
/** The language a text was written in (for a method or a name read from a page). */
export const langOf = (s: string): Lang => (looksPt(s) ? 'pt' : 'en');
export { glossEn };
