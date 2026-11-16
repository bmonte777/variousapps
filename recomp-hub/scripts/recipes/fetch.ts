// Step 1 of the recipe library pipeline (online, refresh workflow only — the app build never runs
// this). Downloads the three sources into scripts/recipes/cache/, which the workflow commits, so
// build.ts and the tests work offline from that snapshot:
//   mealdb.json  : every TheMealDB meal (free test key "1"), with its ingredients and measures
//   usda-sr.json : USDA FoodData Central SR Legacy (bulk CSV download, no key): per 100 g kcal,
//                  protein, fat, carbs, fibre, saturated fat, sugars, plus the household portions
//                  (1 cup, 1 large…) with their gram weights
//   off.json     : Open Food Facts (no key): the median per 100 g of the Portuguese products in
//                  off-queries.ts, with the products used
// Usage: node --experimental-strip-types scripts/recipes/fetch.ts [mealdb] [usda] [off]

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OFF_QUERIES } from './off-queries.ts';

const here = dirname(fileURLToPath(import.meta.url));
const CACHE = join(here, 'cache');
mkdirSync(CACHE, { recursive: true });
const UA = 'RecompHub/1.0 (personal recipe library build; https://github.com/bmonte777/variousapps)';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const only = process.argv.slice(2);
const want = (k: string) => !only.length || only.includes(k);

async function get(url: string, tries = 4): Promise<Response> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA }, redirect: 'follow' });
      if (r.status === 429 || r.status >= 500) throw new Error('HTTP ' + r.status);
      return r;
    } catch (e) {
      last = e;
      await sleep(2000 * (i + 1));
    }
  }
  throw new Error(`${url}: ${last}`);
}
async function json<T>(url: string): Promise<T> {
  const r = await get(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return (await r.json()) as T;
}
const write = (name: string, data: unknown) => writeFileSync(join(CACHE, name), JSON.stringify(data) + '\n');

// ---------------------------------------------------------------- TheMealDB
type RawMeal = Record<string, string | null>;
export interface MealDbMeal {
  id: string;
  name: string;
  category: string;
  area: string;
  instructions: string;
  thumb: string;
  tags: string[];
  source: string;
  youtube: string;
  ingredients: { name: string; measure: string }[];
}
function slimMeal(m: RawMeal): MealDbMeal {
  const ingredients: { name: string; measure: string }[] = [];
  for (let i = 1; i <= 20; i++) {
    const name = (m['strIngredient' + i] || '').trim();
    if (name) ingredients.push({ name, measure: (m['strMeasure' + i] || '').trim() });
  }
  return {
    id: String(m.idMeal),
    name: (m.strMeal || '').trim(),
    category: (m.strCategory || '').trim(),
    area: (m.strArea || '').trim(),
    instructions: (m.strInstructions || '').replace(/\r\n/g, '\n').trim(),
    thumb: (m.strMealThumb || '').trim(),
    tags: (m.strTags || '').split(',').map((t) => t.trim()).filter(Boolean),
    source: (m.strSource || '').trim(),
    youtube: (m.strYoutube || '').trim(),
    ingredients,
  };
}
async function mealdb() {
  const API = 'https://www.themealdb.com/api/json/v1/1/';
  const byId = new Map<string, MealDbMeal>();
  for (const ch of 'abcdefghijklmnopqrstuvwxyz0123456789') {
    const r = await json<{ meals: RawMeal[] | null }>(`${API}search.php?f=${ch}`);
    for (const m of r.meals || []) byId.set(String(m.idMeal), slimMeal(m));
    await sleep(250);
  }
  // cross-check with the category lists: anything the letter search missed is looked up by id
  const cats = (await json<{ meals: { strCategory: string }[] }>(`${API}list.php?c=list`)).meals.map((c) => c.strCategory);
  const areas = (await json<{ meals: { strArea: string }[] }>(`${API}list.php?a=list`)).meals.map((a) => a.strArea);
  let looked = 0;
  for (const c of cats) {
    const r = await json<{ meals: { idMeal: string }[] | null }>(`${API}filter.php?c=${encodeURIComponent(c)}`);
    for (const m of r.meals || []) {
      if (byId.has(String(m.idMeal))) continue;
      const one = await json<{ meals: RawMeal[] | null }>(`${API}lookup.php?i=${m.idMeal}`);
      if (one.meals?.[0]) byId.set(String(m.idMeal), slimMeal(one.meals[0]));
      looked++;
      await sleep(250);
    }
    await sleep(250);
  }
  const meals = [...byId.values()].sort((a, b) => Number(a.id) - Number(b.id));
  write('mealdb.json', { fetched: new Date().toISOString(), source: 'https://www.themealdb.com/api.php (free test key 1)', categories: cats, areas, meals });
  console.log(`TheMealDB: ${meals.length} meals (${looked} found only through the category lists), ${cats.length} categories, ${areas.length} areas`);
}

// ---------------------------------------------------------------- USDA FoodData Central (SR Legacy)
/** A tiny CSV reader (quoted fields, doubled quotes, commas and newlines inside quotes). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let f = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          f += '"';
          i++;
        } else q = false;
      } else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      row.push(f);
      f = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(f);
      rows.push(row);
      row = [];
      f = '';
    } else f += c;
  }
  if (f || row.length) {
    row.push(f);
    rows.push(row);
  }
  return rows;
}
function table(dir: string, name: string): Record<string, string>[] {
  const p = join(dir, name);
  if (!existsSync(p)) return [];
  const [head, ...rows] = parseCsv(readFileSync(p, 'utf8'));
  return rows.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}
const NUTRIENTS: Record<string, string> = {
  '1008': 'kcal', '2047': 'kcalAtw', '2048': 'kcalAtwS', '1003': 'p', '1004': 'f', '1005': 'c', '1079': 'fib', '1258': 'sat', '2000': 'sug',
};
async function usdaZip(candidates: string[]): Promise<string | null> {
  for (const url of candidates) {
    try {
      const r = await get(url, 2);
      if (!r.ok) continue;
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length < 100000) continue;
      const dir = mkdtempSync(join(tmpdir(), 'fdc-'));
      writeFileSync(join(dir, 'x.zip'), buf);
      execFileSync('unzip', ['-o', '-j', '-q', join(dir, 'x.zip'), '-d', dir]);
      console.log(`USDA: ${url} (${(buf.length / 1e6).toFixed(1)} MB)`);
      return dir;
    } catch (e) {
      console.log(`USDA: ${url} failed (${(e as Error).message})`);
    }
  }
  return null;
}
async function usdaLinks(kind: string): Promise<string[]> {
  // the download page lists the current file names; fall back to the known ones
  try {
    const html = await (await get('https://fdc.nal.usda.gov/download-datasets', 2)).text();
    const re = new RegExp(`(?:https://fdc\\.nal\\.usda\\.gov)?/?fdc-datasets/FoodData_Central_${kind}_food_csv_[\\w-]+\\.zip`, 'g');
    return [...new Set(html.match(re) || [])].map((u) => (u.startsWith('http') ? u : 'https://fdc.nal.usda.gov/' + u.replace(/^\//, '')));
  } catch {
    return [];
  }
}
async function usda() {
  const sr = await usdaZip([
    ...(await usdaLinks('sr_legacy')),
    'https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip',
    'https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_%202019-04-02.zip',
  ]);
  if (!sr) throw new Error('USDA SR Legacy download failed');
  const out: Record<string, unknown[]> = {};
  const add = (dir: string, dataType: string) => {
    const foods = table(dir, 'food.csv').filter((f) => !dataType || f.data_type === dataType);
    const ndb = new Map(table(dir, 'sr_legacy_food.csv').map((r) => [r.fdc_id, r.NDB_number]));
    const ids = new Set(foods.map((f) => f.fdc_id));
    const nut = new Map<string, Record<string, number>>();
    for (const r of table(dir, 'food_nutrient.csv')) {
      const k = NUTRIENTS[r.nutrient_id];
      if (!k || !ids.has(r.fdc_id)) continue;
      const o = nut.get(r.fdc_id) || {};
      o[k] = Number(r.amount);
      nut.set(r.fdc_id, o);
    }
    const units = new Map(table(dir, 'measure_unit.csv').map((u) => [u.id, u.name]));
    const portions = new Map<string, [number, string, number][]>();
    for (const r of table(dir, 'food_portion.csv')) {
      if (!ids.has(r.fdc_id)) continue;
      const unit = units.get(r.measure_unit_id);
      const label = [unit && unit !== 'undetermined' ? unit : '', r.modifier || r.portion_description || ''].filter(Boolean).join(' ').trim();
      const a = portions.get(r.fdc_id) || [];
      a.push([Number(r.amount) || 1, label, Number(r.gram_weight)]);
      portions.set(r.fdc_id, a);
    }
    for (const f of foods) {
      const n = nut.get(f.fdc_id) || {};
      const kcal = n.kcal ?? n.kcalAtwS ?? n.kcalAtw;
      if (kcal == null) continue;
      const r1 = (x: number | undefined) => (x == null ? null : Math.round(x * 100) / 100);
      out[f.fdc_id] = [ndb.get(f.fdc_id) || '', f.description, r1(kcal), r1(n.p), r1(n.f), r1(n.c), r1(n.fib), r1(n.sat), r1(n.sug), portions.get(f.fdc_id) || [], dataType || 'sr_legacy_food'];
    }
    return foods.length;
  };
  const nSr = add(sr, '');
  let nFf = 0;
  const ff = await usdaZip(await usdaLinks('foundation'));
  if (ff) nFf = add(ff, 'foundation_food');
  write('usda-sr.json', {
    fetched: new Date().toISOString(),
    source: 'USDA FoodData Central, SR Legacy (and Foundation Foods when available) bulk CSV downloads — https://fdc.nal.usda.gov/download-datasets',
    columns: ['ndb', 'description', 'kcal', 'protein', 'fat', 'carbs', 'fibre', 'satFat', 'sugars', 'portions [amount, label, grams]', 'dataType'],
    per: '100 g',
    foods: out,
  });
  console.log(`USDA: ${Object.keys(out).length} foods with energy (SR Legacy ${nSr}, Foundation ${nFf})`);
}

// ---------------------------------------------------------------- Open Food Facts
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null;
};
async function off() {
  const res: Record<string, unknown> = {};
  for (const q of OFF_QUERIES) {
    const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q.q)}&search_simple=1&action=process&json=1&page_size=60${q.world ? '' : '&tagtype_0=countries&tag_contains_0=contains&tag_0=portugal'}&fields=code,product_name,brands,nutriments`;
    for (let attempt = 0; attempt < 2; attempt++) try {
      const r = await json<{ products: { code: string; product_name?: string; brands?: string; nutriments?: Record<string, number> }[] }>(url);
      const must = q.must ? new RegExp(q.must, 'i') : null;
      const not = q.not ? new RegExp(q.not, 'i') : null;
      const ok = (r.products || []).filter((p) => {
        const n = p.nutriments || {};
        const name = p.product_name || '';
        return name && (!must || must.test(name)) && !(not && not.test(name)) && n['energy-kcal_100g'] != null && n.proteins_100g != null && n.fat_100g != null && n.carbohydrates_100g != null;
      });
      const col = (k: string) => median(ok.map((p) => Number(p.nutriments![k])).filter((x) => Number.isFinite(x)));
      res[q.key] = {
        q: q.q,
        n: ok.length,
        kcal: col('energy-kcal_100g'), p: col('proteins_100g'), f: col('fat_100g'), c: col('carbohydrates_100g'), fib: col('fiber_100g'), sat: col('saturated-fat_100g'), sug: col('sugars_100g'),
        products: ok.slice(0, 8).map((p) => [p.code, `${p.product_name}${p.brands ? ' (' + p.brands.split(',')[0] + ')' : ''}`]),
      };
      console.log(`Open Food Facts: ${q.key} — ${ok.length} products`);
      if (ok.length) break;
      await sleep(7000);
    } catch (e) {
      res[q.key] = { q: q.q, n: 0, error: (e as Error).message };
      console.log(`Open Food Facts: ${q.key} failed (${(e as Error).message})`);
    }
    await sleep(7000); // OFF asks for at most 10 searches a minute
  }
  // keep the last good result for a search that failed this time
  try {
    const prev = JSON.parse(readFileSync(join(CACHE, 'off.json'), 'utf8')).results || {};
    for (const [k, v] of Object.entries(res)) if (!(v as { n: number }).n && prev[k]?.n) res[k] = prev[k];
  } catch {
    /* first run */
  }
  write('off.json', { fetched: new Date().toISOString(), source: 'Open Food Facts search, products sold in Portugal — https://world.openfoodfacts.org', per: '100 g (median of the products found)', results: res });
}

if (want('mealdb')) await mealdb();
if (want('usda')) await usda();
if (want('off')) await off();
console.log('cache:', readdirSync(CACHE).join(', '));
