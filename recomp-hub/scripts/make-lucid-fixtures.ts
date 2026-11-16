// Builds tests/fixtures/lucidfield-sync.json: the LucidField Gist file exactly as LucidField makes it.
// Every value comes from LucidField's own pages (tests/lucidfield/*.html run in jsdom, with clicks
// and typing as a person would): Notebook (a note ticked), Navios (a ship renamed), the Recomp log
// (weights, waist, walks and workouts on several days) and the plan's shopping list (4 ticks).
// Then LucidField's own www/shared/sync.js connects to a mock GitHub and uploads them.
// Run once when a format changes; the file is committed and used by scripts/recomp.test.ts.
//   node --experimental-strip-types --no-warnings scripts/make-lucid-fixtures.ts

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { click, device, MockGitHub, page, type } from './lucidfield.ts';

const out = join(dirname(fileURLToPath(import.meta.url)), '../tests/fixtures');
const values: Record<string, string> = {};

// Notebook: tick the first note
{
  const p = await page('notebook.html', {}, 300);
  p.window.document.querySelector<HTMLElement>('[data-act="tick"]')!.dispatchEvent(new p.window.MouseEvent('click', { bubbles: true }));
  values['bruno-notebook-v2'] = p.storage()['bruno-notebook-v2'];
  p.close();
}
// Navios: rename the first ship (with Portuguese accents)
{
  const p = await page('navios.html', {}, 200);
  const i = p.window.document.querySelector<HTMLInputElement>('input[aria-label="Ship name"]')!;
  i.value = 'Navio-Escola Sagres — chegada às 07:30';
  i.dispatchEvent(new p.window.Event('input', { bubbles: true }));
  values['navios-para-fotografar:data'] = p.storage()['navios-para-fotografar:data'];
  p.close();
}
// Recomp log: today and the 5 days before it
{
  const p = await page('recomp.html', {}, 100);
  const days = [
    { w: '108.4', waist: '112', walk: ['Zone 2 walk', '90', '7.2', '118'], work: ['Session A · Hinge & Push', '50', '16 kg swings'] },
    { w: '108.9', walk: ['After-meal walk', '15', '', ''] },
    { w: '109.1', work: ['Session B · Pull & Legs', '45', ''] },
    { w: '109,4', walk: ['Hill session (4×4)', '70', '', '132'] },
    { walk: ['Zone 2 walk', '120', '9.5', ''] },
    { w: '109.8', waist: '113.5', work: ['Mobility', '', 'hips, "tight" after nights'] },
  ];
  for (const [i, d] of days.entries()) {
    if (i) click(p, 'prevDay');
    if (d.w) type(p, 'weight', d.w);
    if (d.waist) type(p, 'waist', d.waist);
    if (d.walk) {
      click(p, 'walkOpen');
      (p.$('walkType') as unknown as HTMLSelectElement).value = d.walk[0];
      type(p, 'walkMin', d.walk[1], 'input');
      type(p, 'walkKm', d.walk[2], 'input');
      type(p, 'walkHr', d.walk[3], 'input');
      click(p, 'walkSave');
    }
    if (d.work) {
      click(p, 'workOpen');
      (p.$('workType') as unknown as HTMLSelectElement).value = d.work[0];
      type(p, 'workMin', d.work[1], 'input');
      type(p, 'workNote', d.work[2], 'input');
      click(p, 'workSave');
    }
  }
  type(p, 'targetW', '91');
  values['recomp-log-v1'] = p.storage()['recomp-log-v1'];
  p.close();
}
// Plan v7 shopping list: tick four items
{
  const p = await page('recomp-plan.html', {}, 100);
  const boxes = p.window.document.querySelectorAll<HTMLInputElement>('#shopList input[type=checkbox]');
  for (const i of [0, 3, 9, 57]) {
    boxes[i].checked = true;
    boxes[i].dispatchEvent(new p.window.Event('change', { bubbles: true }));
  }
  values['recomp7-shop'] = p.storage()['recomp7-shop'];
  p.close();
}

// LucidField's own sync uploads them to a new "LucidField sync" Gist
const gh = new MockGitHub();
const lf = device(gh, values);
await lf.connect('ghp_fixture', 'POCO');
const [g] = [...gh.gists.values()];
const file = gh.current(g.id)['lucidfield-sync.json'];
const doc = JSON.parse(file);
for (const k of Object.keys(values)) if (doc.keys[k]?.value !== values[k]) throw new Error(`sync.js did not upload ${k}`);
writeFileSync(join(out, 'lucidfield-sync.json'), file);
writeFileSync(join(out, 'lucidfield-values.json'), JSON.stringify(values, null, 1));
console.log('LucidField fixtures written:', Object.keys(doc.keys).join(', '));
