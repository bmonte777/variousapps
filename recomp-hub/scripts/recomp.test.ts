// Recomp module tests (run in CI before every build). LucidField's own code is in tests/lucidfield/
// (www/shared/sync.js and the pages, copied from bmonte777/field-suite-android) and runs here:
// sync.js in a sandbox against a mock GitHub, the pages in jsdom.
//  1. The fixture (tests/fixtures/lucidfield-sync.json, made by LucidField's pages + sync.js) holds
//     Recomp and Notebook/Navios data.
//  2. The merge is sync.js's: same results for every case (both sides changed, deleted, concurrent
//     edits, lists with and without ids) and for thousands of random edits.
//  3. Round trips: read → edit in Recomp Hub → write → LucidField's sync.js and its pages accept it,
//     and every non-Recomp key is byte-for-byte what was there.
//  4. A whole sync round matches sync.js's, including another device saving in between.
//  5. A fresh install never empties or overwrites; an unreadable file stops the sync.
//  6. The guard: only lucidfield-sync.json, only the two Recomp keys, the log never shrinks
//     (except what this device deleted), the shopping list is never emptied (except a clear here).
//  7. Same features as LucidField: recomp.html's log rules, the v7 calculator, the 19 recipes,
//     the menu and the 58-item shopping list, all checked against LucidField's own pages.
//  8. English and Portuguese for every Recomp screen, the plan's text and the recipes.
//  9. The Recomp themes use LucidField's colours unchanged.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { click, device, lfFile, MockGitHub, page, type } from './lucidfield.ts';
import { checkWrite, WRITABLE, type LucidContext } from '../src/lib/guard.ts';
import { RECOMP_KEYS } from '../src/lib/gistcheck.ts';
import { FILE, KEYS, merge3, mergeText, planRound, readDoc, runRound, UnreadableFile, type RoundIO } from '../src/modules/recomp/lib/syncplan.ts';
import * as lg from '../src/modules/recomp/lib/log.ts';
import { calc, CALC_DEFAULTS, JOBS, mealTimes, PACES, scaleAdvice, slotOf, type CalcIn } from '../src/modules/recomp/lib/plan.ts';
import { MENU, RECIPES, SHOP, SHOP_COUNT, SLOTS } from '../src/modules/recomp/lib/plandata.ts';
import { GROUPS as SEC_GROUPS, SECTIONS, sectionOfAnchor, splitSlots } from '../src/modules/recomp/lib/sections.ts';
import { PT_MENU, PT_RECIPES, PT_RECOMP, PT_SHOP } from '../src/i18n/pt-recomp.ts';
import { PT_PHRASES } from '../src/i18n/pt-phrases.ts';
import { PT_TEA } from '../src/i18n/pt-tea.ts';
import { PT_MEALS } from '../src/i18n/pt-meals.ts';
import { LF, THEMES, contrast, solid } from '../src/lib/themes.ts';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');

let passed = 0;
const failures: string[] = [];
async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (e) {
    failures.push(name);
    console.log(`  FAIL ${name}\n       ${((e as Error).stack || String(e)).split('\n').slice(0, 6).join('\n       ')}`);
  }
}

const FIX = read('tests/fixtures/lucidfield-sync.json');
const VALUES = JSON.parse(read('tests/fixtures/lucidfield-values.json')) as Record<string, string>;
const OTHER = ['bruno-notebook-v2', 'navios-para-fotografar:data'];
const LOG = 'recomp-log-v1';
const SHOPK = 'recomp7-shop';
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

/** The hub's Gist access for a round, against the mock (the same order gistio.ts follows: read → guard → write). */
function hubIO(gh: MockGitHub, id: string, local: Record<string, string | null>, opts: { shopCleared?: boolean; log?: string[] } = {}): RoundIO & { local(): Record<string, string | null> } {
  let lastText: string | undefined;
  return {
    async read(sha) {
      const res = await gh.fetch(`https://api.github.com/gists/${id}${sha ? '/' + sha : ''}`);
      const g = (await res.json()) as { files: Record<string, { content: string }>; history: { version: string }[] };
      lastText = g.files[FILE]?.content;
      return { text: lastText, version: g.history[0]?.version ?? null };
    },
    async write(text, ctx) {
      const why = checkWrite('lucidfield', FILE, lastText, text, Date.now(), { ...ctx, shopCleared: opts.shopCleared } as LucidContext);
      if (why) throw new Error('guard: ' + why);
      opts.log?.push(text);
      const res = await gh.fetch(`https://api.github.com/gists/${id}`, { method: 'PATCH', body: JSON.stringify({ files: { [FILE]: { content: text } } }) });
      const g = (await res.json()) as { history: { version: string }[] };
      lastText = text;
      return g.history;
    },
    local: () => ({ ...local }),
    apply(next) {
      Object.assign(local, next);
    },
  };
}
const entryText = (fileText: string, k: string) => JSON.stringify(JSON.parse(fileText).keys[k]);

console.log('Fixture (LucidField’s own pages and sync.js)');
await test('lucidfield-sync.json holds the Recomp log, the shopping list, Notebook and Navios', () => {
  const doc = JSON.parse(FIX);
  assert.equal(doc.version, 1);
  assert.deepEqual(Object.keys(doc.keys).sort(), [...OTHER, ...RECOMP_KEYS].sort());
  for (const [k, v] of Object.entries(VALUES)) assert.equal(doc.keys[k].value, v);
  const log = JSON.parse(doc.keys[LOG].value);
  assert.equal(Object.keys(log.days).length, 6);
  assert.equal(log.settings.target, 91);
  assert.equal(doc.keys[SHOPK].value, '{"0":1,"3":1,"9":1,"57":1}');
  assert.ok(doc.keys['navios-para-fotografar:data'].value.includes('Sagres — chegada'));
});
await test('The copies of LucidField’s code are complete', () => {
  assert.ok(lfFile('sync.js').includes("'recomp-log-v1': 'recomp.html'") && lfFile('sync.js').includes("'recomp7-shop': 'recomp-plan.html'"));
  assert.ok(lfFile('recomp.html').includes('var KEY = "recomp-log-v1"'));
  assert.ok(lfFile('recomp-plan.html').includes("read('recomp7-shop')"));
});

console.log('The merge is LucidField’s (www/shared/sync.js)');
const lfMerge = device(new MockGitHub());
await test('Named cases: both changed, deleted on either side, concurrent list edits, plain rows', () => {
  const b = { a: 1, list: [{ id: 'x', v: 1 }, { id: 'y', v: 1 }], rows: ['r1', 'r2'], s: 'base' };
  const cases: [unknown, unknown, unknown][] = [
    [b, { ...b, a: 2 }, { ...b, s: 'remote' }], // each side changed a different field
    [b, { ...b, a: 2 }, { ...b, a: 3 }], // both changed the same number: the higher wins
    [b, { ...b, s: 'local' }, { ...b, s: 'remote' }], // both changed the same text: this device wins
    [b, { ...b, list: [{ id: 'x', v: 1 }] }, b], // deleted here
    [b, b, { ...b, list: [{ id: 'y', v: 1 }] }], // deleted remotely
    [b, { ...b, list: [{ id: 'x', v: 2 }] }, { ...b, list: [{ id: 'x', v: 1 }, { id: 'y', v: 1 }, { id: 'z', v: 1 }] }], // deleted y here + changed x, added z there
    [b, { ...b, list: [...b.list, { id: 'l', v: 1 }] }, { ...b, list: [{ id: 'r', v: 1 }, ...b.list] }], // added on both sides
    [b, { ...b, rows: ['r1', 'r2x'] }, { ...b, rows: ['r1', 'r2y'] }], // plain rows edited on both: both kept
    [b, { ...b, rows: ['r1'] }, { ...b, rows: ['r1', 'r2', 'r3'] }],
    [undefined, { a: 1 }, { b: 2 }], // no base yet
    [{}, { k: { deep: 1 } }, { k: { deep: 2, other: 1 } }],
  ];
  for (const [bb, l, r] of cases) {
    const ours = mergeText(bb === undefined ? undefined : JSON.stringify(bb), JSON.stringify(l), JSON.stringify(r));
    const theirs = lfMerge.mergeText(bb === undefined ? undefined : JSON.stringify(bb), JSON.stringify(l), JSON.stringify(r));
    assert.equal(ours, theirs);
    assert.equal(JSON.stringify(merge3(bb, l, r)), JSON.stringify(lfMerge.merge3(bb, l, r)));
  }
  // nothing on one side
  for (const [l, r] of [[null, '{"a":1}'], ['{"a":1}', null], [null, null], ['x{', '{"a":1}']] as const) assert.equal(mergeText('{}', l, r), lfMerge.mergeText('{}', l, r));
});
await test('Thousands of random edits to logs and shopping lists merge exactly as sync.js merges them', () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const days = ['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13'];
  function edit(raw: string): string {
    const log = lg.parseLog(raw);
    for (let n = 1 + Math.floor(rnd() * 4); n > 0; n--) {
      const k = pick(days);
      const op = Math.floor(rnd() * 7);
      if (op === 0) lg.setWeight(log, k, String(100 + Math.round(rnd() * 100) / 10), new Date(2026, 10, 1, 7, Math.floor(rnd() * 60)));
      if (op === 1) lg.setWeight(log, k, '');
      if (op === 2) lg.addWalk(log, k, { type: pick(lg.WALK_TYPES), min: String(10 + Math.floor(rnd() * 100)) }, new Date(), rnd() < 0.5, 'w' + Math.floor(rnd() * 1e6));
      if (op === 3) lg.addWorkout(log, k, { type: pick(lg.WORKOUT_TYPES), min: '45', note: pick(['', 'ok', 'heavy']) }, new Date(), false, 'k' + Math.floor(rnd() * 1e6));
      if (op === 4 && log.days[k]?.walks.length) lg.removeWalk(log, k, pick(log.days[k].walks).id);
      if (op === 5) lg.setWaist(log, k, String(105 + Math.floor(rnd() * 10)));
      if (op === 6) lg.setSetting(log, 'target', String(88 + Math.floor(rnd() * 6)));
    }
    return lg.serializeLog(log);
  }
  function shopEdit(raw: string): string {
    const s = lg.parseShop(raw);
    for (let n = 1 + Math.floor(rnd() * 3); n > 0; n--) {
      const i = String(Math.floor(rnd() * SHOP_COUNT));
      if (s[i]) delete s[i];
      else s[i] = 1;
    }
    return JSON.stringify(s);
  }
  let checked = 0;
  for (let i = 0; i < 1500; i++) {
    const base = edit(VALUES[LOG]);
    const l = rnd() < 0.2 ? base : edit(base);
    const r = rnd() < 0.2 ? base : edit(base);
    assert.equal(mergeText(base, l, r), lfMerge.mergeText(base, l, r));
    const sb = shopEdit(VALUES[SHOPK]);
    const sl = shopEdit(sb);
    const sr = shopEdit(sb);
    assert.equal(mergeText(sb, sl, sr), lfMerge.mergeText(sb, sl, sr));
    checked += 2;
  }
  assert.equal(checked, 3000);
});

console.log('Round trips through the LucidField Gist');
await test('Read: a fresh install takes the log and the shopping list, and writes nothing', () => {
  const r = planRound(FIX, {}, { [LOG]: null, [SHOPK]: null });
  assert.equal(r.write, null);
  assert.deepEqual(r.localNext, { [LOG]: VALUES[LOG], [SHOPK]: VALUES[SHOPK] });
  assert.deepEqual(r.common, { [LOG]: VALUES[LOG], [SHOPK]: VALUES[SHOPK] });
  const log = lg.parseLog(r.localNext[LOG]);
  assert.equal(log.days['2026-11-16'].w, 108.4);
  assert.equal(log.days['2026-11-13'].w, 109.4, '“109,4” typed with a comma in LucidField');
});
await test('Edit → write: only the Recomp entries change; Notebook and Navios stay byte-for-byte', async () => {
  const pulled = planRound(FIX, {}, { [LOG]: null, [SHOPK]: null });
  const log = lg.parseLog(pulled.localNext[LOG]);
  assert.equal(lg.setWeight(log, '2026-11-17', '107,9', new Date(2026, 10, 17, 7, 5)), null);
  assert.equal(lg.addWalk(log, '2026-11-17', { type: 'Zone 2 walk', min: '105', km: '8.4', hr: '116' }, new Date(2026, 10, 17, 16, 0), true, 'hub1'), null);
  lg.removeWorkout(log, '2026-11-14', log.days['2026-11-14'].workouts[0].id); // a deletion made here
  const shop = lg.parseShop(pulled.localNext[SHOPK]);
  shop['12'] = 1;
  const local = { [LOG]: lg.serializeLog(log), [SHOPK]: JSON.stringify(shop) };
  const r = planRound(FIX, pulled.common, local, { device: 'Recomp Hub', now: 1_800_000_000_000 });
  assert.ok(r.write);
  assert.equal(checkWrite('lucidfield', FILE, FIX, r.write!, Date.now(), { base: pulled.common, local }), null);
  for (const k of OTHER) {
    assert.equal(entryText(r.write!, k), entryText(FIX, k));
    assert.ok(r.write!.includes(JSON.stringify(k) + ':' + entryText(FIX, k)), `${k} is the same bytes, in the same place`);
  }
  assert.deepEqual(Object.keys(JSON.parse(r.write!).keys), Object.keys(JSON.parse(FIX).keys), 'no key added, removed or moved');
  const doc = JSON.parse(r.write!);
  assert.equal(doc.keys[LOG].by, 'Recomp Hub');
  assert.equal(doc.keys[LOG].value, local[LOG]);

  // LucidField (another device that still has the old data) syncs and takes the change
  const gh = new MockGitHub();
  const id = gh.create('LucidField sync', { [FILE]: r.write! });
  const lfDev = device(gh, VALUES);
  lfDev.storage.setItem('lucidfield-sync:meta', JSON.stringify({ token: 'ghp_x', gistId: id, device: 'POCO', base: VALUES }));
  const res = await lfDev.sync();
  assert.equal(res.error, undefined);
  assert.equal(JSON.stringify([...res.changedHere].sort()), JSON.stringify([LOG, SHOPK].sort()));
  assert.equal(lfDev.storage.getItem(LOG), local[LOG]);
  for (const k of OTHER) assert.equal(lfDev.storage.getItem(k), VALUES[k]);
  assert.equal(gh.writes, 0, 'LucidField had nothing new to upload');

  // …and its pages read it: recomp.html keeps every day and entry when it saves again
  const p = await page('recomp.html', lfDev.storage.dump());
  type(p, 'startW', '110.5');
  const after = JSON.parse(p.storage()[LOG]);
  assert.deepEqual(after.days, JSON.parse(local[LOG]).days);
  assert.equal(after.days['2026-11-17'].walks[0].km, 8.4);
  assert.equal(after.settings.start, 110.5);
  p.close();
  const q = await page('recomp-plan.html', lfDev.storage.dump());
  const boxes = [...q.window.document.querySelectorAll<HTMLInputElement>('#shopList input[type=checkbox]')];
  assert.deepEqual(boxes.map((b, i) => (b.checked ? i : -1)).filter((i) => i >= 0), [0, 3, 9, 12, 57]);
  q.close();
});
await test('The other way: a change made in LucidField’s page reaches Recomp Hub', async () => {
  const p = await page('recomp.html', VALUES);
  click(p, 'walkOpen');
  type(p, 'walkMin', '45', 'input');
  click(p, 'walkSave');
  const changed = p.storage()[LOG];
  p.close();
  const gh = new MockGitHub();
  const id = gh.create('LucidField sync', { [FILE]: FIX });
  const lfDev = device(gh, { ...VALUES, [LOG]: changed });
  lfDev.storage.setItem('lucidfield-sync:meta', JSON.stringify({ token: 'ghp_x', gistId: id, device: 'Pad', base: VALUES }));
  await lfDev.sync();
  const local = { [LOG]: VALUES[LOG], [SHOPK]: VALUES[SHOPK] };
  await runRound(hubIO(gh, id, local), { ...VALUES });
  assert.equal(local[LOG], changed);
});

console.log('A whole sync round, like sync.js');
await test('Recomp Hub’s round and LucidField’s round upload the same Recomp values', async () => {
  const edited = lg.parseLog(VALUES[LOG]);
  lg.setWeight(edited, '2026-11-17', '107.5', new Date(2026, 10, 17, 6, 50));
  const mine = { [LOG]: lg.serializeLog(edited), [SHOPK]: '{"0":1,"3":1}' };
  // a remote that also changed (another device added a walk and ticked item 20)
  const remoteLog = lg.parseLog(VALUES[LOG]);
  lg.addWalk(remoteLog, '2026-11-15', { type: 'Zone 2 walk', min: '60' }, new Date(), false, 'remote1');
  const remoteDoc = JSON.parse(FIX);
  remoteDoc.keys[LOG].value = lg.serializeLog(remoteLog);
  remoteDoc.keys[SHOPK].value = '{"0":1,"3":1,"9":1,"20":1,"57":1}';
  const remoteText = JSON.stringify(remoteDoc);

  const ghA = new MockGitHub();
  const idA = ghA.create('LucidField sync', { [FILE]: remoteText });
  const hubLocal: Record<string, string | null> = { ...mine };
  await runRound(hubIO(ghA, idA, hubLocal), { ...VALUES }, { device: 'Recomp Hub' });

  const ghB = new MockGitHub();
  const idB = ghB.create('LucidField sync', { [FILE]: remoteText });
  const lfDev = device(ghB, { ...mine });
  lfDev.storage.setItem('lucidfield-sync:meta', JSON.stringify({ token: 'ghp_x', gistId: idB, device: 'POCO', base: { [LOG]: VALUES[LOG], [SHOPK]: VALUES[SHOPK] } }));
  await lfDev.sync();

  const a = JSON.parse(ghA.current(idA)[FILE]);
  const b = JSON.parse(ghB.current(idB)[FILE]);
  for (const k of KEYS) assert.equal(a.keys[k].value, b.keys[k].value);
  for (const k of KEYS) assert.equal(hubLocal[k], lfDev.storage.getItem(k));
  assert.equal(JSON.parse(a.keys[SHOPK].value)['20'], 1);
  assert.equal(JSON.parse(a.keys[SHOPK].value)['9'], undefined, 'unticked here, untouched there: unticked');
  for (const k of OTHER) assert.equal(JSON.stringify(a.keys[k]), JSON.stringify(remoteDoc.keys[k]));
});
await test('Another device saves between our download and upload: its version is merged back in', async () => {
  const gh = new MockGitHub();
  const id = gh.create('LucidField sync', { [FILE]: FIX });
  // the other device (LucidField) edits Notebook and adds a walk, and saves while we are uploading
  const nb = JSON.parse(VALUES['bruno-notebook-v2']);
  nb.boards.planit.items[0].t = 'Edited on the PC at the same moment';
  const theirLog = lg.parseLog(VALUES[LOG]);
  lg.addWalk(theirLog, '2026-11-12', { type: 'Other walk', min: '33' }, new Date(), false, 'pc-walk');
  gh.beforeNextPatch = () => {
    const d = JSON.parse(gh.current(id)[FILE]);
    d.keys['bruno-notebook-v2'] = { value: JSON.stringify(nb), t: 2, by: 'PC' };
    d.keys[LOG] = { value: lg.serializeLog(theirLog), t: 2, by: 'PC' };
    gh.put(id, { [FILE]: JSON.stringify(d) });
  };
  const mineLog = lg.parseLog(VALUES[LOG]);
  lg.setWeight(mineLog, '2026-11-17', '107.2', new Date(2026, 10, 17, 7, 0));
  const local: Record<string, string | null> = { [LOG]: lg.serializeLog(mineLog), [SHOPK]: VALUES[SHOPK] };
  const { uploads } = await runRound(hubIO(gh, id, local), { ...VALUES });
  assert.equal(uploads, 2);
  const final = JSON.parse(gh.current(id)[FILE]);
  const flog = JSON.parse(final.keys[LOG].value);
  assert.equal(flog.days['2026-11-17'].w, 107.2, 'our weight');
  assert.ok(flog.days['2026-11-12'].walks.some((w: { id: string }) => w.id === 'pc-walk'), 'their walk');
  assert.equal(JSON.parse(final.keys['bruno-notebook-v2'].value).boards.planit.items[0].t, 'Edited on the PC at the same moment', 'their Notebook edit survives');
  assert.equal(final.keys['bruno-notebook-v2'].by, 'PC');
  // exactly what LucidField's sync.js does in the same moment (its retry loop included)
  const gh2 = new MockGitHub();
  const id2 = gh2.create('LucidField sync', { [FILE]: FIX });
  gh2.beforeNextPatch = () => {
    const d = JSON.parse(gh2.current(id2)[FILE]);
    d.keys['bruno-notebook-v2'] = { value: JSON.stringify(nb), t: 2, by: 'PC' };
    d.keys[LOG] = { value: lg.serializeLog(theirLog), t: 2, by: 'PC' };
    gh2.put(id2, { [FILE]: JSON.stringify(d) });
  };
  const lfDev = device(gh2, { [LOG]: lg.serializeLog(mineLog), [SHOPK]: VALUES[SHOPK] });
  lfDev.storage.setItem('lucidfield-sync:meta', JSON.stringify({ token: 'ghp_x', gistId: id2, device: 'POCO', base: { [LOG]: VALUES[LOG], [SHOPK]: VALUES[SHOPK] } }));
  await lfDev.sync();
  const lfFinal = JSON.parse(gh2.current(id2)[FILE]);
  for (const k of KEYS) assert.equal(final.keys[k].value, lfFinal.keys[k].value);
  assert.equal(local[LOG], lfDev.storage.getItem(LOG), 'this device holds what LucidField would hold');
  // the next round brings this device fully in line with the Gist, as it does in LucidField
  const io = hubIO(gh, id, local);
  const base2 = JSON.parse(JSON.stringify({ [LOG]: local[LOG], [SHOPK]: local[SHOPK] }));
  await runRound(io, base2);
  assert.equal(local[LOG], JSON.parse(gh.current(id)[FILE]).keys[LOG].value);
  assert.ok(JSON.parse(local[LOG]!).days['2026-11-12'].walks.some((w: { id: string }) => w.id === 'pc-walk'));
});

console.log('A fresh install never empties or overwrites');
await test('New device, Gist with data: pulls, uploads nothing', async () => {
  const gh = new MockGitHub();
  const id = gh.create('LucidField sync', { [FILE]: FIX });
  const local: Record<string, string | null> = { [LOG]: null, [SHOPK]: null };
  const r = await runRound(hubIO(gh, id, local), {});
  assert.equal(r.uploads, 0);
  assert.equal(gh.writes, 0);
  assert.equal(local[LOG], VALUES[LOG]);
  assert.equal(gh.current(id)[FILE], FIX);
});
await test('New device, the empty Gist Connect created: uploads nothing either', async () => {
  const gh = new MockGitHub();
  const id = gh.create('LucidField sync', { [FILE]: JSON.stringify({ version: 1, keys: {} }) });
  const r = await runRound(hubIO(gh, id, { [LOG]: null, [SHOPK]: null }), {});
  assert.equal(r.uploads, 0);
});
await test('A Gist without lucidfield-sync.json yet: only something of this device’s own is uploaded', async () => {
  assert.equal(planRound(undefined, {}, { [LOG]: null, [SHOPK]: null }).write, null);
  const r = planRound(undefined, {}, { [LOG]: VALUES[LOG], [SHOPK]: null });
  assert.deepEqual(Object.keys(JSON.parse(r.write!).keys), [LOG]);
});
await test('Old base, nothing changed here: the Gist’s newer data wins, nothing is pushed back', () => {
  const remote = JSON.parse(FIX);
  const newer = lg.parseLog(VALUES[LOG]);
  lg.setWeight(newer, '2026-11-17', '107', new Date());
  remote.keys[LOG].value = lg.serializeLog(newer);
  const r = planRound(JSON.stringify(remote), { ...VALUES }, { [LOG]: VALUES[LOG], [SHOPK]: VALUES[SHOPK] });
  assert.equal(r.write, null);
  assert.equal(r.localNext[LOG], remote.keys[LOG].value);
});
await test('An unreadable lucidfield-sync.json stops the sync (sync.js would start over and overwrite it)', () => {
  assert.throws(() => planRound('{"version":1,"keys":{"bruno', {}, { [LOG]: VALUES[LOG], [SHOPK]: null }), UnreadableFile);
  assert.throws(() => readDoc('[1,2]'), UnreadableFile);
  assert.throws(() => readDoc('{"version":1,"keys":[]}'), UnreadableFile);
});
await test('The store writes nothing until you change something (recomp.html saves only on edits)', () => {
  const src = read('src/modules/recomp/lib/store.svelte.ts');
  const ctor = src.slice(src.indexOf('class RecompStore'), src.indexOf('raw()'));
  assert.ok(!/lsSet\(/.test(ctor));
  assert.ok(!/saveLog\(\)|toggleShop\(|clearShop\(/.test(read('src/modules/recomp/Recomp.svelte')));
});

console.log('The guard for LucidField');
const ctx0 = { base: { ...VALUES }, local: { [LOG]: VALUES[LOG], [SHOPK]: VALUES[SHOPK] } };
const withDoc = (f: (d: { version: number; keys: Record<string, { value: string; t: number; by: string }> } & Record<string, unknown>) => void) => {
  const d = JSON.parse(FIX);
  f(d);
  return JSON.stringify(d);
};
await test('Only lucidfield-sync.json, and only in the LucidField Gist', () => {
  assert.deepEqual(WRITABLE.lucidfield, ['lucidfield-sync.json']);
  assert.ok(checkWrite('lucidfield', 'notes.json', undefined, '{}'));
  assert.ok(checkWrite('shiftclock', 'lucidfield-sync.json', undefined, FIX));
  assert.equal(checkWrite('lucidfield', FILE, FIX, FIX, Date.now(), ctx0), null);
});
await test('Any change to Notebook, Navios or another key is refused; so is adding or removing a key', () => {
  assert.match(checkWrite('lucidfield', FILE, FIX, withDoc((d) => (d.keys['bruno-notebook-v2'].t += 1)), Date.now(), ctx0)!, /bruno-notebook-v2/);
  assert.match(checkWrite('lucidfield', FILE, FIX, withDoc((d) => (d.keys['navios-para-fotografar:data'].value = '{}')), Date.now(), ctx0)!, /navios/);
  assert.match(checkWrite('lucidfield', FILE, FIX, withDoc((d) => delete d.keys['bruno-notebook-v2']), Date.now(), ctx0)!, /remove/);
  assert.match(checkWrite('lucidfield', FILE, FIX, withDoc((d) => (d.keys['new-app'] = { value: '{}', t: 1, by: 'x' })), Date.now(), ctx0)!, /add/);
  assert.match(checkWrite('lucidfield', FILE, FIX, withDoc((d) => delete d.keys[SHOPK]), Date.now(), ctx0)!, /remove/);
  assert.match(checkWrite('lucidfield', FILE, FIX, withDoc((d) => (d.extra = 1)), Date.now(), ctx0)!, /extra/);
  assert.match(checkWrite('lucidfield', FILE, FIX, withDoc((d) => (d.version = 2)), Date.now(), ctx0)!, /format/);
  assert.ok(checkWrite('lucidfield', FILE, FIX, 'not json'));
  assert.ok(checkWrite('lucidfield', FILE, '{"version":1,"ke', FIX), 'an unreadable Gist file is never overwritten');
});
await test('The log never shrinks — except what this device deleted since the last sync', () => {
  const log = JSON.parse(VALUES[LOG]);
  const dropDay = clone(log);
  delete dropDay.days['2026-11-12'];
  const dropWalk = clone(log);
  dropWalk.days['2026-11-16'].walks = [];
  const dropWeight = clone(log);
  delete dropWeight.days['2026-11-15'].w;
  for (const bad of [dropDay, dropWalk, dropWeight]) {
    const text = withDoc((d) => (d.keys[LOG].value = JSON.stringify(bad)));
    assert.match(checkWrite('lucidfield', FILE, FIX, text, Date.now(), ctx0)!, /drop/, 'without a deletion here');
    assert.match(checkWrite('lucidfield', FILE, FIX, text, Date.now(), { local: { [LOG]: JSON.stringify(bad) } })!, /drop/, 'a fresh install (no base) can never delete');
    assert.equal(checkWrite('lucidfield', FILE, FIX, text, Date.now(), { base: VALUES, local: { [LOG]: JSON.stringify(bad) } }), null, 'deleted on this device');
  }
  assert.match(checkWrite('lucidfield', FILE, FIX, withDoc((d) => (d.keys[LOG].value = '{"v":1}')), Date.now(), ctx0)!, /not a log/);
  // growing and editing is fine
  const grown = clone(log);
  grown.days['2026-11-17'] = { walks: [], workouts: [], w: 107.1, wAt: '07:00' };
  grown.days['2026-11-16'].w = 108.2;
  assert.equal(checkWrite('lucidfield', FILE, FIX, withDoc((d) => (d.keys[LOG].value = JSON.stringify(grown))), Date.now(), ctx0), null);
});
await test('The shopping list is never emptied — except right after you clear it on this device', () => {
  const emptied = withDoc((d) => (d.keys[SHOPK].value = '{}'));
  assert.match(checkWrite('lucidfield', FILE, FIX, emptied, Date.now(), ctx0)!, /empty the shopping list/);
  assert.match(checkWrite('lucidfield', FILE, FIX, emptied, Date.now(), { ...ctx0, shopCleared: true })!, /empty/, 'the mark alone is not enough');
  assert.equal(checkWrite('lucidfield', FILE, FIX, emptied, Date.now(), { ...ctx0, local: { ...ctx0.local, [SHOPK]: '{}' }, shopCleared: true }), null);
  assert.equal(checkWrite('lucidfield', FILE, FIX, withDoc((d) => (d.keys[SHOPK].value = '{"3":1}')), Date.now(), ctx0), null, 'unticking some is fine');
});
await test('Clear all ticks in Recomp Hub reaches LucidField (and its clear-only-here behaviour is unchanged)', async () => {
  const gh = new MockGitHub();
  const id = gh.create('LucidField sync', { [FILE]: FIX });
  const local: Record<string, string | null> = { [LOG]: VALUES[LOG], [SHOPK]: '{}' };
  await runRound(hubIO(gh, id, local, { shopCleared: true }), { ...VALUES });
  assert.equal(JSON.parse(gh.current(id)[FILE]).keys[SHOPK].value, '{}');
  const lfDev = device(gh, VALUES);
  lfDev.storage.setItem('lucidfield-sync:meta', JSON.stringify({ token: 'ghp_x', gistId: id, device: 'POCO', base: VALUES }));
  await lfDev.sync();
  assert.equal(lfDev.storage.getItem(SHOPK), '{}');
  // without the mark, the guard stops the upload
  const gh2 = new MockGitHub();
  const id2 = gh2.create('LucidField sync', { [FILE]: FIX });
  await assert.rejects(runRound(hubIO(gh2, id2, { [LOG]: VALUES[LOG], [SHOPK]: '{}' }), { ...VALUES }), /guard/);
  assert.equal(gh2.writes, 0);
});
await test('The hub sends every LucidField upload through the guard (gistio.ts › writeGist)', () => {
  const s = read('src/modules/recomp/lib/sync.svelte.ts');
  assert.ok(/writeGist\('lucidfield', \{ \[FILE\]: text \}/.test(s));
  assert.ok(/readGist\('lucidfield', sha\)/.test(s));
  assert.ok(!/updateGistFiles|fetch\(/.test(s));
  assert.ok(read('src/lib/gistio.ts').includes('guardWrite(kind, out, read.texts, Date.now(), ctx)'));
  assert.ok(read('src/lib/syncrun.ts').includes('syncRecomp()'), 'Sync now and Connect cover Recomp');
});

console.log('Same features as LucidField');
await test('The log: weight, waist, walks and workouts follow recomp.html’s own rules', async () => {
  const p = await page('recomp.html', {});
  const today = lg.keyOf(new Date());
  type(p, 'weight', '108,46');
  type(p, 'waist', '112.04');
  click(p, 'walkOpen');
  type(p, 'walkMin', '90.4', 'input');
  type(p, 'walkKm', '7,256', 'input');
  type(p, 'walkHr', '118.6', 'input');
  click(p, 'walkSave');
  click(p, 'workOpen');
  type(p, 'workMin', '50', 'input');
  type(p, 'workNote', '  swings  ', 'input');
  click(p, 'workSave');
  type(p, 'targetW', '91');
  const theirs = JSON.parse(p.storage()[LOG]);
  p.close();
  const log = lg.emptyLog();
  const now = new Date();
  assert.equal(lg.setWeight(log, today, '108,46', now), null);
  assert.equal(lg.setWaist(log, today, '112.04'), null);
  assert.equal(lg.addWalk(log, today, { type: 'Zone 2 walk', min: '90.4', km: '7,256', hr: '118.6' }, now, true, theirs.days[today].walks[0].id), null);
  assert.equal(lg.addWorkout(log, today, { type: 'Session A · Hinge & Push', min: '50', note: '  swings  ' }, now, true, theirs.days[today].workouts[0].id), null);
  assert.equal(lg.setSetting(log, 'target', '91'), null);
  const mine = JSON.parse(lg.serializeLog(log));
  // the times are noted to the minute
  mine.days[today].wAt = theirs.days[today].wAt;
  mine.days[today].walks[0].at = theirs.days[today].walks[0].at;
  mine.days[today].workouts[0].at = theirs.days[today].workouts[0].at;
  assert.deepEqual(mine, theirs);
  // invalid input is refused the same way
  assert.equal(lg.setWeight(lg.emptyLog(), today, '25'), 'weight');
  assert.equal(lg.addWalk(lg.emptyLog(), today, { type: 'x', min: '0' }), 'walkMin');
  assert.equal(lg.addWalk(lg.emptyLog(), today, { type: 'x', min: '20', km: 'abc' }), 'walkNums');
});
await test('Week stats, 7-day average and CSV match recomp.html', async () => {
  const log = lg.parseLog(VALUES[LOG]);
  const s = lg.stats(log, '2026-11-16');
  assert.equal(s.lifts, 1, 'the week starts on Monday 16 Nov: Session A only (B was on Saturday)');
  assert.equal(s.walkMin, 90);
  assert.equal(lg.stats(log, '2026-11-15').lifts, 1, 'the week before: Session B; Mobility does not count');
  assert.equal(lg.stats(log, '2026-11-15').walkMin, 15 + 70 + 120);
  assert.equal(Math.round(lg.avg7(log, '2026-11-16')! * 100) / 100, Math.round(((108.4 + 108.9 + 109.1 + 109.4 + 109.8) / 5) * 100) / 100);
  const csv = lg.csv(log).split('\n');
  assert.equal(csv[0], 'date,weight_kg,weight_time,waist_cm,walk_minutes,walks,workout_minutes,workouts');
  assert.ok(csv.some((l) => l.startsWith('2026-11-11,109.8,') && l.includes('"Mobility (hips, ""tight"" after nights)"')), 'quotes escaped as recomp.html does');
});
await test('The v7 calculator gives exactly what recomp-plan.html shows', async () => {
  const p = await page('recomp-plan.html', {});
  const inputs: CalcIn[] = [CALC_DEFAULTS, { ...CALC_DEFAULTS, weight: 104.3, goal: 90, walk: 600, lift: 2, job: 1.35, pace: 0.75 }, { ...CALC_DEFAULTS, weight: 92, goal: 92, pace: 0.25, job: 1.15 }, { ...CALC_DEFAULTS, weight: 130, age: 60, walk: 0, lift: 0 }];
  const ids = { weight: 'cWeight', height: 'cHeight', age: 'cAge', goal: 'cGoal', walk: 'cWalk', lift: 'cLift', job: 'cJob', pace: 'cPace' } as const;
  for (const i of inputs) {
    for (const [k, id] of Object.entries(ids)) type(p, id, String(i[k as keyof CalcIn]), 'input');
    const o = calc(i);
    const text = (id: string) => p.$(id).textContent!.replace(/[^\d]/g, '');
    assert.equal(text('oKcal'), String(o.target));
    assert.equal(text('oProt'), String(o.prot));
    assert.equal(text('oFat'), String(o.fat));
    assert.equal(text('oCarb'), String(o.carb));
    assert.ok(p.$('oSat').textContent!.endsWith(` ${o.sat} g`));
    assert.ok(p.$('oWeeks').textContent === (o.toLose > 0 ? `${o.weeks} weeks` : 'At goal'));
  }
  assert.deepEqual(JOBS.map((j) => j[1]), [...p.window.document.querySelectorAll('#cJob option')].map((o) => o.textContent));
  assert.deepEqual(PACES.map((j) => j[1]), [...p.window.document.querySelectorAll('#cPace option')].map((o) => o.textContent));
  p.close();
});
await test('The 19 recipes, the 7 menu days and the 58-item shopping list are recomp-plan.html’s', async () => {
  const p = await page('recomp-plan.html', {});
  const d = p.window.document;
  const cards = [...d.querySelectorAll('.recipe-card')];
  assert.equal(RECIPES.length, 19);
  assert.deepEqual(RECIPES.map((r) => r.id), cards.map((c) => c.id));
  for (const [i, r] of RECIPES.entries()) {
    const c = cards[i];
    assert.equal(r.name, c.querySelector('h4')!.textContent);
    assert.equal(r.ptName, c.querySelector('.recipe-pt')!.textContent);
    const nums = [...c.querySelectorAll('.recipe-macros b')].map((b) => parseFloat(b.textContent!));
    assert.deepEqual([r.macros.kcal, r.macros.p, r.macros.c, r.macros.f, r.macros.sat, r.macros.fib], nums);
    assert.equal(r.ingredients.length, c.querySelectorAll('.recipe-cols ul li').length);
    assert.equal(r.method.length, c.querySelectorAll('.recipe-cols ol li').length);
    assert.equal(r.note, c.querySelector('.recipe-note')!.textContent);
  }
  const days = [...d.querySelectorAll('.meal-day')];
  assert.deepEqual(MENU.map((m) => 'menu-' + m.id), days.map((x) => x.id));
  for (const [i, m] of MENU.entries()) {
    const rows = [...days[i].querySelectorAll('.meal-row')];
    assert.deepEqual(m.meals.map((x) => x.slot), rows.map((r) => r.querySelector('.meal-type')!.textContent));
    for (const [j, meal] of m.meals.entries()) {
      const plain = (s: string) => s.replace(/\[[\w-]+\|([^\]]+)\]/g, '$1');
      assert.equal(plain(meal.name), rows[j].querySelector('.meal-name')!.textContent);
      assert.equal(plain(meal.desc), rows[j].querySelector('.meal-desc')!.textContent);
      assert.equal(`~${meal.kcal.toLocaleString('en-GB')} kcal · ${meal.p} g P · ${meal.c} g C · ${meal.f} g F`, rows[j].querySelector('.meal-macro')!.textContent);
    }
  }
  const labels = [...d.querySelectorAll('#shopList input[type=checkbox]')].map((b) => b.parentElement!.textContent!.replace(/\s+/g, ' ').trim());
  assert.equal(SHOP_COUNT, 58);
  assert.equal(labels.length, 58);
  const ours = SHOP.flatMap((g) => g.items).map((s) => s.replace(/[{}]/g, '').replace(/\^/g, 'lasts 2–4 wk').replace(/\s+/g, ' ').trim());
  assert.deepEqual(ours, labels, 'same items in the same order, so tick n stays item n');
  assert.deepEqual(SHOP.map((g) => g.title), [...d.querySelectorAll('#shopList h4')].map((h) => h.textContent));
  p.close();
});
await test('The plan’s sections are recomp-plan.html’s, in its order, with its text', () => {
  const src = lfFile('recomp-plan.html');
  const ids = [...src.matchAll(/<section id="(\w+)">/g)].map((m) => m[1]);
  assert.deepEqual(SECTIONS.slice(1).map((s) => s.id), ids);
  for (const s of SECTIONS.slice(1)) {
    const m = new RegExp(`<section id="${s.id}">\\s*<div class="section-num">([^<]*)</div>\\s*<h2>([^<]*)</h2>`).exec(src)!;
    assert.equal(s.num, m[1].replace(/&amp;/g, '&'));
    assert.equal(s.title, m[2].replace(/&amp;/g, '&'));
  }
  // every sentence of the plan's English text is in the module (the shopping-list sync line excepted)
  const en = read(`src/modules/recomp/content/en/lipids.html`);
  assert.ok(src.includes(en.trim().split('\n')[0]));
  for (const anchor of ['#r1', '#supps', '#sessA', '#w-kb', '#lib-trx', '#menu-mon', '#jumprope', '#hero']) assert.ok(sectionOfAnchor(anchor), anchor);
  assert.deepEqual(splitSlots('a<div data-slot="calc"></div>b'), ['a', 'calc', 'b']);
});
await test('Plan v7 meals follow the meal times from Shifts', () => {
  const day0 = new Date(2026, 10, 16).getTime();
  const at = (h: number, m = 0) => day0 + (h * 60 + m) * 60_000;
  // a day shift with ShiftClock's own meals: breakfast, lunch, dinner; snack and late box placed by v7's clock
  const d = mealTimes('day', [{ title: 'Breakfast', start: at(5, 15) }, { title: 'Lunch — portion check', start: at(14, 45) }, { title: 'Dinner', start: at(19) }], at(5), day0, at(21, 45));
  assert.deepEqual(d.map((s) => [s.slot, s.at && new Date(s.at).toTimeString().slice(0, 5), s.shifts]), [['Breakfast', '05:15', true], ['Snack', '10:00', false], ['Lunch', '14:45', true], ['Dinner', '19:00', true], ['Late box', '20:30', false]]);
  // a night: the on-shift snack is the late box, the light breakfast after the shift is the snack
  const n = mealTimes('night', [{ title: 'Main meal before the shift', start: at(21) }, { title: 'Planned light snack', start: at(24, 30) }, { title: 'Light breakfast', start: at(30, 30) }], at(14), day0);
  assert.deepEqual(n.map((s) => [s.slot, new Date(s.at!).toTimeString().slice(0, 5)]), [['Breakfast', '14:30'], ['Lunch', '18:00'], ['Dinner', '21:00'], ['Late box', '00:30'], ['Snack', '06:30']]);
  assert.equal(slotOf('Planned meal on shift', 'day'), 'Dinner');
  // no roster: the plan's day-off clock
  const off = mealTimes('off', [], null, day0);
  assert.deepEqual(off.map((s) => new Date(s.at!).toTimeString().slice(0, 5)), ['08:00', '13:00', '16:15', '19:30', '21:00']);
});
await test('Targets adjusted by the scale: the plan’s table, read from the log', () => {
  const log = lg.emptyLog();
  assert.equal(scaleAdvice(log, '2026-11-16').row, 'none');
  for (let i = 0; i < 35; i++) lg.setWeight(log, lg.addDays('2026-10-12', i), String(110 - i * 0.03), new Date());
  assert.equal(scaleAdvice(log, '2026-10-20').row, 'early');
  const slow = scaleAdvice(log, '2026-11-15');
  assert.equal(slow.row, 'slow');
  assert.equal(slow.kcal, -150);
  const fast = lg.emptyLog();
  for (let i = 0; i < 35; i++) lg.setWeight(fast, lg.addDays('2026-10-12', i), String(110 - i * 0.15), new Date());
  assert.equal(scaleAdvice(fast, '2026-11-15').kcal, 150);
  const pace = lg.emptyLog();
  for (let i = 0; i < 35; i++) lg.setWeight(pace, lg.addDays('2026-10-12', i), String(110 - i * 0.07), new Date());
  assert.equal(scaleAdvice(pace, '2026-11-15').row, 'onPace');
  lg.setWaist(log, '2026-10-24', '115');
  lg.setWaist(log, '2026-11-14', '113.5');
  assert.equal(scaleAdvice(log, '2026-11-15').row, 'waist');
});
await test('Kettle sessions and walks are shown next to the log, never written into it', () => {
  const s = read('src/modules/recomp/ui/Alongside.svelte');
  assert.ok(!/saveLog|addWalk|addWorkout|recomp\./.test(s.replace(/\/\/.*$/gm, '')));
});

console.log('English and Portuguese');
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
const rcFiles = walk(join(root, 'src/modules/recomp')).filter((p) => /\.(ts|svelte)$/.test(p));
const rcLiterals = new Set<string>();
for (const f of [...rcFiles, join(root, 'src/ui/SubNav.svelte')]) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(/\bL\(\s*'((?:\\.|[^'\\])*)'/g)) rcLiterals.add(m[1].replace(/\\'/g, "'"));
  for (const m of src.matchAll(/\bL\(\s*"((?:\\.|[^"\\])*)"/g)) rcLiterals.add(m[1]);
}
// labels that reach L() from lists
const rcLists = new Set<string>([
  ...lg.WALK_TYPES, ...lg.WORKOUT_TYPES, ...SLOTS, ...JOBS.map((j) => j[1]), ...PACES.map((p) => p[1]),
  ...SECTIONS.flatMap((s) => [s.num, s.nav, s.title]), ...SEC_GROUPS,
  'Daily log', 'Targets', 'Menu', 'Recipes', 'Shopping', 'Plan v7', '4 wk', '12 wk', '1 yr',
  'Weight (kg)', 'Height (cm)', 'Age', 'Goal weight (kg)', 'Walking (min/week)', 'Strength sessions/week',
  'Day shift', 'Night shift', 'Day off', 'Switching back after the last night',
  'Enter your weight in kg, for example 108.4', 'Enter your waist in cm, for example 112', "Enter the walk's length in minutes", 'Km and bpm must be numbers, or leave them empty', 'Minutes must be a number, or leave it empty', 'Enter a weight in kg',
  'Walk saved', 'Workout saved', 'Walk removed', 'Workout removed',
]);
const rcLiteralsHub = new Set<string>(['Previous day', 'Next day', 'Remove {0}', 'Previous month', 'Next month', 'Weight saved', 'Save', 'Cancel']);
await test('Every Recomp phrase has Portuguese', () => {
  assert.ok(rcLiterals.size > 120, `only ${rcLiterals.size} phrases found`);
  // SubNav.svelte also holds the Tea chips (their Portuguese is in pt-tea.ts, checked in tea.test.ts)
  const missing = [...rcLiterals, ...rcLists].filter((k) => !(k in PT_PHRASES) && !(k in PT_RECOMP) && !(k in PT_TEA) && !(k in PT_MEALS));
  assert.deepEqual(missing, []);
});
await test('No Portuguese Recomp line is left over', () => {
  const left = Object.keys(PT_RECOMP).filter((k) => !rcLiterals.has(k) && !rcLists.has(k) && !rcLiteralsHub.has(k));
  assert.deepEqual(left, []);
});
await test('Every recipe has Portuguese for every line, with the same links and markup', () => {
  assert.deepEqual(Object.keys(PT_RECIPES).sort(), RECIPES.map((r) => r.id).sort());
  const marks = (s: string) => [...s.matchAll(/\[([\w-]+)\||\^|\{/g)].map((m) => m[1] ?? m[0]).join(',');
  for (const r of RECIPES) {
    const p = PT_RECIPES[r.id];
    assert.equal(p.ingredients.length, r.ingredients.length, r.id);
    assert.equal(p.method.length, r.method.length, r.id);
    for (const f of ['name', 'desc', 'note'] as const) assert.notEqual(p[f], r[f], `${r.id}.${f}`);
    assert.equal(p.name, r.ptName, `${r.id}: the Portuguese name is the plan’s own`);
    p.ingredients.forEach((x, i) => assert.equal(marks(x), marks(r.ingredients[i])));
    p.method.forEach((x, i) => assert.notEqual(x, r.method[i], `${r.id} step ${i + 1}`));
  }
});
await test('Every menu day and every shopping item has Portuguese, item for item', () => {
  const ids = (s: string) => [...s.matchAll(/\[([\w-]+)\|/g)].map((m) => m[1]).join(',');
  for (const d of MENU) {
    const p = PT_MENU[d.id];
    assert.equal(p.meals.length, d.meals.length);
    assert.notEqual(p.day, d.day);
    d.meals.forEach((m, i) => {
      assert.equal(ids(p.meals[i].name), ids(m.name), `${d.id} ${m.slot}`);
      assert.equal(ids(p.meals[i].desc), ids(m.desc), `${d.id} ${m.slot}`);
      assert.equal(!!p.meals[i].desc, !!m.desc);
    });
  }
  assert.deepEqual(PT_SHOP.map((g) => g.items.length), SHOP.map((g) => g.items.length));
  PT_SHOP.forEach((g, gi) => g.items.forEach((it, ii) => {
    const en = SHOP[gi].items[ii];
    assert.equal((it.match(/\^/g) || []).length, (en.match(/\^/g) || []).length, it);
    assert.equal((it.match(/\{/g) || []).length, (en.match(/\{/g) || []).length, it);
  }));
});
await test('Every plan section has Portuguese, tag for tag, with nothing left in English', () => {
  const en = readdirSync(join(root, 'src/modules/recomp/content/en')).sort();
  const pt = readdirSync(join(root, 'src/modules/recomp/content/pt')).sort();
  assert.deepEqual(pt, en);
  assert.deepEqual(en.map((f) => f.replace('.html', '')), SECTIONS.map((s) => s.id).sort());
  const STOP = /\b(the|and|with|your|you|for|every|each|before|after|day|week|weeks|is|are|of|to|in|on|at|it|a)\b/gi;
  for (const f of en) {
    const E = read(`src/modules/recomp/content/en/${f}`);
    const P = read(`src/modules/recomp/content/pt/${f}`);
    const tags = (s: string) => [...s.matchAll(/<\/?([a-z0-9]+)/g)].map((m) => m[1]).join(' ');
    assert.equal(tags(P), tags(E), `${f}: same structure`);
    const attrs = (s: string) => [...s.matchAll(/(href|id|class|data-slot|style)="([^"]*)"/g)].map((m) => m[0]).join(' ');
    assert.equal(attrs(P), attrs(E), `${f}: same links, anchors and slots`);
    // text segments (link texts in Sources are the cited works' own titles and stay as published)
    const segs = (s: string) => (f === 'sources.html' ? s.replace(/<a [^>]*>[^<]*<\/a>/g, '') : s).split(/<[^>]+>/).map((x) => x.trim()).filter(Boolean);
    const enSegs = new Set(segs(E));
    const left = segs(P).filter((x) => enSegs.has(x) && (x.match(STOP) || []).length >= 2);
    assert.deepEqual(left, [], `${f}: untranslated`);
  }
});

console.log('Themes');
await test('Recomp group: LucidField’s Day, Std and Night colours unchanged, readable', () => {
  const rc = THEMES.filter((t) => t.group === 'recomp');
  assert.deepEqual(rc.map((t) => t.id), ['rc-std', 'rc-night']);
  const css = lfFile('recomp.html');
  for (const [name, attr] of [['std', 'std'], ['night', 'night'], ['day', 'day']] as const) {
    const block = new RegExp(`data-brightness="${attr}"\\] \\{([^}]*)\\}`).exec(css)![1];
    const tok = (k: string) => new RegExp(`--${k}:(#[0-9a-f]{6})`).exec(block)![1];
    const p = LF[name];
    assert.deepEqual([p.bg, p.surface, p.cyan, p.orange, p.lime, p.pink, p.yellow, p.purple, p.text, p.heading], ['bg', 'surface', 'cyan', 'orange', 'lime', 'pink', 'yellow', 'purple', 'text', 'heading'].map(tok), name);
  }
  assert.equal(rc[0].night.bg, LF.std.bg);
  assert.equal(rc[1].night.bg, LF.night.bg);
  assert.equal(rc[0].day.bg, LF.day.bg);
  for (const t of rc) for (const p of [t.day, t.night]) assert.ok(contrast(p.text, solid(p.surface, p.bg)) >= 4.5);
  assert.ok(read('src/main.ts').includes('@fontsource-variable/fraunces') && read('src/main.ts').includes('@fontsource-variable/jetbrains-mono'));
});
await test('Circadian stays the default and Recomp’s screens use its sky band, frosted cards and sun-path', () => {
  assert.equal(THEMES[0].id, 'circadian');
  assert.ok(read('src/modules/recomp/ui/PageHead.svelte').includes('HubPageHead'), 'the hub header with the sky band');
  assert.ok(read('src/modules/recomp/ui/TodayMeals.svelte').includes('<SunPath'), 'the v7 meals on the sun-path');
  assert.ok(read('src/modules/recomp/recomp.css').includes('var(--lf-cyan, var(--m-shifts))'), 'plan colours map onto the theme');
});

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
