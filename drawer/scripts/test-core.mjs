// Tests for Drawer's pure code: paths, formatting, archive folders and theme contrast.
//   node scripts/test-core.mjs
import { register } from 'node:module';

// The app imports "./paths" without an extension (Vite does that); Node needs ".ts" spelled out.
register(
  'data:text/javascript,' +
    encodeURIComponent(`export async function resolve(spec, ctx, next) {
      try { return await next(spec, ctx); }
      catch (e) { if (e.code === 'ERR_MODULE_NOT_FOUND' && spec.startsWith('.')) return next(spec + '.ts', ctx); throw e; }
    }`),
  import.meta.url,
);

const { default: assert } = await import('node:assert/strict');
const { kindOf, splitArchive, archivePath, basename, extOf, join, parent, isInside, crumbs, isWindowsPath } = await import('../src/lib/paths.ts');
const { formatSize, formatDate, fileKind, isArchiveName, viewable, hasThumb, sortEntries, uniqueName, badName, plural } = await import('../src/lib/format.ts');
const { indexArchive, normalizeInner, archiveSize } = await import('../src/lib/archive.ts');
const { THEMES, contrast, themeById } = await import('../src/lib/themes.ts');

let passed = 0;
const t = (name, fn) => {
  try {
    fn();
    passed++;
  } catch (e) {
    console.error(`✗ ${name}\n  ${e.message}`);
    process.exitCode = 1;
  }
};

// ---------------------------------------------------------------- paths
t('three kinds of place are told apart', () => {
  assert.equal(kindOf('/storage/emulated/0/Download'), 'local');
  assert.equal(kindOf('C:\\Users\\me'), 'local');
  assert.equal(kindOf('/sdcard/a.zip::/inner'), 'archive');
  assert.equal(kindOf('pcloud:/Photos'), 'pcloud');
});

t('archive paths split and join back', () => {
  assert.deepEqual(splitArchive('/s/a.zip::/x/y'), { archive: '/s/a.zip', inner: 'x/y' });
  assert.deepEqual(splitArchive('/s/a.zip::/'), { archive: '/s/a.zip', inner: '' });
  assert.equal(archivePath('/s/a.zip', 'x/y'), '/s/a.zip::/x/y');
  assert.equal(archivePath('/s/a.zip', ''), '/s/a.zip::'); // the top of an archive has no trailing slash
});

t('names and extensions, including double extensions', () => {
  assert.equal(basename('/a/b/c.txt'), 'c.txt');
  assert.equal(basename('C:\\a\\b\\c.txt'), 'c.txt');
  assert.equal(basename('/s/a.zip::/x/y.txt'), 'y.txt');
  assert.equal(basename('pcloud:/'), 'pCloud');
  assert.equal(extOf('Photo.JPG'), 'jpg');
  assert.equal(extOf('backup.tar.gz'), 'tar.gz');
  assert.equal(extOf('.bashrc'), '');
  assert.equal(extOf('noext'), '');
});

t('join and parent work on Android, Windows, archives and pCloud', () => {
  assert.equal(join('/a/b', 'c'), '/a/b/c');
  assert.equal(join('C:\\a', 'c'), 'C:\\a\\c');
  assert.equal(join('C:\\', 'c'), 'C:\\c');
  assert.equal(join('/s/a.zip::/x', 'y'), '/s/a.zip::/x/y');
  assert.equal(join('pcloud:/', 'Docs'), 'pcloud:/Docs');
  assert.equal(parent('/a/b/c'), '/a/b');
  assert.equal(parent('/a'), '/');
  assert.equal(parent('/'), null);
  assert.equal(parent('C:\\a\\b'), 'C:\\a');
  assert.equal(parent('C:\\a'), 'C:\\');
  assert.equal(parent('C:\\'), null);
  assert.equal(parent('/s/a.zip::/x/y'), '/s/a.zip::/x');
  assert.equal(parent('/s/a.zip::/x'), '/s/a.zip::');
  assert.equal(parent('/s/a.zip::'), '/s');
  assert.equal(parent('/s/a.zip::/'), '/s');
  assert.equal(parent('pcloud:/A/B'), 'pcloud:/A');
  assert.equal(parent('pcloud:/A'), 'pcloud:/');
  assert.equal(parent('pcloud:/'), null);
  assert.equal(join('mega:/', 'Docs'), 'mega:/Docs');
  assert.equal(parent('mega:/A/B'), 'mega:/A');
  assert.equal(parent('mega:/A'), 'mega:/');
  assert.equal(parent('mega:/'), null);
  assert.equal(basename('mega:/'), 'MEGA');
  assert.equal(basename('mega:/Photos/a.jpg'), 'a.jpg');
  assert.equal(kindOf('mega:/Photos'), 'mega');
  assert.deepEqual(crumbs('mega:/Photos/2026', []).map((x) => x.label), ['MEGA', 'Photos', '2026']);
  assert.equal(isWindowsPath('D:\\x'), true);
  assert.equal(isWindowsPath('/x'), false);
});

t('isInside ignores case and slash style', () => {
  assert.equal(isInside('/a/b/c', '/a/b'), true);
  assert.equal(isInside('/a/b', '/a/b'), true);
  assert.equal(isInside('/a/bc', '/a/b'), false);
  assert.equal(isInside('C:\\Users\\Me\\x', 'c:\\users\\me'), true);
});

t('breadcrumbs start at the matching storage', () => {
  const roots = [{ label: 'Internal storage', path: '/storage/emulated/0' }];
  const c = crumbs('/storage/emulated/0/Download/x', roots);
  assert.equal(c[0].label, 'Internal storage');
  assert.deepEqual(c.slice(1).map((x) => x.label), ['Download', 'x']);
  const p = crumbs('pcloud:/Photos/2026', roots);
  assert.deepEqual(p.map((x) => x.label), ['pCloud', 'Photos', '2026']);
  assert.equal(p[2].path, 'pcloud:/Photos/2026');
});

// ---------------------------------------------------------------- formatting
t('sizes read naturally', () => {
  assert.equal(formatSize(0), '0 B');
  assert.equal(formatSize(1023), '1023 B');
  assert.equal(formatSize(1536), '1.5 KB');
  assert.equal(formatSize(5 * 1024 * 1024), '5.0 MB');
  assert.equal(formatSize(250 * 1024 * 1024), '250 MB');
  assert.equal(formatSize(3.5 * 1024 ** 3), '3.5 GB');
  assert.equal(formatSize(-1), '');
});

t('dates are dd/mm/yyyy with a 24-hour clock', () => {
  const d = new Date(2026, 11, 8, 7, 5).getTime();
  assert.equal(formatDate(d), '08/12/2026 07:05');
  assert.equal(formatDate(0), '');
});

t('file kinds and archive names', () => {
  assert.equal(fileKind('a.jpg', false), 'image');
  assert.equal(fileKind('a.mp4', false), 'video');
  assert.equal(fileKind('a.pdf', false), 'pdf');
  assert.equal(fileKind('x', true), 'folder');
  assert.equal(fileKind('a.weird', false), 'other');
  for (const n of ['a.zip', 'a.7z', 'a.rar', 'a.tar.gz', 'a.tgz', 'a.tar.xz', 'a.cbz']) assert.equal(isArchiveName(n), true, n);
  assert.equal(isArchiveName('a.txt'), false);
  assert.equal(viewable('a.png'), 'image');
  assert.equal(viewable('a.json'), 'text');
  assert.equal(viewable('a.docx'), null);
  assert.equal(hasThumb('a.jpg'), true);
  assert.equal(hasThumb('a.dng'), false);
  assert.equal(hasThumb('a.txt'), false);
});

t('sorting keeps folders first and sorts numbers naturally', () => {
  const e = (name, isDir, size = 0, mtime = 0) => ({ name, isDir, size, mtime });
  const list = [e('file10.txt', false, 5), e('file2.txt', false, 9), e('Zed', true), e('alpha', true)];
  assert.deepEqual(sortEntries(list, 'name', false, true).map((x) => x.name), ['alpha', 'Zed', 'file2.txt', 'file10.txt']);
  assert.deepEqual(sortEntries(list, 'name', true, true).map((x) => x.name), ['Zed', 'alpha', 'file10.txt', 'file2.txt']);
  assert.deepEqual(sortEntries(list, 'size', true, false).map((x) => x.name)[0], 'file2.txt');
});

t('unique names add a counter before the extension', () => {
  assert.equal(uniqueName('a.txt', new Set(['b.txt'])), 'a.txt');
  assert.equal(uniqueName('a.txt', new Set(['a.txt'])), 'a (2).txt');
  assert.equal(uniqueName('A.TXT', new Set(['a.txt', 'A (2).txt'])), 'A (3).TXT');
  assert.equal(uniqueName('folder', new Set(['folder'])), 'folder (2)');
  assert.equal(uniqueName('x.tar.gz', new Set(['x.tar.gz'])), 'x (2).tar.gz');
});

t('bad names are caught', () => {
  assert.equal(badName('ok name.txt'), null);
  assert.ok(badName(''));
  assert.ok(badName('..'));
  assert.ok(badName('a/b'));
  assert.ok(badName('a:b'));
  assert.ok(badName('x'.repeat(201)));
  assert.equal(plural(1, 'file'), '1 file');
  assert.equal(plural(3, 'file'), '3 files');
});

// ---------------------------------------------------------------- archive folders
t('archive entries become browsable folders, inventing missing ones', () => {
  const e = (path, isDir = false, size = 1) => ({ path, isDir, size, mtime: 0 });
  const tree = indexArchive([e('a/b/c.txt', false, 5), e('top.txt'), e('./a/d.txt', false, 7), e('empty', true)]);
  assert.deepEqual(tree.get('').map((x) => x.path).sort(), ['a', 'empty', 'top.txt']);
  assert.deepEqual(tree.get('a').map((x) => x.path).sort(), ['a/b', 'a/d.txt']);
  assert.deepEqual(tree.get('a/b').map((x) => x.path), ['a/b/c.txt']);
  assert.deepEqual(tree.get('empty'), []);
  assert.equal(normalizeInner('\\x\\y/'), 'x/y');
  assert.deepEqual(archiveSize([e('a', true), e('b', false, 10), e('c', false, 5)]), { files: 2, bytes: 15 });
});

// ---------------------------------------------------------------- themes
t('five themes, each readable in Day and Night', () => {
  assert.equal(THEMES.length, 5);
  assert.equal(themeById('nope').id, THEMES[0].id);
  for (const th of THEMES) {
    for (const mode of ['day', 'night']) {
      const p = th[mode];
      const tag = `${th.id}/${mode}`;
      assert.ok(contrast(p.text, p.bg) >= 4.5, `${tag} text on bg ${contrast(p.text, p.bg).toFixed(2)}`);
      assert.ok(contrast(p.text, p.surface) >= 4.5, `${tag} text on surface`);
      assert.ok(contrast(p.muted, p.bg) >= 4.5, `${tag} muted on bg ${contrast(p.muted, p.bg).toFixed(2)}`);
      assert.ok(contrast(p.muted, p.surface) >= 4.5, `${tag} muted on surface ${contrast(p.muted, p.surface).toFixed(2)}`);
      assert.ok(contrast(p.onAccent, p.accent) >= 4.5, `${tag} text on accent ${contrast(p.onAccent, p.accent).toFixed(2)}`);
      assert.ok(contrast(p.accent, p.bg) >= 3, `${tag} accent on bg ${contrast(p.accent, p.bg).toFixed(2)}`);
      assert.ok(contrast(p.folder, p.bg) >= 3, `${tag} folder on bg ${contrast(p.folder, p.bg).toFixed(2)}`);
      assert.ok(contrast(p.danger, p.surface) >= 3, `${tag} danger on surface`);
    }
  }
});

console.log(`${passed} tests passed${process.exitCode ? ', some failed' : ''}`);
