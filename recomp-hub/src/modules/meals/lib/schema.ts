// Paste a recipe link: most recipe sites describe their recipe for search engines as schema.org
// Recipe data (JSON-LD). This reads it from the page — name, servings, times, ingredients, method,
// cuisine, photo, the page's own nutrition — and turns it into a draft for the Add recipe form,
// where the rules check runs live. The page is fetched on the device; nothing else is sent anywhere.
// Pure code: the tests run it on saved pages.

import type { Draft } from './draft.ts';
import { hostOf } from './draft.ts';
import { looksPt } from './parse.ts';
import { SPOON_CUISINE } from './spoon.ts';
import type { MealSlot } from './types.ts';

export interface PageRecipe {
  name: string;
  desc: string;
  serves: number | null;
  /** minutes, start to plate */
  time: number | null;
  ingredients: string[];
  steps: string[];
  cuisine: string;
  category: string;
  image: string;
  by: string;
  nutrition: { kcal?: number; p?: number; c?: number; f?: number; fib?: number; sat?: number } | null;
}

type J = Record<string, unknown>;
const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', frac12: '½', frac14: '¼', frac34: '¾', deg: '°', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', hellip: '…', eacute: 'é', egrave: 'è', aacute: 'á', agrave: 'à', atilde: 'ã', otilde: 'õ', ccedil: 'ç', iacute: 'í', oacute: 'ó', uacute: 'ú', ecirc: 'ê', ocirc: 'ô', acirc: 'â' };
export function decode(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+\d*);/gi, (m, n) => ENT[n.toLowerCase()] ?? m)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
const str = (v: unknown): string => (typeof v === 'string' ? decode(v) : typeof v === 'number' ? String(v) : Array.isArray(v) ? str(v[0]) : v && typeof v === 'object' && 'name' in v ? str((v as J).name) : '');
const isRecipe = (o: J) => {
  const t = o['@type'];
  return t === 'Recipe' || (Array.isArray(t) && t.includes('Recipe'));
};

/** ISO 8601 durations: "PT45M", "PT1H10M", "P0DT0H30M" → minutes. */
export function minutes(iso: unknown): number | null {
  if (typeof iso !== 'string') return null;
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+)S)?)?$/i.exec(iso.trim());
  if (!m) return null;
  const v = Number(m[1] || 0) * 1440 + Number(m[2] || 0) * 60 + Number(m[3] || 0) + Math.round(Number(m[4] || 0) / 60);
  return v || null;
}
/** recipeYield: "4", "4 servings", ["4", "4 servings"], "Serves 4-6" → 4. */
export function servingsOf(v: unknown): number | null {
  const s = Array.isArray(v) ? v.map(String).join(' ') : String(v ?? '');
  const m = /(\d+)/.exec(s);
  return m ? Math.max(1, Math.min(24, Number(m[1]))) : null;
}
function stepsOf(v: unknown): string[] {
  if (!v) return [];
  if (typeof v === 'string') return decode(v).split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ0-9])/).map((s) => s.trim()).filter(Boolean);
  if (Array.isArray(v)) return v.flatMap(stepsOf);
  if (typeof v === 'object') {
    const o = v as J;
    if (o.itemListElement) return stepsOf(o.itemListElement); // HowToSection
    if (o.text) return [str(o.text)].filter(Boolean);
    if (o.name) return [str(o.name)].filter(Boolean);
  }
  return [];
}
function imageOf(v: unknown): string {
  if (!v) return '';
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return imageOf(v[0]);
  if (typeof v === 'object') return str((v as J).url) || str((v as J)['@id']);
  return '';
}
const grams = (v: unknown) => {
  const m = /([\d.,]+)/.exec(str(v));
  return m ? Math.round(Number(m[1].replace(',', '.')) * 10) / 10 : undefined;
};

/** Every JSON-LD object on the page, @graph and arrays opened up. */
function objects(html: string): J[] {
  const out: J[] = [];
  const walk = (x: unknown) => {
    if (Array.isArray(x)) x.forEach(walk);
    else if (x && typeof x === 'object') {
      const o = x as J;
      out.push(o);
      if (o['@graph']) walk(o['@graph']);
      if (o.mainEntity) walk(o.mainEntity);
    }
  };
  for (const m of html.matchAll(/<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    const raw = m[1].trim().replace(/^<!\[CDATA\[|\]\]>$/g, '');
    try {
      walk(JSON.parse(raw));
    } catch {
      // some pages put control characters or trailing commas in it
      try {
        walk(JSON.parse(raw.replace(/[\u0000-\u001f]+/g, ' ').replace(/,\s*([}\]])/g, '$1')));
      } catch {
        /* not readable */
      }
    }
  }
  return out;
}

/** The schema.org Recipe on a page (null when there is none). */
export function findRecipe(html: string): PageRecipe | null {
  const all = objects(html);
  const r = all.find(isRecipe);
  if (!r) return null;
  const ings = (Array.isArray(r.recipeIngredient) ? r.recipeIngredient : Array.isArray(r.ingredients) ? r.ingredients : []).map(str).filter(Boolean);
  const time = minutes(r.totalTime) ?? ((minutes(r.prepTime) ?? 0) + (minutes(r.cookTime) ?? 0) || null);
  const n = r.nutrition && typeof r.nutrition === 'object' ? (r.nutrition as J) : null;
  const site = all.find((o) => o['@type'] === 'WebSite' || o['@type'] === 'Organization');
  return {
    name: str(r.name),
    desc: str(r.description),
    serves: servingsOf(r.recipeYield),
    time,
    ingredients: ings,
    steps: stepsOf(r.recipeInstructions),
    cuisine: str(r.recipeCuisine),
    category: Array.isArray(r.recipeCategory) ? r.recipeCategory.map(str).join(', ') : str(r.recipeCategory),
    image: imageOf(r.image),
    by: str(r.publisher) || str(site?.name) || str(r.author),
    nutrition: n ? { kcal: grams(n.calories), p: grams(n.proteinContent), c: grams(n.carbohydrateContent), f: grams(n.fatContent), fib: grams(n.fiberContent), sat: grams(n.saturatedFatContent) } : null,
  };
}

const CUISINE_PT: Record<string, string> = { portuguesa: 'portuguese', espanhola: 'spanish', italiana: 'italian', francesa: 'french', grega: 'greek', indiana: 'indian', tailandesa: 'thai', mexicana: 'mexican', chinesa: 'chinese', japonesa: 'japanese', marroquina: 'north-african', mediterranica: 'greek', mediterrânica: 'greek', brasileira: 'brazilian', britanica: 'british', britânica: 'british' };
/** A page's recipe → the Add recipe form, ready for the rules check. */
export function pageDraft(p: PageRecipe, url: string): Draft {
  const cat = `${p.category} ${p.name}`.toLowerCase();
  const meal: MealSlot[] = [];
  if (/breakfast|brunch|pequeno[- ]almo/.test(cat)) meal.push('breakfast');
  if (/snack|lanche|starter|entrada|appetizer/.test(cat)) meal.push('snack');
  if (!meal.length || /main|dinner|lunch|prato|jantar|almo[cç]o|soup|sopa|salad|salada/.test(cat)) meal.push('lunch', 'dinner');
  const c = p.cuisine.toLowerCase().split(/[,;]/)[0].trim();
  const cuisine = SPOON_CUISINE[c] ?? CUISINE_PT[c] ?? 'world';
  const pt = looksPt(`${p.name} ${p.steps.slice(0, 2).join(' ')}`);
  const nm = p.nutrition && p.nutrition.kcal ? Object.fromEntries(Object.entries({ kcal: p.nutrition.kcal, p: p.nutrition.p, c: p.nutrition.c != null && p.nutrition.fib != null ? Math.max(0, p.nutrition.c - p.nutrition.fib) : p.nutrition.c, f: p.nutrition.f, fib: p.nutrition.fib, sat: p.nutrition.sat }).filter(([, v]) => v != null)) : null;
  return {
    src: 'own',
    name: pt ? { en: '', pt: p.name } : { en: p.name, pt: '' },
    ...(p.desc ? { desc: pt ? { en: '', pt: p.desc } : { en: p.desc, pt: '' } } : {}),
    serves: p.serves ?? 2,
    time: p.time ?? 30,
    meal: [...new Set(meal)],
    cuisine,
    tags: [],
    items: p.ingredients.map((text) => ({ text })),
    steps: p.steps,
    stepsLang: pt ? 'pt' : 'en',
    ...(p.image ? { img: p.image } : {}),
    link: url,
    credit: p.by || hostOf(url),
    ...(nm ? { srcM: nm } : {}),
    ...(/dessert|sobremesa|doce|cake|bolo|drink|bebida|cocktail/.test(cat) && !/main|prato/.test(cat) ? { notMeal: true } : {}),
  };
}
