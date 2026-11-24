// Recomp Hub — tests (run in CI before every build; the ShiftClock and Kettle engine tests run after).
//  1. Gist check: expected files, analysis, link/ID/token handling, "Find my Gists".
//  2. The Gist file names still match what the standalone apps write (ShiftClock, Kettle).
//  3. Writes are guarded: only the app's own files, never shrinking or emptying one, read before
//     write, only lucidfield-sync.json in the LucidField Gist, no file or Gist ever deleted.
//     (The Recomp module and LucidField: scripts/recomp.test.ts.)
//  4. Round trips of every real Gist format (read → edit → write → the standalone app's own code
//     still reads it), and a fresh install never empties or overwrites a file.
//  5. English and Portuguese: same keys, every phrase of the Shifts and Workouts screens, every
//     exercise and every line the planning engines write has a Portuguese version.
//  6. Themes: Circadian is the default, unique IDs, readable text in Day and Night.

import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyseGist, cleanId, EXPECTED, findGists, gistKindOf, idProblem, newGistFor, RECOMP_KEYS, tokenProblem } from '../src/lib/gistcheck.ts';
import { contrast, DEFAULT_THEME, GROUPS, MODULES, solid, THEMES } from '../src/lib/themes.ts';
import { checkWrite, guardWrite, GuardError, WRITABLE } from '../src/lib/guard.ts';
import { makeTx } from '../src/lib/txcore.ts';
import { PT_ENGINE } from '../src/i18n/pt-engine.ts';
import { LISTS, PT_PHRASES } from '../src/i18n/pt-phrases.ts';
import { PT_HUB } from '../src/i18n/pt-hub.ts';
import { PT_TRACK } from '../src/i18n/pt-track.ts';
import { PT_RECOMP } from '../src/i18n/pt-recomp.ts';
import { PT_TEA } from '../src/i18n/pt-tea.ts';
import { PT_MEALS } from '../src/i18n/pt-meals.ts';
import { PT_EXERCISES } from '../src/i18n/pt-exercises.ts';
import { planSync as planScSync, hasOwnData as scHasOwn, ROSTER_FILE } from '../src/modules/shiftclock/lib/syncplan.ts';
import { ALERT_LABELS, freshSynced, normaliseSynced } from '../src/modules/shiftclock/lib/syncedsettings.ts';
import { defaultTypes as hubDefaultTypes, type RosterDay } from '../src/modules/shiftclock/lib/models.ts';
import { buildPlan as hubBuildPlan } from '../src/modules/shiftclock/lib/engine.ts';
import { WEEKDAYS, WEEKDAYS_LONG, MONTHS } from '../src/modules/shiftclock/lib/time.ts';
import { planSync as planKtSync, type Stored } from '../src/modules/kettle/lib/syncplan.ts';
import { EQUIP_KINDS, EQUIP_LABEL, FEEL_LABEL, GOAL_LABEL, PATTERNS, SYNC_FILES, type AnyItem, type Kind } from '../src/modules/kettle/lib/models.ts';
import { BAND_COLOURS } from '../src/modules/kettle/lib/equipment.ts';
import { DOW } from '../src/modules/kettle/lib/dates.ts';
import { BUILTIN } from '../src/modules/kettle/lib/exercises.ts';
import { generate as ktGenerate } from '../src/modules/kettle/lib/generator.ts';
import { suggest as ktSuggest } from '../src/modules/kettle/lib/progression.ts';
import { dayInfo as ktDayInfo, parseRoster as hubParseRoster, shiftAdvice as ktShiftAdvice } from '../src/modules/kettle/lib/roster.ts';
import { programmeSession as ktProgrammeSession } from '../src/modules/kettle/lib/programme.ts';
// the standalone apps' own code (their folders in this repository)
import { buildPlan as scBuildPlan } from '../../shiftclock/src/lib/engine.ts';
import { buildRosterFile as scBuildRosterFile } from '../../shiftclock/src/lib/rosterfile.ts';
import { parseRoster as ktParseRoster, dayInfo as standaloneDayInfo } from '../../kettle/src/lib/roster.ts';
import { personalBests, trend, weeklyCounts, sessionsCsv } from '../../kettle/src/lib/stats.ts';
import { nextProgrammeDay } from '../../kettle/src/lib/programme.ts';
import { estimateSec } from '../../kettle/src/lib/generator.ts';
import { BUILTIN as SA_BUILTIN } from '../../kettle/src/lib/exercises.ts';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');

let passed = 0;
const failures: string[] = [];
function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (e) {
    failures.push(name);
    console.log(`  FAIL ${name}\n       ${(e as Error).message.split('\n').join('\n       ')}`);
  }
}

const file = (content: string, extra: Record<string, unknown> = {}) => ({ content, size: content.length, ...extra });
const roster = read('tests/shiftclock-roster.sample.json');

console.log('Gist check');
test('ShiftClock Gist with all files is OK and the roster is read', () => {
  const r = analyseGist('shiftclock', { files: { 'shiftclock-sync.json': file('{"v":1,"records":[]}'), 'shiftclock-roster.json': file(roster), 'shiftclock.json': file('{"app":"ShiftClock"}') } });
  assert.equal(r.state, 'ok');
  assert.ok(r.files.every((f) => f.present));
  assert.deepEqual(r.notes, [{ key: 'note.rosterDays', vars: { n: 14 } }]);
});
test('ShiftClock Gist without the roster file is a problem', () => {
  const r = analyseGist('shiftclock', { files: { 'shiftclock-sync.json': file('{}') } });
  assert.equal(r.state, 'error');
  assert.equal(r.files.find((f) => f.name === 'shiftclock-roster.json')!.remark, 'file.missing');
  assert.equal(r.files.find((f) => f.name === 'shiftclock.json')!.remark, 'file.missing');
});
test('Kettle Gist: kettle.json present, kinds with no data yet are fine', () => {
  const r = analyseGist('kettle', { files: { 'kettle.json': file('{"app":"Kettle"}'), 'sessions.json': file('{"v":1,"kind":"session","items":[]}'), 'walks.json': file('{"v":1,"kind":"walk","items":[]}') } });
  assert.equal(r.state, 'ok');
  assert.equal(r.files.find((f) => f.name === 'body.json')!.remark, 'file.none');
  assert.equal(r.files.filter((f) => f.present).length, 3);
});
test('Kettle Gist without kettle.json but with data files is a warning, not an error', () => {
  const r = analyseGist('kettle', { files: { 'sessions.json': file('{"v":1}') } });
  assert.equal(r.state, 'warn');
});
test('Broken JSON is reported', () => {
  const r = analyseGist('kettle', { files: { 'kettle.json': file('{oops') } });
  assert.equal(r.state, 'error');
  assert.equal(r.files[0].remark, 'file.badJson');
});
test('LucidField Gist: Recomp keys found, Notebook and Navios listed as untouched', () => {
  const doc = { version: 1, keys: { 'bruno-notebook-v2': { value: '[]', t: 1, by: 'pc' }, 'navios-para-fotografar:data': { value: '[]', t: 1, by: 'pc' }, 'recomp-log-v1': { value: '{}', t: 2, by: 'phone' }, 'recomp7-shop': { value: '[]', t: 2, by: 'phone' } } };
  const r = analyseGist('lucidfield', { files: { 'lucidfield-sync.json': file(JSON.stringify(doc)) } });
  assert.equal(r.state, 'ok');
  assert.deepEqual(r.notes[0], { key: 'note.recompKeys', vars: { keys: 'recomp-log-v1, recomp7-shop' } });
  assert.deepEqual(r.notes[1], { key: 'note.otherKeys', vars: { keys: 'bruno-notebook-v2, navios-para-fotografar:data' } });
});
test('LucidField Gist without Recomp data yet is ready', () => {
  const r = analyseGist('lucidfield', { files: { 'lucidfield-sync.json': file('{"version":1,"keys":{"bruno-notebook-v2":{"value":"[]"}}}') } });
  assert.equal(r.state, 'ok');
  assert.equal(r.notes[0].key, 'note.recompMissing');
});
test('A truncated file is read from the separately fetched full text', () => {
  const full = JSON.stringify({ version: 1, keys: { 'recomp-log-v1': { value: '{}' } } });
  const r = analyseGist('lucidfield', { files: { 'lucidfield-sync.json': { size: 2_000_000, truncated: true, content: full.slice(0, 10) } } }, { 'lucidfield-sync.json': full });
  assert.notEqual(r.state, 'error');
  assert.equal(r.notes[0].key, 'note.recompKeys');
});
test('A truncated file without its full text is listed, not judged', () => {
  const r = analyseGist('shiftclock', { files: { 'shiftclock-sync.json': { size: 2_000_000, truncated: true, content: '{"a' }, 'shiftclock-roster.json': file(roster) } });
  assert.equal(r.files[0].remark, 'file.large');
  assert.equal(r.state, 'ok', 'large file is not an error; shiftclock.json is only a note file');
});
test('Unknown extra files are listed separately', () => {
  const r = analyseGist('kettle', { files: { 'kettle.json': file('{}'), 'notes.txt': file('x') } });
  assert.deepEqual(r.other, ['notes.txt']);
});
test('ShiftClock Gist ID typed in the Kettle box is called out', () => {
  const r = analyseGist('kettle', { files: { 'shiftclock.json': file('{}') } });
  assert.equal(r.state, 'error');
  assert.deepEqual(r.notes[0], { key: 'note.wrongApp', vars: { app: 'ShiftClock', box: 'Kettle' } });
});
test('A new, empty ShiftClock Gist is ready (not a problem)', () => {
  const r = analyseGist('shiftclock', { files: { 'shiftclock.json': file('{}') } });
  assert.equal(r.state, 'ok');
  assert.ok(r.notes.some((n) => n.key === 'note.scEmpty'));
  assert.ok(!r.notes.some((n) => n.key === 'note.wrongApp'));
});
test('Gists Connect creates are recognised and pass the check', () => {
  for (const k of ['shiftclock', 'kettle', 'lucidfield'] as const) {
    const g = newGistFor(k);
    const files = Object.fromEntries(Object.entries(g.files).map(([n, c]) => [n, file(c)]));
    assert.equal(gistKindOf({ files }), k, `${k} new Gist recognised`);
    assert.equal(analyseGist(k, { files }).state, 'ok', `${k} new Gist passes`);
  }
  assert.equal(newGistFor('lucidfield').description, 'LucidField sync');
  assert.equal(newGistFor('lucidfield').files['lucidfield-sync.json'], JSON.stringify({ version: 1, keys: {} }));
});
test('Only the two Recomp keys are ever Recomp Hub’s', () => assert.deepEqual(RECOMP_KEYS, ['recomp-log-v1', 'recomp7-shop']));

console.log('IDs, links and tokens');
test('Gist links are reduced to the ID', () => {
  assert.equal(cleanId('https://gist.github.com/bmonte777/0123456789abcdef0123456789abcdef'), '0123456789abcdef0123456789abcdef');
  assert.equal(cleanId(' 0123456789abcdef0123456789abcdef '), '0123456789abcdef0123456789abcdef');
});
test('Gist ID and token checks', () => {
  assert.equal(idProblem(''), 'err.noId');
  assert.equal(idProblem('not-an-id'), 'err.idBad');
  assert.equal(idProblem('0123456789abcdef0123456789abcdef'), null);
  assert.equal(tokenProblem(''), 'err.noToken');
  assert.equal(tokenProblem('0123456789abcdef0123456789abcdef'), 'err.tokenIsId');
  assert.equal(tokenProblem('hello'), 'err.tokenBad');
  assert.equal(tokenProblem('github_pat_abc'), null);
  assert.equal(tokenProblem('ghp_abc'), null);
});
test('Find my Gists recognises each app by its files', () => {
  const list = [
    { id: 'aaa1', description: 'x', files: { 'kettle.json': {}, 'sessions.json': {} } },
    { id: 'bbb2', description: 'ShiftClock sync', files: { 'shiftclock-sync.json': {}, 'shiftclock-roster.json': {} } },
    { id: 'ccc3', description: 'LucidField sync', files: { 'lucidfield-sync.json': {} } },
    { id: 'ddd4', description: 'old', files: { 'shiftclock-sync.json': {} } },
    { id: 'eee5', description: 'notes', files: { 'readme.md': {} } },
  ];
  assert.deepEqual(findGists(list), { kettle: 'aaa1', shiftclock: 'bbb2', lucidfield: 'ccc3' });
  assert.equal(gistKindOf({ files: { 'readme.md': {} } }), null);
  assert.equal(gistKindOf({ files: { 'shiftclock.json': {} } }), 'shiftclock');
});

console.log('Same files as the standalone apps');
test('Kettle per-kind files match kettle/src/lib/models.ts SYNC_FILES', () => {
  const src = readFileSync(join(root, '../kettle/src/lib/models.ts'), 'utf8');
  const block = /SYNC_FILES[^{]*\{([^}]*)\}/.exec(src)![1];
  const names = [...block.matchAll(/'([\w-]+\.json)'/g)].map((m) => m[1]).sort();
  const ours = EXPECTED.kettle.filter((e) => e.need === 'perKind').map((e) => e.name).sort();
  assert.deepEqual(ours, names);
  assert.ok(readFileSync(join(root, '../kettle/src/lib/sync.svelte.ts'), 'utf8').includes("out['kettle.json']"));
});
test('ShiftClock files match shiftclock/src/lib/sync.svelte.ts', () => {
  const src = readFileSync(join(root, '../shiftclock/src/lib/sync.svelte.ts'), 'utf8');
  assert.ok(src.includes("SYNC_FILE = 'shiftclock-sync.json'"));
  assert.ok(src.includes("ROSTER_FILE = 'shiftclock-roster.json'"));
  assert.ok(src.includes("'shiftclock.json'"));
  assert.deepEqual(EXPECTED.shiftclock.map((e) => e.name), ['shiftclock-sync.json', 'shiftclock-roster.json', 'shiftclock.json']);
});
test('LucidField file name is lucidfield-sync.json (www/shared/sync.js)', () => assert.deepEqual(EXPECTED.lucidfield.map((e) => e.name), ['lucidfield-sync.json']));

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
const srcFiles = walk(join(root, 'src')).filter((p) => /\.(ts|svelte)$/.test(p));
const fx = (name: string) => readFileSync(join(root, 'tests/fixtures', name), 'utf8');
const SC_FILES = ['shiftclock-sync.json', 'shiftclock-roster.json', 'shiftclock.json'];
const KT_FILES = [...Object.values(SYNC_FILES), 'kettle.json'];
const gistOf = (names: string[]) => Object.fromEntries(names.map((n) => [n, { content: fx(n) }]));
const textsOf = (names: string[]) => Object.fromEntries(names.map((n) => [n, fx(n)]));
const NOW = new Date(Date.UTC(2026, 10, 16, 12));

console.log('Writes are guarded');
test('github.ts: reads, creating a new Gist, and replacing file contents — never deleting', () => {
  const src = read('src/lib/github.ts').replace(/\/\/.*$/gm, '');
  for (const w of ["'PUT'", "'DELETE'"]) assert.ok(!src.includes(w), `github.ts contains ${w}`);
  assert.deepEqual([...src.matchAll(/method: '(\w+)'/g)].map((m) => m[1]).sort(), ['PATCH', 'POST']);
  assert.ok(/updateGistFiles[\s\S]*\[n, \{ content \}\]/.test(src), 'every written file carries content (null would delete it)');
});
test('Only gistio.ts edits a Gist, and it runs the guard first, after a read of the same Gist', () => {
  for (const f of srcFiles) {
    const src = readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '');
    if (f.endsWith('github.ts') || f.endsWith('gistio.ts')) continue;
    assert.ok(!/updateGistFiles\(/.test(src), `${f} edits a Gist directly`);
    assert.ok(!/method:\s*['"](PATCH|PUT|DELETE)/.test(src), `${f} sends an edit request`);
  }
  const io = read('src/lib/gistio.ts');
  const w = io.slice(io.indexOf('export async function writeGist'));
  assert.ok(w.indexOf('lastRead[kind]') < w.indexOf('guardWrite(') && w.indexOf('guardWrite(') < w.indexOf('updateGistFiles('), 'read check → guard → write');
  assert.ok(/pull before push/.test(w));
  assert.ok(/files are never deleted/.test(w));
});
test('A Gist is only created for an app that has none (Connect)', () => {
  const src = read('src/lib/synccheck.svelte.ts');
  assert.equal((src.match(/createGist\(/g) || []).length, 1);
  assert.ok(/if \(!id\) \{\s*const g = newGistFor\(k\);\s*id = \(await createGist\(/.test(src));
});
test('The modules write through the hub: ShiftClock → its Gist, Kettle → its Gist, Recomp → only lucidfield-sync.json', () => {
  assert.ok(read('src/modules/shiftclock/lib/github.ts').includes("writeShared('shiftclock', files)"));
  assert.ok(read('src/modules/kettle/lib/github.ts').includes("writeShared('kettle', files)"));
  assert.ok(read('src/modules/recomp/lib/sync.svelte.ts').includes("writeGist('lucidfield', { [FILE]: text }"));
  assert.deepEqual(WRITABLE.lucidfield, ['lucidfield-sync.json']);
  assert.ok(checkWrite('lucidfield', 'notebook.json', undefined, '{}'));
  // the LucidField guard itself is tested in scripts/recomp.test.ts
});
test('No new Gist files: only the names the standalone apps write', () => {
  assert.deepEqual(WRITABLE.shiftclock, EXPECTED.shiftclock.map((e) => e.name));
  assert.deepEqual([...WRITABLE.kettle].sort(), EXPECTED.kettle.map((e) => e.name).sort());
  assert.ok(checkWrite('shiftclock', 'notes.json', undefined, '{}'));
  assert.ok(checkWrite('kettle', 'shiftclock-roster.json', undefined, '{}'));
});
test('Guard: a ShiftClock sync file can grow, but never lose a day or a shift type', () => {
  const before = fx('shiftclock-sync.json');
  const doc = JSON.parse(before);
  assert.equal(checkWrite('shiftclock', 'shiftclock-sync.json', before, before), null);
  const lessDays = { ...doc, days: doc.days.slice(1) };
  assert.match(checkWrite('shiftclock', 'shiftclock-sync.json', before, JSON.stringify(lessDays))!, /would drop 1 roster days/);
  const lessTypes = { ...doc, types: doc.types.slice(1) };
  assert.match(checkWrite('shiftclock', 'shiftclock-sync.json', before, JSON.stringify(lessTypes))!, /shift types/);
  const empty = { v: 1, days: [], types: [], settings: doc.settings };
  assert.ok(checkWrite('shiftclock', 'shiftclock-sync.json', before, JSON.stringify(empty)));
  assert.equal(checkWrite('shiftclock', 'shiftclock-sync.json', undefined, JSON.stringify(empty)), null, 'a new file may start empty');
  assert.ok(checkWrite('shiftclock', 'shiftclock-sync.json', before, '{not json'));
  assert.ok(checkWrite('shiftclock', 'shiftclock-sync.json', before, '{"v":2}'));
});
test('Guard: the roster file is never emptied; Kettle files never lose an item', () => {
  const r = fx('shiftclock-roster.json');
  const emptied = { ...JSON.parse(r), days: [] };
  assert.equal(checkWrite('shiftclock', 'shiftclock-roster.json', r, JSON.stringify(emptied)), 'would empty the roster');
  const s = fx('sessions.json');
  const doc = JSON.parse(s);
  assert.equal(checkWrite('kettle', 'sessions.json', s, s), null);
  const lost = { ...doc, items: doc.items.filter((i: AnyItem) => i.id !== 'ss_0') };
  assert.match(checkWrite('kettle', 'sessions.json', s, JSON.stringify(lost))!, /would drop 1 items/);
  const tomb = { ...doc, items: doc.items.map((i: AnyItem) => (i.id === 'ss_0' ? { ...i, deleted: true, updatedAt: i.updatedAt + 1 } : i)) };
  assert.equal(checkWrite('kettle', 'sessions.json', s, JSON.stringify(tomb)), null, 'a deletion travels as a tombstone');
  const purged = { ...doc, items: doc.items.filter((i: AnyItem) => i.id !== 'ss_gone') };
  assert.equal(checkWrite('kettle', 'sessions.json', s, JSON.stringify(purged), Date.UTC(2027, 5, 1)), null, 'old tombstones may be purged, as Kettle does');
  assert.ok(checkWrite('kettle', 'sessions.json', s, JSON.stringify({ v: 1, kind: 'body', items: doc.items })), 'kind must match the file');
  assert.throws(() => guardWrite('kettle', { 'sessions.json': JSON.stringify(lost) }, { 'sessions.json': s }), GuardError);
});

console.log('Round trips: ShiftClock Gist');
const scFresh = () => ({ days: {} as Record<string, RosterDay>, types: hubDefaultTypes(1), settings: freshSynced(), dirty: false });
const scOpts = { normalise: normaliseSynced, device: 'Phone', now: NOW };
test('Read: a new device takes the whole roster, the customised shift types and the settings', () => {
  const p = planScSync(scFresh(), gistOf(SC_FILES), scOpts);
  const doc = JSON.parse(fx('shiftclock-sync.json'));
  assert.equal(Object.keys(p.days).length, doc.days.length);
  assert.equal(p.types.find((t) => t.id === 'n')!.start, '22:00', 'the Gist’s customised Night type wins over the fresh defaults');
  assert.equal(p.remoteSettings!.plan.caffeineCutoffH, 7);
  assert.equal(p.writes, null, 'nothing new on this device, so nothing is written');
});
test('Edit → write → the standalone ShiftClock and Kettle still read it', () => {
  const first = planScSync(scFresh(), gistOf(SC_FILES), scOpts);
  const days = { ...first.days, '2026-11-25': { date: '2026-11-25', typeId: 'n', src: 'manual' as const, note: 'swap with Ana', updatedAt: Date.UTC(2026, 10, 16) } };
  const p = planScSync({ days, types: first.types, settings: first.remoteSettings!, dirty: true }, gistOf(SC_FILES), scOpts);
  assert.ok(p.writes, 'the edit is written');
  assert.deepEqual(Object.keys(p.writes!).sort(), [...SC_FILES].sort());
  guardWrite('shiftclock', p.writes!, textsOf(SC_FILES));
  // the standalone ShiftClock reads the sync file: per-record days/types + settings, and plans from it
  const doc = JSON.parse(p.writes!['shiftclock-sync.json']);
  assert.equal(doc.v, 1);
  assert.equal(doc.days.find((d: RosterDay) => d.date === '2026-11-25').note, 'swap with Ana');
  assert.ok(doc.days.some((d: RosterDay) => d.date === '2026-11-20' && d.deleted), 'tombstones are kept');
  const sDays = Object.fromEntries(doc.days.map((d: RosterDay) => [d.date, d]));
  const sInput = { days: sDays, types: Object.fromEntries(doc.types.map((t: { id: string }) => [t.id, t])), plan: doc.settings.plan };
  const plans = scBuildPlan(sInput, '2026-11-01', '2026-11-30');
  assert.equal(plans.length, 30);
  assert.ok(plans.find((x) => x.date === '2026-11-25')!.items.some((i) => i.kind === 'shift'));
  assert.equal(JSON.stringify(scBuildRosterFile(sInput, doc.types).days), JSON.stringify(JSON.parse(p.writes!['shiftclock-roster.json']).days), 'the roster file is what ShiftClock itself would write');
  // the standalone Kettle reads the roster file with its own parser
  const r = ktParseRoster(p.writes!['shiftclock-roster.json']);
  assert.equal(r.days.get('2026-11-25')!.category, 'night');
  assert.ok(standaloneDayInfo(r, '2026-11-26').afterNight || r.days.get('2026-11-26') != null);
  assert.equal(JSON.parse(p.writes!['shiftclock.json']).app, 'ShiftClock');
});
test('The hub engine and the standalone engine plan the same day the same way', () => {
  const doc = JSON.parse(fx('shiftclock-sync.json'));
  const input = { days: Object.fromEntries(doc.days.map((d: RosterDay) => [d.date, d])), types: Object.fromEntries(doc.types.map((t: { id: string }) => [t.id, t])), plan: doc.settings.plan };
  assert.equal(JSON.stringify(hubBuildPlan(input, '2026-11-01', '2026-11-14')), JSON.stringify(scBuildPlan(input, '2026-11-01', '2026-11-14')));
});
test('Workouts reads the same roster in memory as the standalone Kettle reads from the file', () => {
  const f = fx('shiftclock-roster.json');
  const a = hubParseRoster(JSON.parse(f));
  const b = ktParseRoster(f);
  assert.equal(a.days.size, b.days.size);
  assert.equal(JSON.stringify(ktDayInfo(a, '2026-11-06')), JSON.stringify(standaloneDayInfo(b, '2026-11-06')));
});

console.log('Round trips: Kettle Gist');
test('Read: a new device takes every item of every kind (tombstones too) and writes nothing', () => {
  const p = planKtSync([], gistOf(KT_FILES), { device: 'Phone', now: NOW });
  const total = Object.values(SYNC_FILES).reduce((n, f) => n + JSON.parse(fx(f)).items.length, 0);
  assert.equal(p.toApply.length, total);
  assert.equal(p.writes, null);
});
test('Edit → write → the standalone Kettle still reads it', () => {
  const first = planKtSync([], gistOf(KT_FILES)).merged;
  const edited: Stored[] = first.map((i) => (i.id === 'bd_4' ? { ...(i as AnyItem), weightKg: 86.1, updatedAt: (i as AnyItem).updatedAt + 1, _dirty: 1 } as Stored : i));
  const p = planKtSync(edited, gistOf(KT_FILES), { device: 'Phone', now: NOW });
  assert.deepEqual(Object.keys(p.writes!).sort(), ['body.json', 'kettle.json'], 'only the changed kind is written');
  assert.deepEqual(p.cleared, ['bd_4']);
  guardWrite('kettle', p.writes!, textsOf(KT_FILES));
  const body = JSON.parse(p.writes!['body.json']);
  assert.equal(body.v, 1);
  assert.equal(body.kind, 'body');
  assert.ok(!body.items.some((i: Stored) => '_dirty' in i), 'local marks are not written');
  // the standalone Kettle's own code accepts every file
  const t = trend(body.items, 'weightKg');
  assert.ok(t && t.points.length === 5);
  const sessions = JSON.parse(fx('sessions.json')).items.filter((x: AnyItem) => !x.deleted);
  const eq = JSON.parse(fx('equipment.json')).items[0];
  const lib = new Map(SA_BUILTIN.map((e) => [e.id, e]));
  assert.ok(personalBests(sessions, eq, lib).length >= 1);
  assert.equal(weeklyCounts(sessions, 12, '2026-11-16').length, 12);
  assert.ok(sessionsCsv(sessions, eq, lib).split('\n').length > 2);
  const prog = JSON.parse(fx('programmes.json')).items[0];
  assert.ok(nextProgrammeDay(prog, sessions, '2026-11-16').day >= 0);
  const tpl = JSON.parse(fx('templates.json')).items[0];
  assert.ok(estimateSec(tpl.plan, lib) > 0);
});
test('A deletion is written as a tombstone, as Kettle does', () => {
  const first = planKtSync([], gistOf(KT_FILES)).merged;
  const edited = first.map((i) => (i.id === 'wk_1' ? ({ ...(i as AnyItem), deleted: true, updatedAt: (i as AnyItem).updatedAt + 1, _dirty: 1 } as Stored) : i));
  const p = planKtSync(edited, gistOf(KT_FILES));
  const walks = JSON.parse(p.writes!['walks.json']).items;
  assert.equal(walks.length, 1);
  assert.equal(walks[0].deleted, true);
  guardWrite('kettle', p.writes!, textsOf(KT_FILES));
});

console.log('A fresh install never empties or overwrites a file');
test('ShiftClock: a new device with nothing of its own writes nothing to a Gist that has data', () => {
  assert.equal(scHasOwn({}, hubDefaultTypes(1), freshSynced()), false);
  assert.equal(planScSync(scFresh(), gistOf(SC_FILES), scOpts).writes, null);
});
test('ShiftClock: a new device writes nothing to the empty Gist Connect created either', () => {
  assert.equal(planScSync(scFresh(), { 'shiftclock.json': { content: '{"app":"ShiftClock","v":1}' } }, scOpts).writes, null);
});
test('ShiftClock: the fresh defaults can never replace customised shift types', () => {
  const p = planScSync({ ...scFresh(), dirty: true }, gistOf(SC_FILES), scOpts);
  const doc = JSON.parse(fx('shiftclock-sync.json'));
  for (const t of p.types) assert.ok(t.updatedAt >= doc.types.find((x: { id: string }) => x.id === t.id).updatedAt);
  if (p.writes) guardWrite('shiftclock', p.writes, textsOf(SC_FILES));
});
test('ShiftClock: an unreadable sync file stops the sync instead of being overwritten', () => {
  assert.throws(() => planScSync({ ...scFresh(), dirty: true }, { 'shiftclock-sync.json': { content: '{broken' } }, scOpts), /could not be read/);
});
test('Kettle: a new device writes nothing, to a full Gist or to the empty one Connect created', () => {
  assert.equal(planKtSync([], gistOf(KT_FILES)).writes, null);
  assert.equal(planKtSync([], { 'kettle.json': { content: '{"app":"Kettle"}' } }).writes, null);
});
test('Kettle: an unreadable file stops the sync instead of being overwritten', () => {
  assert.throws(() => planKtSync([{ id: 'x', kind: 'body', createdAt: 1, updatedAt: 2, date: '2026-11-16', weightKg: 80, _dirty: 1 } as Stored], { 'body.json': { content: '{oops' } }), /could not be read/);
});
test('A device that pulls first and then pushes only ever grows each file', () => {
  const sc = planScSync({ days: { '2027-01-01': { date: '2027-01-01', typeId: 'm', updatedAt: Date.UTC(2026, 10, 16) } }, types: hubDefaultTypes(1), settings: freshSynced(), dirty: true }, gistOf(SC_FILES), scOpts);
  assert.ok(sc.writes);
  guardWrite('shiftclock', sc.writes!, textsOf(SC_FILES));
  assert.equal(JSON.parse(sc.writes!['shiftclock-sync.json']).days.length, JSON.parse(fx('shiftclock-sync.json')).days.length + 1);
  const kt = planKtSync([{ id: 'bd_new', kind: 'body', createdAt: 1, updatedAt: Date.UTC(2026, 10, 16), date: '2026-11-16', weightKg: 85.9, _dirty: 1 } as Stored], gistOf(KT_FILES));
  guardWrite('kettle', kt.writes!, textsOf(KT_FILES));
  assert.equal(JSON.parse(kt.writes!['body.json']).items.length, 6);
});

console.log('English and Portuguese');
const i18n = read('src/lib/i18n.svelte.ts');
const enBlock = i18n.slice(i18n.indexOf('const en = {'), i18n.indexOf('type Key'));
const ptBlock = i18n.slice(i18n.indexOf('const pt: Record'), i18n.indexOf('export const DICT'));
const keysOf = (b: string) => [...b.matchAll(/^\s+'([\w.\-]+)':/gm)].map((m) => m[1]);
const enKeys = new Set(keysOf(enBlock));
test('Both languages have the same keys', () => {
  const pt = keysOf(ptBlock);
  assert.ok(enKeys.size > 100);
  assert.deepEqual([...pt].sort(), [...enKeys].sort());
});
test('Every key the screens use exists (including built ones)', () => {
  const used = new Set<string>();
  for (const f of walk(join(root, 'src')).filter((p) => /\.(ts|svelte)$/.test(p))) {
    for (const m of readFileSync(f, 'utf8').matchAll(/\bt\('([\w.\-]+)'/g)) if (!m[1].endsWith('.')) used.add(m[1]);
  }
  for (const m of MODULES) used.add('nav.' + m);
  for (const m of MODULES.filter((x) => x !== 'today')) used.add(`mod.${m}.desc`);
  for (const g of GROUPS) used.add('settings.group.' + g);
  for (const m of ['auto', 'day', 'night']) used.add('mode.' + m);
  for (const k of ['shiftclock', 'kettle', 'lucidfield'] as const) {
    used.add('gist.' + k);
    for (const e of EXPECTED[k]) used.add('file.' + e.name);
  }
  for (const s of ['ok', 'warn', 'error']) used.add('status.' + s);
  const missing = [...used].filter((k) => !enKeys.has(k));
  assert.deepEqual(missing, []);
});
test('Every message key the Gist check can produce exists', () => {
  const src = read('src/lib/gistcheck.ts') + read('src/lib/synccheck.svelte.ts');
  const keys = [...src.matchAll(/'((?:err|note|file|ok|warn|find)\.[\w.\-]+)'/g)].map((m) => m[1]);
  assert.deepEqual(keys.filter((k) => !enKeys.has(k)), []);
});

console.log('Shifts and Workouts in Portuguese');
const literal = new Set<string>();
for (const f of srcFiles) for (const m of readFileSync(f, 'utf8').matchAll(/\bL\(\s*'((?:\\.|[^'\\])*)'/g)) literal.add(m[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\'));
// labels that reach L() from lists in the code
const listLabels = new Set<string>([
  ...WEEKDAYS, ...WEEKDAYS_LONG, ...MONTHS, ...DOW, ...Object.values(GOAL_LABEL), ...Object.values(EQUIP_LABEL), ...Object.values(FEEL_LABEL),
  ...PATTERNS, ...EQUIP_KINDS, ...BAND_COLOURS.map((b) => b.colour), ...Object.values(ALERT_LABELS), 'low', 'normal', 'high', 'Low', 'Normal', 'High',
]);
for (const f of srcFiles.filter((p) => p.includes('/modules/'))) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(/\['[\w-]+', '([A-Z][^']+)'\]/g)) listLabels.add(m[1]);
  // SW: switch-over labels; intensity names
  for (const b of src.matchAll(/const SW: Record<string, string> = \{([^}]*)\}/g)) for (const m of b[1].matchAll(/: '([^']+)'/g)) listLabels.add(m[1]);
  for (const b of src.matchAll(/\{L\(\[([^\]]+)\]\[/g)) for (const m of b[1].matchAll(/'([^']+)'/g)) listLabels.add(m[1]);
}
for (const m of read('src/ui/SubNav.svelte').matchAll(/\['[\w-]+', '([^']+)'/g)) listLabels.add(m[1]);
test('Every phrase on the Shifts and Workouts screens has Portuguese', () => {
  assert.ok(literal.size > 600, `only ${literal.size} phrases found`);
  // Recomp's phrases are in pt-recomp.ts and Tea's in pt-tea.ts (checked line by line in
  // scripts/recomp.test.ts and scripts/tea.test.ts)
  const missing = [...literal, ...listLabels].filter((k) => !(k in PT_PHRASES) && !(k in PT_RECOMP) && !(k in PT_TEA) && !(k in PT_MEALS) && !(k in PT_HUB) && !(k in PT_TRACK));
  assert.deepEqual(missing, []);
});
test('No Portuguese line is left over', () => {
  const ptScreens = read('src/i18n/pt-phrases.ts');
  const block = ptScreens.slice(ptScreens.indexOf('const SCREENS'), ptScreens.indexOf('export const LISTS'));
  const keys = [...block.matchAll(/^\s+(?:'((?:\\.|[^'\\])*)'|"([^"]*)"|(\w+)): '/gm)].map((m) => (m[1] ?? m[2] ?? m[3]).replace(/\\'/g, "'"));
  assert.ok(keys.length > 600);
  assert.deepEqual(keys.filter((k) => !literal.has(k) && !listLabels.has(k)), []);
  assert.deepEqual(Object.keys(LISTS).filter((k) => !listLabels.has(k)), []);
});
test('Every built-in exercise (name, muscles, cues, mistakes, easier/harder) has Portuguese', () => {
  const ids = new Set(BUILTIN.map((e) => e.id));
  const need = new Set<string>();
  for (const e of BUILTIN) {
    need.add(e.name);
    e.muscles.forEach((m) => need.add(m));
    e.cues.forEach((c) => need.add(c));
    e.mistakes.forEach((c) => need.add(c));
    for (const x of [e.easier, e.harder]) if (x && !ids.has(x)) need.add(x);
  }
  assert.deepEqual([...need].filter((k) => !(k in PT_PHRASES)), []);
  assert.deepEqual(Object.keys(PT_EXERCISES).filter((k) => !need.has(k)), []);
});
const ptTx = makeTx(PT_PHRASES, PT_ENGINE);
const SAME = /^[\d\s:–·.,×/+()%-]*$/;
test('Every line ShiftClock’s planner writes comes out in Portuguese', () => {
  const doc = JSON.parse(fx('shiftclock-sync.json'));
  const input = { days: Object.fromEntries(doc.days.map((d: RosterDay) => [d.date, d])), types: Object.fromEntries(doc.types.map((t: { id: string }) => [t.id, t])), plan: doc.settings.plan };
  const seen = new Set<string>();
  for (const p of hubBuildPlan(input, '2026-11-01', '2026-12-10')) {
    seen.add(p.shiftLabel);
    for (const it of p.items) {
      seen.add(it.title);
      seen.add(it.why);
      for (const a of it.alerts || []) (seen.add(a.title), seen.add(a.body));
    }
  }
  const bad = [...seen].filter((x) => x && !SAME.test(x) && ptTx(x) === x);
  assert.ok(seen.size > 60, `only ${seen.size} lines`);
  assert.deepEqual(bad, []);
});
test('Every line Kettle’s generator, progression and roster advice write comes out in Portuguese', () => {
  const eq = JSON.parse(fx('equipment.json')).items[0];
  const seen = new Set<string>();
  const roster = hubParseRoster(JSON.parse(fx('shiftclock-roster.json')));
  for (const goal of Object.keys(GOAL_LABEL) as (keyof typeof GOAL_LABEL)[])
    for (const energy of ['low', 'normal', 'high'] as const)
      for (const place of ['home', 'outdoors'] as const)
        for (const minutes of [20, 40]) {
          const plan = ktGenerate({ goal, minutes, place, energy, eq, library: BUILTIN, seed: `${goal}${energy}${place}${minutes}`, recent: [], history: new Map() });
          seen.add(plan.title);
          (plan.why || []).forEach((w) => seen.add(w));
          for (const b of plan.blocks) {
            seen.add(b.name);
            for (const it of b.items) if (it.note) seen.add(it.note);
          }
          for (const d of ['2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07']) {
            const info = ktDayInfo(roster, d);
            if (info.label) seen.add(info.label);
            ktShiftAdvice(info, { goal, minutes, energy }).notes.forEach((n) => seen.add(n));
          }
        }
  for (const ex of BUILTIN.slice(0, 40)) {
    seen.add(ktSuggest(ex, eq, 'home', []).reason);
    for (const feel of ['easy', 'right', 'hard'] as const) {
      const h = [{ at: 1, entry: { exId: ex.id, name: ex.name, pattern: ex.pattern, sets: [{ reps: 12, secs: 30, load: { kg: 16 }, at: 1 }], feel } }];
      seen.add(ktSuggest(ex, eq, 'home', h).reason);
    }
  }
  const prog = JSON.parse(fx('programmes.json')).items[0];
  for (const w of [0, 3]) {
    const s = ktProgrammeSession(prog, w, 0, { eq, library: BUILTIN, history: new Map() });
    seen.add(s.title);
    (s.why || []).forEach((x) => seen.add(x));
  }
  for (const d of prog.days) seen.add(d.name);
  const bad = [...seen].filter((x) => x && !SAME.test(x) && ptTx(x) === x && !x.startsWith(prog.name));
  assert.ok(seen.size > 40, `only ${seen.size} lines`);
  assert.deepEqual(bad, []);
});

console.log('Themes');
test('Circadian is the default; Hub, ShiftClock and Kettle themes are all there with unique IDs', () => {
  const ids = THEMES.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(DEFAULT_THEME, 'circadian');
  assert.equal(THEMES[0].id, 'circadian');
  assert.ok(read('src/lib/settings.svelte.ts').includes("theme: 'circadian'"));
  assert.deepEqual(THEMES.filter((t) => t.group === 'hub').map((t) => t.id), ['circadian', 'hub']);
  assert.equal(THEMES.filter((t) => t.group === 'shiftclock').length, 5);
  assert.equal(THEMES.filter((t) => t.group === 'kettle').length, 5);
});
test('Circadian uses the mockup’s tokens, fonts, sun-path clock and gold night accent', () => {
  const c = THEMES[0];
  const page = read('docs/design-directions.html');
  for (const tok of ['#EEF2F9', '#18213D', '#3F4FC9', '#4F55CF', '#E2572F', '#12846E', '#B47C00', '#A3508D']) assert.ok(page.includes(tok) && JSON.stringify(c.day).includes(tok), `day ${tok}`);
  for (const tok of ['#070B1C', '#E9ECF8', '#FFC857', '#FFD27A', '#9AA2FF', '#FF8A63', '#4FD8B8', '#E59AD2']) assert.ok(page.includes(tok) && JSON.stringify(c.night).includes(tok), `night ${tok}`);
  assert.equal(c.night.accent, '#FFC857');
  assert.ok(c.fontDisplay.includes('Unbounded') && c.fontUi.includes('Manrope'));
  assert.equal(c.clock, 'sunpath');
  assert.equal(c.deco, 'circadian');
  const main = read('src/main.ts');
  assert.ok(main.includes("@fontsource-variable/unbounded") && main.includes("@fontsource-variable/manrope"), 'fonts bundled');
  const css = read('src/app.css');
  assert.ok(/html\[data-deco='circadian'\] \.sky \{/.test(css) && /backdrop-filter/.test(css), 'sky band and frosted cards');
});
test('Body text is readable on every theme, Day and Night (4.5:1)', () => {
  const bad: string[] = [];
  for (const t of THEMES)
    for (const [mode, p] of [['day', t.day], ['night', t.night]] as const) {
      const surface = solid(p.surface, p.bg);
      if (contrast(p.text, p.bg) < 4.5) bad.push(`${t.id}/${mode} text ${contrast(p.text, p.bg).toFixed(2)}`);
      if (contrast(p.text, surface) < 4.5) bad.push(`${t.id}/${mode} text on surface ${contrast(p.text, surface).toFixed(2)}`);
    }
  assert.deepEqual(bad, []);
});
test('Circadian and Hub: muted text, accent buttons and module colours are readable', () => {
  for (const t of THEMES.slice(0, 2))
    for (const p of [t.day, t.night]) {
      const surface = solid(p.surface, p.bg);
      assert.ok(contrast(p.muted, surface) >= 4.5, `${t.id} muted`);
      assert.ok(contrast(p.onAccent, p.accent) >= 4.5, `${t.id} accent button`);
      assert.ok(contrast(p.accentText, surface) >= 4.5, `${t.id} accent text`);
      for (const [m, c] of Object.entries(p.mod)) assert.ok(contrast(c, p.surface2) >= 3, `${t.id} module ${m} icon`);
    }
});
test('Circadian sky: header text is readable on every sky, in Day and in Night', async () => {
  const src = read('src/lib/sky.svelte.ts');
  for (const m of src.matchAll(/(dawn|day|dusk|night): \{ sky: [^}]*?ink: '(#[0-9A-F]{6})'/gi)) {
    const stops = [...m[0].matchAll(/#[0-9A-F]{6}/gi)].map((x) => x[0]).filter((x) => x.toUpperCase() !== m[2].toUpperCase()).slice(0, 2);
    for (const st of stops) assert.ok(contrast(m[2], st) >= 4.5, `${m[1]} ink ${m[2]} on ${st}: ${contrast(m[2], st).toFixed(2)}`);
  }
});

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
