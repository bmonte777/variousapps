// The plan's data in the chosen language, and the little markup its strings use.
//   [r1|text]  → a link to a recipe or section   {text} → a Portuguese product name (bold)
//   ^          → "lasts 2–4 wk"

import { PT_MENU, PT_RECIPES, PT_SHOP } from '../../../i18n/pt-recomp';
import { settings } from '../../../lib/settings.svelte';
import { L } from '../../../lib/tr.svelte';
import { MENU, RECIPES, SHOP, type MenuDay, type Recipe, type ShopGroup } from './plandata';

export const isPt = () => settings.lang === 'pt';
export const locale = () => (settings.lang === 'pt' ? 'pt-PT' : 'en-GB');

export function recipe(r: Recipe): Recipe {
  const p = isPt() ? PT_RECIPES[r.id] : undefined;
  return p ? { ...r, ...p } : r;
}
export const recipes = (): Recipe[] => RECIPES.map(recipe);

export function menuDay(d: MenuDay): MenuDay {
  const p = isPt() ? PT_MENU[d.id] : undefined;
  if (!p) return d;
  return { ...d, day: p.day, theme: p.theme, meals: d.meals.map((m, i) => ({ ...m, name: p.meals[i].name, desc: p.meals[i].desc })) };
}
export const menu = (): MenuDay[] => MENU.map(menuDay);

export function shop(): ShopGroup[] {
  return isPt() ? SHOP.map((g, i) => ({ title: PT_SHOP[i].title, items: PT_SHOP[i].items })) : SHOP;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Plan markup → safe HTML. */
export function markup(s: string): string {
  return esc(s)
    .replace(/\[([\w-]+)\|([^\]]+)\]/g, (_, id, t) => `<a href="#${id}">${t}</a>`)
    .replace(/\{([^}]+)\}/g, '<b class="pt">$1</b>')
    .replace(/\^/g, `<span class="pill">${esc(L('lasts 2–4 wk'))}</span>`);
}
/** Plan markup → plain text. */
export function plain(s: string): string {
  return s.replace(/\[[\w-]+\|([^\]]+)\]/g, '$1').replace(/[{}]/g, '').replace(/\s*\^/g, '');
}

export function n(x: number, digits = 0): string {
  return x.toLocaleString(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
/** "~600 kcal · 38 g P · 48 g C · 24 g F" */
export function mealMacro(m: { kcal: number; p: number; c: number; f: number }): string {
  return L('~{0} kcal · {1} g P · {2} g C · {3} g F', n(m.kcal), m.p, m.c, m.f);
}
/** "~2,520 kcal · 190 g P · 60 g fibre · 18 g sat fat" */
export function dayMacro(d: MenuDay): string {
  return L('~{0} kcal · {1} g P · {2} g fibre · {3} g sat fat', n(d.kcal), d.p, d.fib, d.sat);
}
