// Tests for Drawer's MEGA code that runs without the network: the content key Drawer hands to the
// native downloader must decrypt exactly like megajs does, and MEGA's errors must read well.
//   node scripts/test-mega.mjs
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createCipheriv, createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const here = fileURLToPath(new URL('.', import.meta.url));
const require = createRequire(import.meta.url);
const ts = require('typescript');
const out = mkdtempSync(join(tmpdir(), 'drawer-mega-'));
const compile = (name, rewrite = (s) => s) => {
  const src = readFileSync(join(here, '../src/lib', name + '.ts'), 'utf8');
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  writeFileSync(join(out, name + '.mjs'), rewrite(js));
};
compile('paths');
compile('mega', (s) => s.replace("'./paths'", "'./paths.mjs'").replace("import('megajs')", `import(${JSON.stringify(pathToFileURL(require.resolve('megajs')).href)})`));
const mg = await import(pathToFileURL(join(out, 'mega.mjs')).href);
const megajs = await import('megajs');

let passed = 0;
const t = async (name, fn) => {
  try {
    await fn();
    passed++;
  } catch (e) {
    console.error(`✗ ${name}\n  ${e.stack}`);
    process.exitCode = 1;
  }
};

// Deterministic "random" bytes so a failure can be reproduced.
const bytes = (seed, n) => {
  const outB = Buffer.alloc(n);
  let block = Buffer.from(seed);
  for (let i = 0; i < n; i += 32) {
    block = createHash('sha256').update(block).digest();
    block.copy(outB, i, 0, Math.min(32, n - i));
  }
  return outB;
};

await t('the key and iv Drawer sends to the downloader decrypt like megajs (several chunks)', async () => {
  const fileKey = bytes('file-key', 32);
  const plain = bytes('contents', 700_001); // crosses megajs's 128 KB+ chunk steps and ends mid-block
  const { aesKey, aesIv } = mg.contentCipher(new Uint8Array(fileKey));
  assert.equal(aesKey.length, 32);
  assert.equal(aesIv.slice(16), '0'.repeat(16), 'counter starts at zero');
  const c = createCipheriv('aes-128-ctr', Buffer.from(aesKey, 'hex'), Buffer.from(aesIv, 'hex'));
  const cipherText = Buffer.concat([c.update(plain), c.final()]);
  const dec = megajs.decrypt(fileKey, { disableVerification: true });
  const parts = [];
  dec.on('data', (d) => parts.push(d));
  const done = new Promise((ok, bad) => (dec.on('end', ok), dec.on('error', bad)));
  for (let i = 0; i < cipherText.length; i += 65_536) dec.write(cipherText.subarray(i, i + 65_536));
  dec.end();
  await done;
  assert.ok(Buffer.concat(parts).equals(plain), 'megajs decrypts what Drawer’s key encrypts');
});

await t('a file key that is not 32 bytes is refused', () => {
  assert.throws(() => mg.contentCipher(new Uint8Array(16)), /could not use/);
});

await t('MEGA errors read as plain sentences', () => {
  assert.equal(mg.errorCode(new Error('ENOENT (-9): Object (typically, node or user) not found. Wrong password?')), -9);
  assert.match(mg.friendly(new Error('ENOENT (-9): x')).message, /Wrong email or password.*confirmation link/);
  assert.match(mg.friendly(new Error('ESID (-15): x')).message, /signed you out/);
  assert.match(mg.friendly(new Error('EOVERQUOTA (-17): x')).message, /storage is full/);
  assert.match(mg.friendly(new Error('ERATELIMIT (-4): x')).message, /Too many tries/);
  assert.match(mg.friendly(new TypeError('Failed to fetch')).message, /Could not reach MEGA/);
  assert.equal(mg.friendly(new mg.MegaCodeNeeded(false)).constructor, mg.MegaCodeNeeded);
});

await t('signing in with a wrong two-factor code says so', () => {
  assert.match(new mg.MegaCodeNeeded(true).message, /did not accept that code/);
  assert.match(new mg.MegaCodeNeeded(false).message, /6-digit code/);
});

await t('nothing works before signing in', async () => {
  await mg.restore(null);
  await assert.rejects(() => mg.listFolder('mega:/'), /Sign in to MEGA first/);
});

await t('local files are read in ranges, or in one stream when ranges are not served', async () => {
  const file = bytes('local', 20_000_123);
  const ranged = async (_u, o) => {
    const [, a, z] = /bytes=(\d+)-(\d+)/.exec(o.headers.Range);
    return new Response(file.subarray(Number(a), Number(z) + 1), { status: 206 });
  };
  const seen = [];
  for await (const p of mg.readLocal('x', file.length, ranged)) seen.push(Buffer.from(p));
  assert.equal(seen.length, 3);
  assert.ok(Buffer.concat(seen).equals(file));
  const whole = async () => new Response(file, { status: 200 });
  const all = [];
  for await (const p of mg.readLocal('x', file.length, whole)) all.push(Buffer.from(p));
  assert.ok(Buffer.concat(all).equals(file));
  const empty = [];
  for await (const p of mg.readLocal('x', 0, ranged)) empty.push(p);
  assert.equal(empty.length, 0);
});

// A vector for the native tests (Rust and Java decrypt with the same key and iv).
const fk = bytes('native-vector', 32);
const v = mg.contentCipher(new Uint8Array(fk));
const p = Buffer.from('Drawer decrypts MEGA files on the device. 0123456789');
const cv = createCipheriv('aes-128-ctr', Buffer.from(v.aesKey, 'hex'), Buffer.from(v.aesIv, 'hex'));
if (process.argv.includes('--vector')) console.log(JSON.stringify({ key: v.aesKey, iv: v.aesIv, plain: p.toString(), cipher: Buffer.concat([cv.update(p), cv.final()]).toString('hex') }));

console.log(`${passed} MEGA tests passed${process.exitCode ? ', some failed' : ''}`);
