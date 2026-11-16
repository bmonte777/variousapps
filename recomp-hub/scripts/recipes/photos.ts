// Step 3 of the recipe library pipeline (online, refresh workflow only): each TheMealDB recipe in
// the library gets a small photo in public/meals/img/<id>.jpg — at most 25 KB, square, up to 360 px — so the
// app works offline and stays light. Photos already there are kept. Needs `sharp` (the workflow
// installs it just for this step; it is not one of the app's dependencies).
// Usage: node --experimental-strip-types scripts/recipes/photos.ts

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const OUT = join(root, 'public', 'meals', 'img');
const MAX = 25 * 1024;
mkdirSync(OUT, { recursive: true });
const UA = 'RecompHub/1.0 (personal recipe library build; https://github.com/bmonte777/variousapps)';

const { default: sharp } = await import('sharp');
const lib = JSON.parse(readFileSync(join(root, 'src/modules/meals/data/recipes.json'), 'utf8'));
const meals = new Map<string, { thumb: string }>(JSON.parse(readFileSync(join(here, 'cache/mealdb.json'), 'utf8')).meals.map((m: { id: string; thumb: string }) => [m.id, m]));
let ok = 0;
const fail: string[] = [];
for (const r of lib.recipes.filter((x: { src: string }) => x.src === 'mealdb')) {
  const out = join(OUT, `${r.ref}.jpg`);
  if (existsSync(out) && statSync(out).size <= MAX && statSync(out).size > 2000) {
    ok++;
    continue;
  }
  const thumb = meals.get(r.ref)?.thumb;
  if (!thumb) {
    fail.push(`${r.ref}: no photo in TheMealDB`);
    continue;
  }
  try {
    let buf: Buffer | null = null;
    for (const url of [`${thumb}/medium`, thumb]) {
      const res = await fetch(url, { headers: { 'User-Agent': UA } });
      if (res.ok) {
        buf = Buffer.from(await res.arrayBuffer());
        break;
      }
    }
    if (!buf) throw new Error('download failed');
    let small: Buffer | null = null;
    for (const [w, q] of [[360, 70], [360, 60], [320, 56], [280, 50], [240, 45]] as const) {
      small = await sharp(buf).resize({ width: w, height: w, fit: 'cover' }).jpeg({ quality: q, mozjpeg: true }).toBuffer();
      if (small.length <= MAX) break;
    }
    if (!small || small.length > MAX) throw new Error('still over 25 KB');
    writeFileSync(out, small);
    ok++;
  } catch (e) {
    fail.push(`${r.ref}: ${(e as Error).message}`);
  }
  await new Promise((s) => setTimeout(s, 200));
}
console.log(`recipe photos: ${ok} ok`);
if (fail.length) console.log('missing (the app shows the module colour instead):\n' + fail.join('\n'));
