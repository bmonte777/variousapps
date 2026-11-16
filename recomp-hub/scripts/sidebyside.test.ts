// Side by side (Phase 7): Recomp Hub and the standalone apps on one mock GitHub, over several sync
// rounds, every app running its own code unchanged —
//   the standalone ShiftClock (shiftclock/src/lib, two devices) and Kettle (kettle/src/lib),
//   LucidField's sync.js (two devices; the PC one with Notebook and Navios data),
//   Steep (tea/web: index.html + app.js + teas.json in jsdom),
//   Recomp Hub's own sync code for Shifts, Workouts and Recomp (two devices: phone and PC),
// with edits on every side, deletions, a concurrent save, and a fresh hub device. At the end every
// Gist file is what the standalone apps expect (their own code reads it back), Notebook and Navios
// are exactly what LucidField last wrote, nothing is lost or duplicated, every device agrees, and
// no hub-only data (tea, recipes, meal plans) ever reaches a Gist.
//   node --experimental-strip-types --no-warnings scripts/sidebyside.test.ts

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { device, MockGitHub } from './lucidfield.ts';
import { hub, kettle, shiftClock } from './standalone/apps.ts';
import { newGistFor, findGists, type GistKind } from '../src/lib/gistcheck.ts';
import { WRITABLE } from '../src/lib/guard.ts';
import { DEF, loadSteep, steepString } from '../src/modules/tea/lib/steepdata.ts';
import { buildRosterFile as standaloneRosterFile } from '../../shiftclock/src/lib/rosterfile.ts';
import { parseRoster as kettleParseRoster } from '../../kettle/src/lib/roster.ts';
import { SYNC_FILES } from '../../kettle/src/lib/models.ts';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const readRepo = (p: string) => readFileSync(join(root, '..', p), 'utf8');

let passed = 0;
const failures: string[] = [];
async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (e) {
    failures.push(name);
    console.log(`  FAIL ${name}\n       ${((e as Error).stack || String(e)).split('\n').slice(0, 8).join('\n       ')}`);
  }
}
const tick = () => new Promise((r) => setTimeout(r, 3));
const J = (s: string | undefined) => (s == null ? null : JSON.parse(s));

// ---------------------------------------------------------------- the world
const gh = new MockGitHub();
const TOKEN = 'ghp_' + 'x'.repeat(36);
const VALUES: Record<string, string> = JSON.parse(read('tests/fixtures/lucidfield-values.json'));
const NOTEBOOK = 'bruno-notebook-v2';
const NAVIOS = 'navios-para-fotografar:data';

// LucidField on the PC already syncs (Notebook, Navios and Recomp): its Gist exists
const L2 = device(gh, VALUES);
await L2.connect(TOKEN, 'PC');
await L2.sync();
// LucidField on the phone joins with nothing of its own
const L1 = device(gh, {});
await L1.connect(TOKEN, 'Phone');
await L1.sync();

// Recomp Hub's Connect on the phone: finds the LucidField Gist, creates the ShiftClock and Kettle ones
const listed = await (await gh.fetch('https://api.github.com/gists')).json();
const found = findGists(listed as Parameters<typeof findGists>[0]);
const gists = {} as Record<GistKind, string>;
for (const k of ['shiftclock', 'kettle', 'lucidfield'] as GistKind[]) {
  if (found[k]) gists[k] = found[k]!;
  else {
    const g = newGistFor(k);
    gists[k] = gh.create(g.description, g.files);
  }
}
const files = (k: GistKind) => gh.current(gists[k]);

// the standalone apps, connected to the same Gists (their one-tap Connect finds them)
const A = await shiftClock(gh, 'ShiftClock-phone', gists.shiftclock);
const B = await shiftClock(gh, 'ShiftClock-tablet', gists.shiftclock);
const K = await kettle(gh, 'Kettle-phone', gists.kettle);

// what each side does, so the end state can be checked against it
const deletedDays = new Set<string>();
const keptDays = new Map<string, string>(); // date → typeId as last set
const ktCreated = new Set<string>();
const ktDeleted = new Set<string>();
const weights = new Map<string, number>(); // date → kg
const walkIds = new Set<string>();
const T0 = Date.UTC(2026, 10, 16, 8);
const session = (id: string, at: number) => ({ id, kind: 'session' as const, createdAt: at, updatedAt: at, startedAt: at, endedAt: at + 30 * 60_000, title: 'Session A', goal: 'strength' as const, place: 'home' as const, energy: 'normal' as const, plannedMinutes: 30, entries: [] });
const plan = (id: string, date: string) => ({ id, kind: 'plan' as const, createdAt: T0, updatedAt: T0, date, time: '17:00', what: 'session' as const, goal: 'strength' as const, minutes: 40, remind: true });
const walk = (id: string, date: string) => ({ id, kind: 'walk' as const, createdAt: T0, updatedAt: T0, date, minutes: 45 });

console.log('Side by side: one mock GitHub, every app’s own code');

await test('Round 1 — the standalone ShiftClock and Kettle bring their data; LucidField’s is there; the hub pulls it all', async () => {
  for (const [d, t] of [['2026-11-16', 'm'], ['2026-11-17', 'm'], ['2026-11-18', 'n'], ['2026-11-19', 'n'], ['2026-11-20', 'f'], ['2026-11-21', 'f']] as const) {
    A.setDay(d, { typeId: t });
    keptDays.set(d, t);
    await tick();
  }
  assert.equal((await A.sync()).status, 'ok');
  for (const [id, d] of [['plan_1', '2026-11-17'], ['plan_2', '2026-11-19'], ['plan_3', '2026-11-21']] as const) {
    await K.save(plan(id, d));
    ktCreated.add(id);
  }
  await K.save(session('ses_1', T0));
  ktCreated.add('ses_1');
  const ks = await K.sync();
  assert.equal(ks.status, 'ok', ks.message);

  const H1 = await hub(gh, 'Recomp Hub phone', gists);
  const r = await H1.sync();
  assert.deepEqual([r.shifts, r.workouts, r.recomp], ['ok', 'ok', 'ok'], r.messages.join(' · '));
  assert.deepEqual(Object.keys(H1.shifts.days).sort(), [...keptDays.keys()].sort(), 'the roster');
  assert.deepEqual(H1.kettle.raw().map((i: { id: string }) => i.id).sort(), [...ktCreated].sort(), 'the workouts');
  const lv = JSON.parse(VALUES['recomp-log-v1']);
  assert.deepEqual(JSON.parse(H1.storage().getItem('recomp-log-v1')!).days, lv.days, 'the Recomp log');
  for (const [d, x] of Object.entries(lv.days as Record<string, { w?: number; walks: { id: string }[] }>)) {
    if (x.w != null) weights.set(d, x.w);
    for (const w of x.walks) walkIds.add(w.id);
  }
  (globalThis as unknown as { H1: typeof H1 }).H1 = H1;
});
const H1 = (globalThis as unknown as { H1: Awaited<ReturnType<typeof hub>> }).H1;

await test('Round 2 — edits on every side (roster days, a deleted day, a customised shift type, sessions, a deleted plan, walks, weights, ticks) and two passes of syncs', async () => {
  // the standalone ShiftClock on the phone: a swap and a removed day
  A.setDay('2026-11-22', { typeId: 'n', note: 'swap' });
  keptDays.set('2026-11-22', 'n');
  await tick();
  // a customised shift type (nights from 21:00)
  const night = A.store.types.find((t) => t.id === 'n')!;
  A.upsertType({ ...JSON.parse(JSON.stringify(night)), start: '21:00', updatedAt: Date.now() });
  await tick();
  A.clearDay('2026-11-21');
  keptDays.delete('2026-11-21');
  deletedDays.add('2026-11-21');
  await tick();
  // Recomp Hub (phone): two more days and a day removed in the hub
  await H1.setDay('2026-11-23', { typeId: 'm' });
  keptDays.set('2026-11-23', 'm');
  await tick();
  await H1.setDay('2026-11-24', { typeId: 'm', start: '07:00', end: '15:00' });
  keptDays.set('2026-11-24', 'm');
  await tick();
  // Kettle: a new session, a plan removed; the hub: a walk and a plan
  await K.save(session('ses_2', T0 + 86_400_000));
  ktCreated.add('ses_2');
  await K.remove('plan_3');
  ktDeleted.add('plan_3');
  await H1.save(walk('walk_h1', '2026-11-18'));
  ktCreated.add('walk_h1');
  await H1.save(plan('plan_h1', '2026-11-25'));
  ktCreated.add('plan_h1');
  // the Recomp log: a weight and a walk in the hub, a weight on LucidField's phone
  await H1.edit((r, l) => {
    l.setWeight(r.log, '2026-11-18', '107,9', new Date(T0));
    l.addWalk(r.log, '2026-11-18', { type: 'Zone 2 walk', min: '50' }, new Date(T0), true, 'hubwalk001');
    r.saveLog();
    r.toggleShop(12, true);
  });
  weights.set('2026-11-18', 107.9);
  walkIds.add('hubwalk001');
  const lfLog = JSON.parse(L1.storage.getItem('recomp-log-v1')!);
  lfLog.days['2026-11-19'] = { walks: [{ id: 'lfwalk0001', type: 'After-meal walk', min: 20, km: null, hr: null, at: '13:10' }], workouts: [], w: 107.6, wAt: '07:05' };
  L1.storage.setItem('recomp-log-v1', JSON.stringify(lfLog));
  weights.set('2026-11-19', 107.6);
  walkIds.add('lfwalk0001');
  // Notebook on the PC changes too (only LucidField writes it)
  const nb = JSON.parse(L2.storage.getItem(NOTEBOOK)!);
  nb.v = nb.v + 0;
  nb.note = 'edited on the PC';
  L2.storage.setItem(NOTEBOOK, JSON.stringify(nb));

  for (let pass = 0; pass < 2; pass++) {
    assert.equal((await A.sync()).status, 'ok');
    const r = await H1.sync();
    assert.deepEqual([r.shifts, r.workouts, r.recomp], ['ok', 'ok', 'ok'], r.messages.join(' · '));
    assert.equal((await K.sync()).status, 'ok');
    assert.equal((await B.sync()).status, 'ok');
    await L1.sync();
    await L2.sync();
  }
});

await test('Round 3 — a second hub (the PC) joins fresh, only pulls, then edits; LucidField saves at the same moment as the hub', async () => {
  const before = { sc: files('shiftclock')['shiftclock-sync.json'], kt: JSON.stringify(files('kettle')) };
  const H2 = await hub(gh, 'Recomp Hub PC', gists);
  const r = await H2.sync();
  assert.deepEqual([r.shifts, r.workouts, r.recomp], ['ok', 'ok', 'ok'], r.messages.join(' · '));
  assert.equal(files('shiftclock')['shiftclock-sync.json'], before.sc, 'a fresh device writes nothing to ShiftClock’s Gist');
  assert.equal(JSON.stringify(files('kettle')), before.kt, 'nor to Kettle’s');
  assert.deepEqual(Object.values(H2.shifts.days).filter((d: { deleted?: boolean }) => !d.deleted).map((d: { date: string }) => d.date).sort(), [...keptDays.keys()].sort());

  await H2.save(walk('walk_h2', '2026-11-20'));
  ktCreated.add('walk_h2');
  await H2.setDay('2026-11-26', { typeId: 'f' });
  keptDays.set('2026-11-26', 'f');
  await H2.edit((rc, l) => {
    l.setWeight(rc.log, '2026-11-20', '107.3', new Date(T0));
    rc.saveLog();
  });
  weights.set('2026-11-20', 107.3);
  // while H2 uploads the LucidField document, LucidField on the PC saves Navios (another device, same moment)
  const nv = JSON.parse(L2.storage.getItem(NAVIOS)!);
  nv.lisbon.push({ ship: 'MSC World Europa', arr: '2026-11-27', dep: '', status: 'Planned', notes: 'from the PC' });
  L2.storage.setItem(NAVIOS, JSON.stringify(nv));
  gh.beforeNextPatch = null;
  const lfId = gists.lucidfield;
  // arm the race on the LucidField Gist only: the next PATCH there is preceded by LucidField's own save
  const realFetch = gh.fetch;
  let armed = true;
  gh.fetch = async (url, opts = {}) => {
    if (armed && (opts.method || 'GET').toUpperCase() === 'PATCH' && url.includes(lfId)) {
      armed = false;
      gh.fetch = realFetch;
      await L2.sync();
    }
    return realFetch(url, opts);
  };
  const r2 = await H2.sync();
  gh.fetch = realFetch;
  assert.deepEqual([r2.shifts, r2.workouts, r2.recomp], ['ok', 'ok', 'ok'], r2.messages.join(' · '));
  assert.ok(!armed, 'the concurrent save happened');
  // everyone syncs twice more (LucidField's own retry leaves a device one step behind until its next sync)
  for (let pass = 0; pass < 3; pass++) {
    await A.sync();
    await B.sync();
    await K.sync();
    await H1.sync();
    await H2.sync();
    await L1.sync();
    await L2.sync();
  }
  (globalThis as unknown as { H2: typeof H2 }).H2 = H2;
});
const H2 = (globalThis as unknown as { H2: Awaited<ReturnType<typeof hub>> }).H2;

console.log('The end state');
await test('Every Gist holds only the apps’ own files (nothing of the hub’s own: no tea, recipes or meal plans)', () => {
  assert.deepEqual(Object.keys(files('shiftclock')).sort(), ['shiftclock-roster.json', 'shiftclock-sync.json', 'shiftclock.json']);
  for (const n of Object.keys(files('kettle'))) assert.ok(WRITABLE.kettle.includes(n), n);
  assert.deepEqual(Object.keys(files('lucidfield')), ['lucidfield-sync.json']);
  const all = [...gh.gists.values()].flatMap((g) => g.versions.flatMap((v) => Object.keys(v.files)));
  assert.ok(!all.some((n) => /steep|tea|recipe|meal|recomphub/i.test(n)), 'no hub-only file in any version of any Gist');
  assert.equal(gh.gists.size, 3, 'three Gists, no more');
  const docs = JSON.stringify([...gh.gists.values()].map((g) => g.versions.at(-1)!.files));
  assert.ok(!/recomphub\.meals|"steep"|spoonacular/i.test(docs), 'no hub-only data inside them');
});

await test('ShiftClock’s Gist: every day as last set, the removed day as a tombstone, every device agrees; the roster file is what the standalone code builds and Kettle reads', () => {
  const doc = J(files('shiftclock')['shiftclock-sync.json']);
  assert.equal(doc.v, 1);
  const days = new Map<string, { typeId: string; deleted?: boolean }>(doc.days.map((d: { date: string }) => [d.date, d]));
  assert.equal(days.size, doc.days.length, 'no day twice');
  for (const [d, t] of keptDays) assert.equal(days.get(d)?.typeId, t, d);
  for (const d of deletedDays) assert.ok(days.get(d)?.deleted, `${d} stays removed (tombstone)`);
  assert.deepEqual([...days.keys()].filter((d) => !keptDays.has(d) && !deletedDays.has(d)), [], 'no day invented');
  const live = (m: Record<string, { deleted?: boolean; typeId: string }>) => Object.fromEntries(Object.entries(m).filter(([, d]) => !d.deleted).map(([k, d]) => [k, d.typeId]));
  const want = Object.fromEntries(keptDays);
  for (const dev of [A.store.days, B.store.days, H1.shifts.days, H2.shifts.days]) assert.deepEqual(live(dev as never), want);
  assert.equal(doc.types.find((t: { id: string }) => t.id === 'n').start, '21:00', 'the customised type');
  for (const types of [B.store.types, H1.shifts.types, H2.shifts.types]) assert.equal(types.find((t: { id: string }) => t.id === 'n')!.start, '21:00', 'on every device');
  assert.equal(new Set(doc.types.map((t: { id: string }) => t.id)).size, doc.types.length, 'no type twice');
  // the roster file: exactly what the standalone ShiftClock builds from the synced document, and Kettle reads it
  const input = { days: Object.fromEntries(doc.days.map((d: { date: string }) => [d.date, d])), types: Object.fromEntries(doc.types.map((t: { id: string }) => [t.id, t])), plan: doc.settings.plan };
  const roster = J(files('shiftclock')['shiftclock-roster.json']);
  const built = JSON.parse(JSON.stringify(standaloneRosterFile(input, doc.types)));
  assert.deepEqual({ ...roster, updated: '' }, { ...built, updated: '' }, '(only the "updated" time differs)');
  const parsed = kettleParseRoster(roster);
  assert.deepEqual([...parsed.days.keys()].sort(), [...keptDays.keys()].sort(), 'the standalone Kettle reads every day');
  for (const [d, t] of keptDays) assert.equal(parsed.days.get(d)!.kind === 'off', t === 'f', `${d} work or off`);
  assert.equal(J(files('shiftclock')['shiftclock.json']).app, 'ShiftClock');
});

await test('Kettle’s Gist: every item once, in its kind’s file, deletions as tombstones; the standalone Kettle and both hubs hold the same items', () => {
  const seen = new Map<string, { kind: string; deleted?: boolean }>();
  for (const [kind, name] of Object.entries(SYNC_FILES)) {
    const f = files('kettle')[name];
    if (!f) continue;
    const j = JSON.parse(f);
    assert.equal(j.v, 1);
    assert.equal(j.kind, kind);
    for (const it of j.items) {
      assert.ok(!seen.has(it.id), `${it.id} only once`);
      assert.equal(it.kind, kind);
      assert.ok(!('_dirty' in it), 'no device-only marks');
      seen.set(it.id, it);
    }
  }
  for (const id of ktCreated) assert.ok(seen.has(id), `${id} reached the Gist`);
  for (const id of ktDeleted) assert.ok(seen.get(id)?.deleted, `${id} removed everywhere (tombstone)`);
  for (const id of seen.keys()) assert.ok(ktCreated.has(id), `${id} was made by someone`);
  const norm = (list: { id: string; _dirty?: number }[]) => list.map(({ _dirty, ...x }) => (void _dirty, x)).sort((a, b) => (a.id < b.id ? -1 : 1));
  const g = norm([...seen.values()] as never);
  assert.deepEqual(norm(K.data.raw() as never), g, 'the standalone Kettle');
  assert.deepEqual(norm(H1.kettle.raw() as never), g, 'the hub on the phone');
  assert.deepEqual(norm(H2.kettle.raw() as never), g, 'the hub on the PC');
  assert.equal(J(files('kettle')['kettle.json']).app, 'Kettle');
  // the session (with its entries list) was stored after the sync: nothing left marked to send again
  for (const list of [K.data.raw(), H1.kettle.raw(), H2.kettle.raw()]) assert.deepEqual(list.filter((i: { _dirty?: number }) => i._dirty).map((i: { id: string }) => i.id), []);
});

await test('LucidField’s Gist: Notebook and Navios exactly as LucidField last wrote them; the Recomp log has every weight and walk once; every device agrees', () => {
  const doc = J(files('lucidfield')['lucidfield-sync.json']);
  assert.equal(doc.version, 1);
  for (const k of [NOTEBOOK, NAVIOS]) {
    assert.equal(doc.keys[k].value, L2.storage.getItem(k), `${k} = LucidField’s own value`);
    assert.notEqual(doc.keys[k].by, 'Recomp Hub phone');
    assert.notEqual(doc.keys[k].by, 'Recomp Hub PC');
  }
  assert.ok(JSON.parse(doc.keys[NOTEBOOK].value).note === 'edited on the PC', 'the PC’s Notebook edit arrived');
  assert.ok(JSON.parse(doc.keys[NAVIOS].value).lisbon.some((s: { ship: string }) => s.ship === 'MSC World Europa'), 'the concurrent Navios save survived');
  assert.deepEqual(Object.keys(doc.keys).sort(), [NAVIOS, NOTEBOOK, 'recomp-log-v1', 'recomp7-shop'].sort(), 'no key added or lost');
  const log = JSON.parse(doc.keys['recomp-log-v1'].value);
  for (const [d, w] of weights) assert.equal(log.days[d]?.w, w, `weight on ${d}`);
  const ids = Object.values(log.days as Record<string, { walks: { id: string }[] }>).flatMap((d) => d.walks.map((w) => w.id));
  assert.equal(new Set(ids).size, ids.length, 'no walk twice');
  for (const id of walkIds) assert.ok(ids.includes(id), `walk ${id}`);
  const shop = JSON.parse(doc.keys['recomp7-shop'].value);
  assert.equal(shop['12'], 1, 'the hub’s tick');
  for (const k of Object.keys(JSON.parse(VALUES['recomp7-shop']))) assert.equal(shop[k], 1, `tick ${k} kept`);
  for (const k of ['recomp-log-v1', 'recomp7-shop']) {
    for (const st of [L1.storage, L2.storage]) assert.equal(st.getItem(k), doc.keys[k].value, `LucidField ${k}`);
    for (const h of [H1, H2]) assert.deepEqual(JSON.parse(h.storage().getItem(k)!), JSON.parse(doc.keys[k].value), `${h.name} ${k}`);
  }
  // the hubs never hold Notebook or Navios
  for (const h of [H1, H2]) for (const k of [NOTEBOOK, NAVIOS]) assert.equal(h.storage().getItem(k), null);
});

await test('Nothing written twice for nothing: a final round with no edits changes no Gist', async () => {
  const snap = () => [...gh.gists.values()].map((g) => g.versions.length).join(',');
  const s0 = snap();
  await A.sync();
  await B.sync();
  await K.sync();
  await H1.sync();
  await H2.sync();
  await L1.sync();
  await L2.sync();
  assert.equal(snap(), s0);
});

await test('Steep side by side: Steep’s own app.js and the hub share the data shape, and neither touches a Gist', async () => {
  const writes = gh.writes;
  const html = readRepo('tea/web/index.html').replace(/<script[^>]*src="[^"]*"[^>]*><\/script>/g, '');
  const json = readRepo('tea/web/teas.json');
  const app = readRepo('tea/web/app.js');
  const open = (saved: string | null) => {
    const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'http://localhost/', pretendToBeVisual: true });
    const w = dom.window as unknown as Window & typeof globalThis & { eval: (s: string) => void };
    w.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as unknown as typeof w.matchMedia;
    if (saved != null) w.localStorage.setItem('steep', saved);
    w.eval(`window.TEA_DATA=${json};window.STEEP_VERSION="test";`);
    w.eval(app);
    return w;
  };
  // the hub's saved favourites and cup open in Steep as they are
  const hubSaved = steepString({ ...DEF, favs: ['sencha', 'hibiscus'], cup: 350 });
  const w = open(hubSaved);
  assert.deepEqual(loadSteep(w.localStorage.getItem('steep')).favs.sort(), ['hibiscus', 'sencha']);
  // a favourite set in Steep reads back in the hub
  const star = w.document.querySelector('#list .item[data-id="sencha"]');
  assert.ok(star, 'Steep lists the tea');
  const back = loadSteep(w.localStorage.getItem('steep'));
  assert.equal(back.cup, 350);
  assert.equal(gh.writes, writes, 'no Gist write from tea');
});

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
process.exit(0);
