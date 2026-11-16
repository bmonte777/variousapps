// Steep's tea database and its numbers, as Steep's own app.js works them out.
// The data is Steep's file itself (tea/web/teas.json), so the hub always has the same 94 teas,
// doses, temperatures and steep times as the standalone app. Every function here is a copy of the
// one in tea/web/app.js with the same name; the tests run both side by side for every tea and every
// cup size. `lang` only changes the words (and the decimal comma), never the numbers.

import raw from '../../../../../tea/web/teas.json' with { type: 'json' };
import { PT_CATEGORIES, PT_DOSE, PT_ORIGINS, PT_TEAS } from '../../../i18n/pt-tea.ts';

export type Lang = 'en' | 'pt';

export interface TeaPhoto {
  asset: string;
  author: string;
  download: string;
  file: string;
  license: string;
  publicDomain: boolean;
  source: string;
}

export interface Tea {
  id: string;
  name: string;
  aka: string;
  category: string;
  origin: string;
  grams: number;
  tsp: number;
  tempC: [number, number];
  steepSec: [number, number];
  resteeps: number;
  notes: string;
  cupMl: number;
  photo: TeaPhoto | null;
  liquor: [string, string];
  benefits: string;
}

export interface TeaData {
  version: number;
  cupMlDefault: number;
  categories: string[];
  teas: Tea[];
}

export const DATA = raw as unknown as TeaData;
export const TEAS: Tea[] = DATA.teas;
export const CATS: string[] = DATA.categories;
export const FAV_CHIP = '★ Favourites';
export const ALL_CHIP = 'All';

/** app.js CUPS, RESTEEP_ADD, DOSE_HINT */
export const CUPS = [150, 200, 250, 300, 350, 500];
export const RESTEEP_ADD: Record<string, number> = { Green: 15, White: 30, Yellow: 20, Oolong: 30, Black: 60, 'Dark & Pu-erh': 30, Herbal: 60 };
export const DOSE_HINT: Record<string, string> = { chrysanthemum: '5–6 flowers', ginger: '4–5 thin slices', butterflypea: '8–10 flowers' };

/** Herbals are caffeine-free, except the two caffeinated leaves Steep files as herbal. */
const CAFFEINATED_HERBALS = new Set(['yerbamate', 'guayusa']);
export const caffeineFree = (t: Tea) => t.category === 'Herbal' && !CAFFEINATED_HERBALS.has(t.id);

export const teaById = (id: string) => TEAS.find((t) => t.id === id);

// ---------------------------------------------------------------- words in the chosen language
export const teaName = (t: Tea, lang: Lang) => (lang === 'pt' ? PT_TEAS[t.id]?.name ?? t.name : t.name);
export const teaAka = (t: Tea, lang: Lang) => (lang === 'pt' ? PT_TEAS[t.id]?.aka ?? t.aka : t.aka);
export const teaNotes = (t: Tea, lang: Lang) => (lang === 'pt' ? PT_TEAS[t.id]?.notes ?? t.notes : t.notes);
export const teaBenefits = (t: Tea, lang: Lang) => (lang === 'pt' ? PT_TEAS[t.id]?.benefits ?? t.benefits : t.benefits);
export const catName = (c: string, lang: Lang) => (lang === 'pt' ? PT_CATEGORIES[c] ?? c : c);
export const originName = (o: string, lang: Lang) => (lang === 'pt' ? PT_ORIGINS[o] ?? o : o);

/** The line under the name on the detail screen (app.js: aka · category · origin). */
export function akaLine(t: Tea, lang: Lang): string {
  const aka = teaAka(t, lang);
  const parts = [aka && aka !== teaName(t, lang) ? aka : '', catName(t.category, lang), t.origin !== t.category ? originName(t.origin, lang) : ''];
  return parts.filter(Boolean).join(' · ');
}

// ---------------------------------------------------------------- formatting (app.js)
export const mmss = (s: number) => {
  s = Math.max(0, Math.round(s));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};
export function timeRange([a, b]: [number, number]): string {
  if (a % 60 === 0 && b % 60 === 0 && a >= 120) return a === b ? `${a / 60} min` : `${a / 60}–${b / 60} min`;
  return a === b ? mmss(a) : `${mmss(a)}–${mmss(b)}`;
}
export const tempRange = ([a, b]: [number, number]) => (a === b ? `${a}°` : `${a}–${b}°`);
export const cupFor = (t: Tea, cup: number) => (t.cupMl !== 250 ? t.cupMl : cup);
export function grams(t: Tea, cup: number): number {
  const g = t.cupMl !== 250 ? t.grams : (t.grams * cup) / 250;
  return Math.round(g * 2) / 2;
}
const FR: Record<string, string> = { '0.25': '¼', '0.5': '½', '0.75': '¾' };
/** "≈ ½ tsp" — the teaspoon text without the words (shared by both languages). */
function tspAmount(t: Tea, cup: number): string {
  let v = t.cupMl !== 250 ? t.tsp : (t.tsp * cup) / 250;
  v = Math.round(v * 4) / 4;
  const w = Math.floor(v);
  const f = +(v - w).toFixed(2);
  return (w ? String(w) : '') + (FR[String(f)] || '') || '¼';
}
export function tsp(t: Tea, cup: number, lang: Lang = 'en'): string {
  const hint = DOSE_HINT[t.id];
  if (hint) return lang === 'pt' ? PT_DOSE[hint] ?? hint : hint;
  if (!t.tsp) return '';
  return lang === 'pt' ? `≈ ${tspAmount(t, cup)} c. chá` : `≈ ${tspAmount(t, cup)} tsp`;
}
export const fmtG = (g: number, lang: Lang = 'en') => {
  const s = Number.isInteger(g) ? String(g) : g.toFixed(1);
  return (lang === 'pt' ? s.replace('.', ',') : s) + ' g';
};
export const defaultSteep = (t: Tea) => Math.round((t.steepSec[0] + t.steepSec[1]) / 2 / 15) * 15;
export const liquorStyle = (t: Tea) => `--lq:${t.liquor[0]};--lq2:${t.liquor[1]}`;
/** The seal on the Chashitsu detail (app.js): the tea's own CJK name, or 茶. */
export function sealText(t: Tea): string {
  const m = t.aka && /[぀-鿿]/.test(t.aka) ? t.aka.match(/[぀-鿿]+/) : null;
  return (m ? m[0] : '茶').slice(0, 4);
}
/** Where the temperature window sits on the 40–100 °C bar (app.js openDetail). */
export function thermo(t: Tea): { left: number; width: number } {
  const lo = 40;
  const hi = 100;
  const pct = (x: number) => ((x - lo) / (hi - lo)) * 100;
  return { left: pct(t.tempC[0]), width: Math.max(pct(t.tempC[1]) - pct(t.tempC[0]), 1.5) };
}

// ---------------------------------------------------------------- list (app.js visible / renderChips)
export type SortKey = 'type' | 'name' | 'temp' | 'time';
export const SORTS: [SortKey, string][] = [
  ['type', 'By type'],
  ['name', 'Name A–Z'],
  ['temp', 'Coolest water first'],
  ['time', 'Shortest steep first'],
];

/** The type chips: All, ★ Favourites (when there are any), then each category, with counts. */
export function chips(favs: string[]): { id: string; n: number }[] {
  const items = [ALL_CHIP, ...(favs.length ? [FAV_CHIP] : []), ...CATS];
  return items.map((c) => ({ id: c, n: c === ALL_CHIP ? TEAS.length : c === FAV_CHIP ? favs.length : TEAS.filter((t) => t.category === c).length }));
}

/** The text a search looks in: Steep's own fields in English; the Portuguese ones (plus the name
 *  as Steep has it) in Portuguese, so both "verde" and "Sencha" find their teas. */
export function haystack(t: Tea, lang: Lang): string {
  if (lang !== 'pt') return [t.name, t.aka, t.origin, t.category, t.notes, t.benefits].join(' ').toLowerCase();
  return [teaName(t, 'pt'), t.name, teaAka(t, 'pt'), originName(t.origin, 'pt'), catName(t.category, 'pt'), teaNotes(t, 'pt'), teaBenefits(t, 'pt')].join(' ').toLowerCase();
}

export function visible(o: { filter: string; query: string; sort: string; favs: string[]; lang?: Lang }): Tea[] {
  const lang = o.lang ?? 'en';
  const filter = o.filter === FAV_CHIP && !o.favs.length ? ALL_CHIP : o.filter;
  let r = TEAS.filter((t) => filter === ALL_CHIP || (filter === FAV_CHIP ? o.favs.includes(t.id) : t.category === filter));
  const q = o.query.trim().toLowerCase();
  if (q) r = r.filter((t) => haystack(t, lang).includes(q));
  const name = (t: Tea) => teaName(t, lang);
  const by: Record<SortKey, (a: Tea, b: Tea) => number> = {
    name: (a, b) => name(a).localeCompare(name(b)),
    temp: (a, b) => a.tempC[0] - b.tempC[0] || name(a).localeCompare(name(b)),
    time: (a, b) => a.steepSec[0] - b.steepSec[0] || name(a).localeCompare(name(b)),
    type: (a, b) => CATS.indexOf(a.category) - CATS.indexOf(b.category),
  };
  return r.slice().sort(by[o.sort as SortKey] || by.type);
}

/** Group headings appear only for "By type" with no search and no filter (app.js renderList). */
export const showGroups = (o: { filter: string; query: string; sort: string }) => o.sort === 'type' && !o.query.trim() && o.filter === ALL_CHIP;
