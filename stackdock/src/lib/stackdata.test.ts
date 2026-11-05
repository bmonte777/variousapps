import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Entry } from './types.ts';
import {
  baseName,
  displayName,
  formatSize,
  loadStack,
  makeStack,
  mergeEntries,
  normalizeSettings,
  sortEntries,
} from './stackdata.ts';

const e = (name: string, over: Partial<Entry> = {}): Entry => ({
  name,
  path: `C:\\x\\${name}`,
  isDir: false,
  modified: 0,
  size: 0,
  ext: name.includes('.') ? name.split('.').pop()!.toLowerCase() : '',
  ...over,
});

test('folders come first and names sort naturally', () => {
  const list = [e('b.txt'), e('Folder', { isDir: true, ext: '' }), e('a10.txt'), e('a2.txt')];
  const out = sortEntries(list, { sort: 'name', descending: false, foldersFirst: true });
  assert.deepEqual(out.map((x) => x.name), ['Folder', 'a2.txt', 'a10.txt', 'b.txt']);
});

test('descending by modified date', () => {
  const list = [e('old', { modified: 1 }), e('new', { modified: 9 }), e('mid', { modified: 5 })];
  const out = sortEntries(list, { sort: 'modified', descending: true, foldersFirst: false });
  assert.deepEqual(out.map((x) => x.name), ['new', 'mid', 'old']);
});

test('merging keeps each path once, ignoring case', () => {
  const a = [e('one.txt')];
  const b = [{ ...e('one.txt'), path: 'c:\\X\\ONE.TXT' }, e('two.txt')];
  assert.equal(mergeEntries([a, b]).length, 2);
});

test('shortcut names lose their extension', () => {
  assert.equal(displayName(e('Notes.lnk')), 'Notes');
  assert.equal(displayName(e('Notes.txt')), 'Notes.txt');
});

test('base names from Windows and plain paths', () => {
  assert.equal(baseName('C:\\Users\\bruno\\Photos\\'), 'Photos');
  assert.equal(baseName('/home/x/y'), 'y');
});

test('sizes are readable', () => {
  assert.equal(formatSize(512), '512 B');
  assert.equal(formatSize(1536), '1.5 KB');
});

test('a stack skips folders that fail and merges the rest', async () => {
  const stack = makeStack('Work', 0, [
    { id: '1', path: 'C:\\gone', kind: 'contents' },
    { id: '2', path: 'C:\\here', kind: 'contents' },
    { id: '3', path: 'C:\\file.txt', kind: 'item' },
  ]);
  const out = await loadStack(stack, {
    listDir: async (p) => {
      if (p === 'C:\\gone') throw new Error('missing');
      return [e('b.txt'), e('a.txt')];
    },
    statPaths: async () => [e('file.txt')],
  });
  assert.deepEqual(out.map((x) => x.name), ['a.txt', 'b.txt', 'file.txt']);
});

test('settings from disk are repaired', () => {
  const s = normalizeSettings({ edge: 'sideways', iconSize: 9999, stacks: [{ name: 'A', sources: [{ path: 'C:\\a' }] }], controls: { clock: false } });
  assert.equal(s.edge, 'bottom');
  assert.equal(s.iconSize, 96);
  assert.equal(s.stacks[0].sources[0].kind, 'contents');
  assert.equal(s.controls.clock, false);
  assert.equal(s.controls.volume, true);
  assert.equal(normalizeSettings(null).stacks.length, 0);
});
