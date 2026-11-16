// Recomp Hub — Phase 0 tests (run in CI before every build).
//  1. Read-only Gist check: expected files, analysis, link/ID/token handling, "Find my Gists".
//  2. The Gist file names still match what the standalone apps write (ShiftClock, Kettle).
//  3. Phase 0 writes nothing: no write method anywhere in the GitHub code.
//  4. English and Portuguese have the same keys, and every key the screens use exists.
//  5. Themes: unique IDs, all three groups present, readable text in Day and Night.

import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyseGist, cleanId, EXPECTED, findGists, gistKindOf, idProblem, newGistFor, RECOMP_KEYS, tokenProblem } from '../src/lib/gistcheck.ts';
import { contrast, GROUPS, MODULES, THEMES } from '../src/lib/themes.ts';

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

console.log('Phase 0 never edits or deletes a Gist');
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
test('github.ts only reads, plus creating a new Gist', () => {
  const src = read('src/lib/github.ts').replace(/\/\/.*$/gm, '');
  for (const w of ["'PATCH'", "'PUT'", "'DELETE'"]) assert.ok(!src.includes(w), `github.ts contains ${w}`);
  const posts = [...src.matchAll(/method: '(\w+)'/g)].map((m) => m[1]);
  assert.deepEqual(posts, ['POST'], 'the only write is one POST');
  assert.ok(/http\(API \+ '\/gists', \{ method: 'POST'/.test(src), 'and it creates a Gist (POST /gists), nothing else');
});
test('A Gist is only created for an app that has none', () => {
  const src = read('src/lib/synccheck.svelte.ts');
  assert.equal((src.match(/createGist\(/g) || []).length, 1);
  assert.ok(/if \(!id\) \{\s*const g = newGistFor\(k\);\s*id = \(await createGist\(/.test(src));
});
test('No screen or module sends a write request (except creating a Gist in github.ts)', () => {
  for (const f of walk(join(root, 'src')).filter((p) => /\.(ts|svelte)$/.test(p) && !p.endsWith('platform.ts') && !p.endsWith('github.ts'))) {
    const src = readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '');
    assert.ok(!/method:\s*['"](PATCH|POST|PUT|DELETE)/.test(src), `${f} sends a write request`);
    assert.ok(!/writeGist|updateGist|deleteGist/.test(src), `${f} mentions a Gist editor`);
  }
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

console.log('Themes');
test('Hub, ShiftClock and Kettle themes are all there with unique IDs', () => {
  const ids = THEMES.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(THEMES.filter((t) => t.group === 'hub').length, 1);
  assert.equal(THEMES.filter((t) => t.group === 'shiftclock').length, 5);
  assert.equal(THEMES.filter((t) => t.group === 'kettle').length, 5);
  assert.equal(THEMES[0].id, 'hub');
});
test('Body text is readable on every theme, Day and Night (4.5:1)', () => {
  const bad: string[] = [];
  for (const t of THEMES)
    for (const [mode, p] of [['day', t.day], ['night', t.night]] as const) {
      if (contrast(p.text, p.bg) < 4.5) bad.push(`${t.id}/${mode} text ${contrast(p.text, p.bg).toFixed(2)}`);
      if (contrast(p.text, p.surface) < 4.5) bad.push(`${t.id}/${mode} text on surface ${contrast(p.text, p.surface).toFixed(2)}`);
    }
  assert.deepEqual(bad, []);
});
test('Hub starter look: muted text, accent buttons and module colours are readable', () => {
  const t = THEMES[0];
  for (const p of [t.day, t.night]) {
    assert.ok(contrast(p.muted, p.surface) >= 4.5, 'muted');
    assert.ok(contrast(p.onAccent, p.accent) >= 4.5, 'accent button');
    assert.ok(contrast(p.accentText, p.surface) >= 4.5, 'accent text');
    for (const [m, c] of Object.entries(p.mod)) assert.ok(contrast(c, p.surface2) >= 3, `module ${m} icon`);
  }
});

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
