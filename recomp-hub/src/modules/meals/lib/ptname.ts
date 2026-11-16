// A recipe's name in the other language, worked out on the device (no translation service): the
// foods come from the ingredient table's own English and Portuguese names, the cooking words from
// a small glossary, and the Portuguese word order puts the dish first ("Chicken Curry" → "Caril
// de frango", "Grilled Salmon with Lemon" → "Salmão grelhado com limão"). Words it does not know
// stay as they are; the name can always be edited. Pure code: the tests run it.

import type { Table } from './foodtable.ts';
import { matchFood, norm } from './parse.ts';

type G = 'm' | 'f';
/** Dish words: Portuguese [singular, plural], gender. */
const DISH: Record<string, [string, string, G]> = {
  salad: ['salada', 'saladas', 'f'], soup: ['sopa', 'sopas', 'f'], stew: ['estufado', 'estufados', 'm'], curry: ['caril', 'caris', 'm'], chili: ['chili', 'chilis', 'm'], chilli: ['chili', 'chilis', 'm'],
  bowl: ['taça', 'taças', 'f'], bowls: ['taça', 'taças', 'f'], omelette: ['omelete', 'omeletes', 'f'], omelet: ['omelete', 'omeletes', 'f'], frittata: ['fritada', 'fritadas', 'f'], tortilla: ['tortilha', 'tortilhas', 'f'],
  skewers: ['espetada', 'espetadas', 'f'], kebabs: ['espetada', 'espetadas', 'f'], kebab: ['espetada', 'espetadas', 'f'], burgers: ['hambúrguer', 'hambúrgueres', 'm'], burger: ['hambúrguer', 'hambúrgueres', 'm'],
  patties: ['hambúrguer', 'hambúrgueres', 'm'], cakes: ['pastel', 'pastéis', 'm'], fritters: ['pataniscas', 'pataniscas', 'f'], tacos: ['taco', 'tacos', 'm'], wraps: ['wrap', 'wraps', 'm'], wrap: ['wrap', 'wraps', 'm'],
  traybake: ['tabuleiro no forno', 'tabuleiros no forno', 'm'], 'sheet pan': ['tabuleiro no forno', 'tabuleiros no forno', 'm'], casserole: ['caçarola', 'caçarolas', 'f'], 'stir fry': ['salteado', 'salteados', 'm'],
  'stir-fry': ['salteado', 'salteados', 'm'], skillet: ['frigideira', 'frigideiras', 'f'], tagine: ['tajine', 'tajines', 'f'], paella: ['paelha', 'paelhas', 'f'], risotto: ['risoto', 'risotos', 'm'], pilaf: ['pilaf', 'pilafs', 'm'],
  hash: ['salteado', 'salteados', 'm'], bake: ['gratinado', 'gratinados', 'm'], gratin: ['gratinado', 'gratinados', 'm'], chowder: ['sopa cremosa', 'sopas cremosas', 'f'], broth: ['caldo', 'caldos', 'm'], dal: ['dal', 'dals', 'm'],
  dhal: ['dal', 'dals', 'm'], hummus: ['húmus', 'húmus', 'm'], 'meatballs': ['almôndegas', 'almôndegas', 'f'], porridge: ['papas', 'papas', 'f'], 'overnight oats': ['aveia de véspera', 'aveia de véspera', 'f'],
  muffins: ['muffins', 'muffins', 'm'], 'egg muffins': ['muffins de ovo', 'muffins de ovo', 'm'], pasta: ['massa', 'massas', 'f'], noodles: ['noodles', 'noodles', 'm'], rice: ['arroz', 'arroz', 'm'],
  shakshuka: ['shakshuka', 'shakshukas', 'f'], quiche: ['quiche', 'quiches', 'f'], toast: ['tosta', 'tostas', 'f'], sandwich: ['sanduíche', 'sanduíches', 'f'], pie: ['empadão', 'empadões', 'm'], bites: ['bolinhos', 'bolinhos', 'm'], pancakes: ['panquecas', 'panquecas', 'f'], scramble: ['ovos mexidos', 'ovos mexidos', 'm'], 'fried rice': ['arroz salteado', 'arroz salteado', 'm'], 'lettuce wraps': ['wraps de alface', 'wraps de alface', 'm'],
};
/** Adjectives: Portuguese [m. sing., f. sing., m. pl., f. pl.] or one form. */
const ADJ: Record<string, string | [string, string, string, string]> = {
  grilled: ['grelhado', 'grelhada', 'grelhados', 'grelhadas'], roasted: ['assado', 'assada', 'assados', 'assadas'], roast: ['assado', 'assada', 'assados', 'assadas'], baked: 'no forno', 'oven baked': 'no forno',
  'pan fried': ['salteado', 'salteada', 'salteados', 'salteadas'], 'pan seared': ['selado', 'selada', 'selados', 'seladas'], seared: ['selado', 'selada', 'selados', 'seladas'], poached: ['escalfado', 'escalfada', 'escalfados', 'escalfadas'],
  steamed: 'ao vapor', braised: ['estufado', 'estufada', 'estufados', 'estufadas'], stuffed: ['recheado', 'recheada', 'recheados', 'recheadas'], spicy: 'picante', spiced: ['especiado', 'especiada', 'especiados', 'especiadas'],
  easy: ['fácil', 'fácil', 'fáceis', 'fáceis'], quick: ['rápido', 'rápida', 'rápidos', 'rápidas'], healthy: ['saudável', 'saudável', 'saudáveis', 'saudáveis'], light: 'light', creamy: ['cremoso', 'cremosa', 'cremosos', 'cremosas'],
  smoked: ['fumado', 'fumada', 'fumados', 'fumadas'], 'slow roasted': ['assado lentamente', 'assada lentamente', 'assados lentamente', 'assadas lentamente'], 'slow cooked': ['cozinhado lentamente', 'cozinhada lentamente', 'cozinhados lentamente', 'cozinhadas lentamente'],
  crispy: ['estaladiço', 'estaladiça', 'estaladiços', 'estaladiças'], smoky: ['fumado', 'fumada', 'fumados', 'fumadas'], 'one pot': 'numa só panela', 'one-pot': 'numa só panela', 'slow cooker': 'em lume brando',
  mediterranean: ['mediterrânico', 'mediterrânica', 'mediterrânicos', 'mediterrânicas'], greek: ['à grega', 'à grega', 'à grega', 'à grega'], thai: ['tailandês', 'tailandesa', 'tailandeses', 'tailandesas'], indian: ['indiano', 'indiana', 'indianos', 'indianas'],
  mexican: ['mexicano', 'mexicana', 'mexicanos', 'mexicanas'], moroccan: ['marroquino', 'marroquina', 'marroquinos', 'marroquinas'], spanish: ['espanhol', 'espanhola', 'espanhóis', 'espanholas'], italian: ['italiano', 'italiana', 'italianos', 'italianas'],
  portuguese: ['à portuguesa', 'à portuguesa', 'à portuguesa', 'à portuguesa'], asian: ['asiático', 'asiática', 'asiáticos', 'asiáticas'], cajun: 'cajun', 'lemon garlic': 'com limão e alho', 'garlic lemon': 'com alho e limão', 'honey garlic': 'com mel e alho',
};
const JOIN: Record<string, string> = { with: 'com', and: 'e', '&': 'e', in: 'em', on: 'sobre', over: 'sobre', 'served with': 'com', plus: 'e' };

function adjPt(a: string | [string, string, string, string], g: G, pl: boolean): string {
  return typeof a === 'string' ? a : a[(g === 'f' ? 1 : 0) + (pl ? 2 : 0)];
}
/** How a food reads in a dish name, where the table's name is longer. */
const SHORT_PT: Record<string, string> = { prawns: 'camarão', 'tuna-canned': 'atum', 'turkey-breast': 'peru', 'turkey-mince': 'peru picado', 'chicken-thigh': 'frango', chicken: 'frango', 'chicken-breast': 'frango', 'red-lentils': 'lentilhas vermelhas', 'lentils-dry': 'lentilhas', 'lentils-cooked': 'lentilhas', 'salt-cod': 'bacalhau', cod: 'bacalhau', 'white-fish': 'peixe', 'egg-whites': 'claras', 'mackerel-canned': 'cavala', pilchards: 'sardinhas', 'sea-bass-whole': 'robalo', 'tomato-canned': 'tomate', 'courgette-noodles': 'courgette' };
const SHORT_EN: Record<string, string> = { prawns: 'prawn', 'tuna-canned': 'tuna', 'turkey-mince': 'turkey', 'chicken-thigh': 'chicken', chicken: 'chicken', 'chicken-breast': 'chicken', 'red-lentils': 'red lentil', 'lentils-dry': 'lentil', 'lentils-cooked': 'lentil', chickpeas: 'chickpea', 'salt-cod': 'salt cod', 'white-fish': 'fish', 'egg-whites': 'egg white', 'kidney-beans': 'kidney bean', 'black-beans': 'black bean', 'white-beans': 'white bean' };
/** The table's Portuguese name without "fillet of", "cooked", the bracket and the comma part ("salmão", "grão-de-bico"). */
function shortPt(name: string): string {
  return name
    .replace(/\s*\(.*\)\s*/g, ' ')
    .replace(/,.*$/, '')
    .replace(/^(?:filetes? de|postas? de)\s+/, '')
    .replace(/\s+(?:cozid[oa]s?|congelad[oa]s?|frescos?|frescas?|crus?|descascad[oa]s?|ao natural|em lata|sec[oa]s?)\b/g, '')
    .trim();
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** One part of a name ("Grilled Salmon", "Lemon", "Chickpea Curry") in Portuguese. */
function partPt(t: Table, part: string): string {
  let s = ` ${norm(part)} `;
  const adjs: (string | [string, string, string, string])[] = [];
  for (const k of Object.keys(ADJ).sort((a, b) => b.length - a.length)) {
    if (s.includes(` ${k} `)) {
      adjs.push(ADJ[k]);
      s = s.replace(` ${k} `, ' ');
    }
  }
  let dish: [string, string, G] | null = null;
  for (const k of Object.keys(DISH).sort((a, b) => b.length - a.length)) {
    if (s.includes(` ${k} `)) {
      dish = DISH[k];
      s = s.replace(` ${k} `, ' ');
      break;
    }
  }
  const foods: { pt: string; g: G; pl: boolean }[] = [];
  for (let guard = 0; guard < 4; guard++) {
    const hit = matchFood(t, s, false);
    if (!hit) break;
    const fd = t.food[hit.key];
    const pl = /s$/.test(hit.name) && fd.en[1] !== fd.en[0] && norm(fd.en[1]).endsWith(hit.name);
    foods.push({ pt: SHORT_PT[fd.key] ?? shortPt(pl ? fd.pt[1] : fd.pt[0]), g: fd.g, pl });
    s = ' ' + (s.slice(0, hit.at) + ' ' + s.slice(hit.end)).trim() + ' ';
  }
  const rest = s.trim();
  const foodText = foods.map((f) => f.pt).join(' e ');
  let out: string;
  if (dish) {
    out = dish[0] + (foodText ? ` de ${foodText}` : '');
    if (adjs.length) out += ' ' + adjs.map((a) => adjPt(a, dish![2], false)).join(' ');
  } else if (foods.length) {
    const head = foods[0];
    out = foodText + (adjs.length ? ' ' + adjs.map((a) => adjPt(a, head.g, head.pl)).join(' ') : '');
  } else {
    out = adjs.map((a) => adjPt(a, 'm', false)).join(' ');
  }
  if (rest) out = `${out} ${rest}`.trim();
  return out;
}

/** An English recipe name in Portuguese (best effort; editable). */
export function ptName(t: Table, en: string): string {
  const words = en.replace(/\s+/g, ' ').trim();
  if (!words) return '';
  const parts = words.split(/\s+(with|and|&|in|on|over|served with|plus)\s+|\s*,\s*/i).filter((p) => p != null && p !== '');
  // "Chickpea & spinach curry": foods joined before the dish are the dish's foods
  const hasDish = (p: string) => Object.keys(DISH).some((k) => ` ${norm(p)} `.includes(` ${k} `));
  for (let i = parts.length - 2; i > 0; i--) {
    if (/^(?:and|&)$/i.test(parts[i]) && !hasDish(parts[i - 1]) && hasDish(parts[i + 1]) && !JOIN[parts[i - 1].toLowerCase()]) parts.splice(i - 1, 3, `${parts[i - 1]} ${parts[i + 1]}`);
  }
  const out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (p == null || p === '') continue;
    const j = JOIN[p.toLowerCase()];
    if (j) out.push(j);
    else out.push(partPt(t, p));
  }
  return cap(out.join(' ').replace(/\s+/g, ' ').replace(/ e e /g, ' e ').trim());
}

const SMALL = new Set(['and', 'with', 'in', 'on', 'of', 'a', 'the']);
const titleCase = (s: string) => s.split(' ').map((w, i) => (i && SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
const BACK: [string, string][] = (() => {
  const back: [string, string][] = [];
  for (const [en, v] of Object.entries(DISH)) back.push([norm(v[0]), en], [norm(v[1]), en]);
  for (const [en, v] of Object.entries(ADJ)) for (const f of typeof v === 'string' ? [v] : v) back.push([norm(f), en]);
  return back.sort((a, b) => b[0].length - a[0].length);
})();
function partEn(t: Table, part: string): string {
  let s = ` ${norm(part)} `;
  const adj: string[] = [];
  let dish = '';
  for (const [p, en] of BACK) {
    if (!s.includes(` ${p} `)) continue;
    if (DISH[en] && !dish) dish = en;
    else if (ADJ[en] && !adj.includes(en)) adj.push(en);
    s = s.replace(` ${p} `, ' ');
  }
  const foods: { at: number; en: string }[] = [];
  for (let guard = 0; guard < 4; guard++) {
    const hit = matchFood(t, s, true);
    if (!hit) break;
    const fd = t.food[hit.key];
    const en = SHORT_EN[fd.key] ?? fd.en[0].replace(/\s*\(.*\)/, '').replace(/,.*$/, '').replace(/ fillets?$/, '').replace(/^(?:cooked|dried|soaked|canned|fresh|frozen|raw) /, '');
    foods.push({ at: hit.at + foods.length * 1000, en });
    s = ' ' + (s.slice(0, hit.at) + ' ' + s.slice(hit.end)).trim() + ' ';
  }
  const rest = s.replace(/\b(?:de|do|da|dos|das|a|o|ao|a|as|os)\b/g, ' ').replace(/\s+/g, ' ').trim();
  return [...adj, foods.map((f) => f.en).join(' and '), dish, rest].filter(Boolean).join(' ');
}
/** A Portuguese recipe name in English (best effort; editable): the foods by the table's names, the cooking words back. */
export function enName(t: Table, pt: string): string {
  const words = pt.replace(/\s+/g, ' ').trim();
  if (!words) return '';
  const parts = words.split(/\s+(com|e|em|sobre)\s+|\s*,\s*/i);
  const J: Record<string, string> = { com: 'with', e: 'and', em: 'in', sobre: 'on' };
  const out: string[] = [];
  for (const p of parts) {
    if (p == null || p === '') continue;
    const j = J[p.toLowerCase()];
    out.push(j ?? partEn(t, p));
  }
  return titleCase(out.join(' ').replace(/\s+/g, ' ').trim()) || pt;
}
