// Tests for Drawer's pCloud sign-in: what it sends and how it reacts to pCloud's answers.
//   node scripts/test-pcloud.mjs
// pcloud.ts is compiled on the fly (Node cannot run its TypeScript as is) with a fake network.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const here = fileURLToPath(new URL('.', import.meta.url));
const ts = createRequire(import.meta.url)('typescript');
const out = mkdtempSync(join(tmpdir(), 'drawer-pcloud-'));
const compile = (name, rewrite = (s) => s) => {
  const src = readFileSync(join(here, '../src/lib', name + '.ts'), 'utf8');
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  writeFileSync(join(out, name + '.mjs'), rewrite(js));
};
writeFileSync(join(out, 'engine.mjs'), 'export const engine = { httpGet: (a) => globalThis.__net(a.url) };');
compile('paths');
compile('pcloud', (s) => s.replace("'./engine'", "'./engine.mjs'").replace("'./paths'", "'./paths.mjs'"));
const pc = await import(pathToFileURL(join(out, 'pcloud.mjs')).href);

let calls = [];
const net = (answers) => {
  calls = [];
  globalThis.__net = async (url) => {
    const u = new URL(url);
    calls.push({ host: u.host, method: u.pathname.slice(1), p: Object.fromEntries(u.searchParams) });
    const a = answers(calls.at(-1));
    return { body: JSON.stringify(a) };
  };
};

let passed = 0;
const t = async (name, fn) => {
  try {
    pc.setAuth(null);
    await fn();
    passed++;
  } catch (e) {
    console.error(`✗ ${name}\n  ${e.stack}`);
    process.exitCode = 1;
  }
};
const ok = { result: 0, auth: 'AUTH1', email: 'b@x.pt', quota: 10, usedquota: 4 };

await t('new-device check: asks for a code, stops at that server, then signs in with "code"', async () => {
  net((c) => (c.p.code === '123456' ? ok : { result: 1022, error: "Please provide 'code'." }));
  const needed = await pc.login('b@x.pt', 'pw').catch((e) => e);
  assert.ok(needed instanceof pc.CodeNeeded);
  assert.equal(needed.twoFactor, false);
  assert.equal(needed.rejected, false);
  assert.equal(calls.length, 1, 'must not go on to the other server');
  assert.equal(calls[0].host, 'eapi.pcloud.com');
  assert.equal(calls[0].p.device, 'Drawer');
  const r = await pc.login('b@x.pt', 'pw', { code: ' 123456 ', pending: needed });
  assert.equal(r.auth.token, 'AUTH1');
  const last = calls.at(-1);
  assert.equal(last.p.code, '123456');
  assert.equal(last.p.tfa_code, undefined);
  assert.equal(last.host, 'eapi.pcloud.com');
});

await t('wrong or expired code: asks again and says it was rejected', async () => {
  net(() => ({ result: 2012, error: "Invalid 'code' provided." }));
  const pending = new pc.CodeNeeded('eapi.pcloud.com', undefined, false, 'x');
  const e = await pc.login('b@x.pt', 'pw', { code: '000000', pending }).catch((x) => x);
  assert.ok(e instanceof pc.CodeNeeded && e.rejected);
});

await t('two-factor: keeps pCloud token and finishes with tfa_login', async () => {
  net((c) => {
    if (c.method === 'userinfo' && c.p.password) return { result: 2297, error: 'Two-factor required.', token: 'TFA-TOKEN' };
    if (c.method === 'tfa_login') return c.p.token === 'TFA-TOKEN' && c.p.code === '654321' ? { result: 0, auth: 'AUTH2' } : { result: 2012, error: "Invalid 'code' provided." };
    if (c.method === 'userinfo' && c.p.auth === 'AUTH2') return { result: 0, email: 'b@x.pt', quota: 1, usedquota: 0 };
    return { result: 9999, error: 'unexpected ' + c.method };
  });
  const needed = await pc.login('b@x.pt', 'pw').catch((e) => e);
  assert.ok(needed instanceof pc.CodeNeeded && needed.twoFactor);
  const bad = await pc.login('b@x.pt', 'pw', { code: '111111', pending: needed }).catch((e) => e);
  assert.ok(bad instanceof pc.CodeNeeded && bad.rejected && bad.twoFactor);
  const r = await pc.login('b@x.pt', 'pw', { code: '654321', pending: needed });
  assert.equal(r.auth.token, 'AUTH2');
  assert.equal(r.user.quota, 1);
  assert.equal(calls.find((c) => c.method === 'tfa_login' && c.p.code === '654321').p.trustdevice, '1');
});

await t('send a new code: repeats the sign-in on the same server without a code', async () => {
  net(() => ({ result: 1022, error: "Please provide 'code'." }));
  const e = await pc.login('b@x.pt', 'pw', { onlyHost: 'api.pcloud.com' }).catch((x) => x);
  assert.ok(e instanceof pc.CodeNeeded && e.host === 'api.pcloud.com');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].p.code, undefined);
});

await t('US account: tries Europe, then the US server', async () => {
  net((c) => (c.host === 'api.pcloud.com' ? ok : { result: 2000, error: 'Log in failed.' }));
  const r = await pc.login('b@x.pt', 'pw');
  assert.equal(r.auth.host, 'api.pcloud.com');
  assert.deepEqual(calls.map((c) => c.host), ['eapi.pcloud.com', 'api.pcloud.com']);
});

await t('wrong password says so, not "signed you out"', async () => {
  net(() => ({ result: 2000, error: 'Log in failed.' }));
  const e = await pc.login('b@x.pt', 'bad').catch((x) => x);
  assert.ok(e instanceof pc.PCloudError);
  assert.equal(e.message, 'Wrong email or password.');
});

await t('too many tries is reported, not retried on the other server', async () => {
  net(() => ({ result: 4000, error: 'Too many login tries from this IP address.' }));
  const e = await pc.login('b@x.pt', 'pw').catch((x) => x);
  assert.ok(e instanceof pc.PCloudError && e.code === 4000);
  assert.equal(calls.length, 1);
});

console.log(`${passed} pCloud sign-in tests passed${process.exitCode ? ', some failed' : ''}`);
