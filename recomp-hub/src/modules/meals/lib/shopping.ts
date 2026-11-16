// The week's shopping list: every ingredient of the week's meals added up, in the plan's own
// groups. Library recipes add their structured lines exactly (scaled to the portions eaten); Plan v7
// recipes add their own lines (blocks.ts › V7_LINES), and so do the plan's plates (snacks, late
// boxes, extras, sides; a share of hummus, frittata or soup adds that share of the recipe).
//
// The ticks: recomp7-shop holds ticks for the plan's fixed 58 items only (key = item number, synced
// with LucidField), so a food that is one of those items ticks that item — the same tick Recomp ›
// Shopping and LucidField show. Every other food keeps its tick on this device, per week. Nothing
// here changes LucidField or the sync format. Pure code: the tests run it.

import { BLOCKS, PLAN_FOODS, SOUP_ID, V7_LINES, type Item } from './blocks.ts';
import type { WeekOut } from './generator.ts';
import { ingText } from './qty.ts';
import type { DUnit, FoodName, Lang, Library, LibRecipe } from './types.ts';

/**
 * Foods that are one of Plan v7's 58 shopping items (item number = the tick's key in recomp7-shop,
 * counted across the groups as recomp-plan.html counts them).
 */
export const FOOD_ITEM: Record<string, number> = {
  sardines: 0, mackerel: 1, 'mackerel-whole': 1, salmon: 2, 'salt-cod': 3, 'horse-mackerel': 4, octopus: 5, 'tuna-canned': 6, 'mackerel-canned': 7, pilchards: 7,
  'chicken-thigh': 8, chicken: 8, 'chicken-breast': 9, 'turkey-breast': 10, 'turkey-mince': 11, egg: 12, 'egg-yolk': 12, 'egg-whites': 13,
  'cottage-cheese': 14, 'queijo-fresco-light': 15, 'fromage-frais': 15, 'soy-drink': 16, 'soy-yoghurt': 17, edamame: 18,
  chickpeas: 19, 'kidney-beans': 20, 'black-beans': 20, 'black-eyed-beans': 21, 'red-lentils': 22, potato: 23, 'sweet-potato': 24, oats: 25, 'brown-rice': 26, 'rye-bread': 27,
  courgette: 28, 'courgette-noodles': 28, squash: 29, cauliflower: 29, carrot: 30, leek: 30, onion: 31, 'red-onion': 31, garlic: 31, spinach: 32,
  'red-pepper': 33, 'yellow-pepper': 33, 'green-pepper': 33, 'mixed-peppers': 33, tomato: 34, 'cherry-tomato': 34, cucumber: 35, lettuce: 35, 'salad-leaves': 35,
  broccoli: 36, grelos: 36, 'green-beans': 36, mushrooms: 37, 'oyster-mushrooms': 37, parsley: 38, coriander: 38, lemon: 38, ginger: 38,
  apple: 39, orange: 40, kiwi: 41, pear: 41, berries: 42, walnuts: 43, almonds: 43, 'pumpkin-seeds': 44, chia: 45, tahini: 46,
  'olive-oil': 48, passata: 49, 'coconut-milk': 49, 'curry-powder': 50, turmeric: 50, cumin: 50, 'smoked-paprika': 50, oregano: 50, cinnamon: 50, 'bay-leaf': 50,
  dijon: 51, 'red-wine-vinegar': 51, salt: 51, cocoa: 51,
};
/** The same thing bought under two names in the library (spiralised courgette is courgette). */
export const SAME_FOOD: Record<string, string> = { 'courgette-noodles': 'courgette' };
/** The plan's groups, in order, with the first item number of each (recomp-plan.html's list). */
export const GROUP_STARTS = [0, 8, 14, 19, 28, 39, 43, 48, 53];
export const groupOf = (item: number) => GROUP_STARTS.filter((s) => s <= item).length - 1;

export interface Contribution {
  f: string;
  q: number | null;
  u: DUnit;
  g: number;
  /** a line of your own or a Discover recipe the food table doesn't know: bought as written */
  raw?: string;
}
export interface ShopFood {
  f: string;
  raw?: string;
  /** what to buy, in one unit (the unit every use shares, or grams) */
  q: number | null;
  u: DUnit;
  g: number;
}
export interface ShopRow {
  /** 'p<item>' for a plan item, the food key otherwise */
  key: string;
  /** the plan's item number (its tick is recomp7-shop[item]); null = kept on this device */
  item: number | null;
  /** the plan's group (0–8), or 9 for the rest */
  group: number;
  foods: ShopFood[];
}

const lineItems = (lines: Contribution[], k: number): Contribution[] => lines.map((l) => ({ ...l, q: l.q == null ? null : l.q * k, g: l.g * k }));

/** Everything one portion of a dish puts in the basket. */
function dishItems(lib: Library, kind: 'recipe' | 'block', id: string, servings: number): Contribution[] {
  if (kind === 'recipe') {
    const r = lib.recipes.find((x) => x.id === id);
    if (!r) return [];
    return recipeItems(r, servings);
  }
  const b = BLOCKS.find((x) => x.id === id);
  if (!b) return [];
  return b.items.flatMap((it) => itemContrib(lib, it, servings));
}
function recipeItems(r: LibRecipe, servings: number): Contribution[] {
  const k = servings / r.serves;
  if (r.ing) return lineItems(r.ing.map((i) => ({ f: i.f, q: i.q, u: i.u, g: i.g, ...(i.raw ? { raw: i.raw } : {}) })), k);
  return lineItems(V7_LINES[r.id] ?? [], k);
}
function itemContrib(lib: Library, it: Item, k: number): Contribution[] {
  if ('rec' in it) {
    const r = lib.recipes.find((x) => x.id === it.rec);
    return r ? recipeItems(r, it.servings * k) : [];
  }
  return [{ f: it.f, q: it.q == null ? null : it.q * k, u: it.u, g: it.g * k }];
}

/** Every contribution of the week (each portion counted once: batch portions are what you eat). */
export function weekItems(w: WeekOut, lib: Library): Contribution[] {
  const out: Contribution[] = [];
  for (const d of w.days) for (const s of d.slots) {
    if (s.main) out.push(...dishItems(lib, s.main.kind, s.main.id, s.main.servings));
    if (s.soup) out.push(...dishItems(lib, 'recipe', SOUP_ID, s.soup.servings));
    if (s.side) out.push(...dishItems(lib, 'block', s.side.id, 1));
    for (const x of s.extras) out.push(...dishItems(lib, 'block', x.id, 1));
  }
  return out;
}

/** Adds up one food's uses: in their shared unit, or in grams when the units differ. */
export function sumFood(f: string, cs: Contribution[]): ShopFood {
  if (cs[0]?.raw) return { f, raw: cs[0].raw, q: null, u: 'taste', g: 0 };
  const real = cs.filter((c) => c.q != null && c.u !== 'taste');
  if (!real.length) return { f, q: null, u: 'taste', g: 0 };
  const units = new Set(real.map((c) => c.u));
  const g = real.reduce((a, c) => a + c.g, 0);
  if (units.size === 1) return { f, q: real.reduce((a, c) => a + c.q!, 0), u: real[0].u, g };
  return { f, q: g, u: 'g', g };
}

export function weekShopping(w: WeekOut, lib: Library): ShopRow[] {
  const byFood = new Map<string, Contribution[]>();
  for (const c of weekItems(w, lib)) {
    if (c.f === 'water') continue;
    const f = SAME_FOOD[c.f] ?? c.f;
    byFood.set(f, [...(byFood.get(f) ?? []), { ...c, f }]);
  }
  const rows = new Map<string, ShopRow>();
  for (const [f, cs] of byFood) {
    const item = FOOD_ITEM[f] ?? null;
    const key = item == null ? f : `p${item}`;
    const row = rows.get(key) ?? { key, item, group: item == null ? 9 : groupOf(item), foods: [] };
    row.foods.push(sumFood(f, cs));
    rows.set(key, row);
  }
  return [...rows.values()].sort((a, b) => a.group - b.group || (a.item ?? 99) - (b.item ?? 99) || (a.key < b.key ? -1 : 1));
}

/** A food's names (the library's, or the plan's own foods). */
export function foodName(lib: Pick<Library, 'foods'>, f: string): FoodName {
  return lib.foods[f] ?? PLAN_FOODS[f] ?? { en: [f, f], pt: [f, f], g: 'm' };
}

/** One food of the list in the language: "480 g de grão-de-bico cozido", "3 garlic cloves", "salt, to taste". */
export function foodLine(lib: Pick<Library, 'foods'>, s: ShopFood, lang: Lang): string {
  return ingText({ f: s.f, q: s.q, u: s.u, g: s.g, ...(s.raw ? { raw: s.raw } : {}) }, foodName(lib, s.f), lang);
}

/** The plan item's product names, from its {…} markup: "{Cebola} 2 kg · {cebola roxa} 2" → "Cebola · cebola roxa". */
export function productNames(itemText: string): string {
  const names = [...itemText.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]);
  return names.join(' · ') || itemText;
}

/** How many rows are ticked: plan items by recomp7-shop, the rest by this device's ticks for the week. */
export function tickedCount(rows: ShopRow[], shop: Record<string, number>, device: Record<string, number>): number {
  return rows.filter((r) => (r.item != null ? !!shop[String(r.item)] : !!device[r.key])).length;
}

/** recomp-plan.html's tick: tick → value[i] = 1, untick → delete value[i]; the whole object is stored. */
export function tickShop(shop: Record<string, number>, item: number, on: boolean): Record<string, number> {
  const next = { ...shop };
  if (on) next[String(item)] = 1;
  else delete next[String(item)];
  return next;
}
