// Same cases as the Rust tests in src-tauri/src/dgt_core.rs, plus the cookie jar.
import { build } from 'esbuild';
import os from 'node:os'; import path from 'node:path'; import { pathToFileURL, fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(os.tmpdir(), 'dgt-check.mjs');
await build({ entryPoints: [path.join(here, '../src/dgt.ts')], outfile: out, bundle: true, platform: 'node', format: 'esm', logLevel: 'error' });
const { parseLoginForm, CookieJar } = await import(pathToFileURL(out).href);
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) { console.error('FAIL', m, JSON.stringify(a), '!=', JSON.stringify(b)); process.exit(1); } };
const html = `<html><body><form id="kc-form-login" onsubmit="login.disabled = true; return true;" action="https://auth.cdd.dgterritorio.gov.pt/realms/dgterritorio/login-actions/authenticate?session_code=abc&amp;execution=x-1&amp;client_id=aai-oidc-dgt&amp;tab_id=T1" method="post">
  <input tabindex="1" id="username" class="pf-c-form-control" name="username" value="" type="text" autofocus autocomplete="off" />
  <input tabindex="2" id="password" class="pf-c-form-control" name="password" type="password" autocomplete="off" />
  <input type="hidden" id="id-hidden-input" name="credentialId" value=""/>
  <input class="pf-c-button" name="login" id="kc-login" type="submit" value="Sign In"/>
</form></body></html>`;
const f = parseLoginForm(html);
eq(f.action, 'https://auth.cdd.dgterritorio.gov.pt/realms/dgterritorio/login-actions/authenticate?session_code=abc&execution=x-1&client_id=aai-oidc-dgt&tab_id=T1', 'action');
eq(f.fields, [['credentialId', '']], 'hidden fields');
const g = parseLoginForm("<form method='post' action='/realms/x/login?a=1&amp;b=2'><input type='password' name='password'><input type='hidden' name='k' value='v'></form>");
eq(g.action, 'https://auth.cdd.dgterritorio.gov.pt/realms/x/login?a=1&b=2', 'relative action');
eq(g.fields, [['k', 'v']], 'relative fields');
eq(parseLoginForm("<form action='/search'><input name='q'></form>"), null, 'no password form');
const jar = new CookieJar();
jar.store(new URL('https://auth.cdd.dgterritorio.gov.pt/realms/dgterritorio/protocol/openid-connect/auth'), ['AUTH_SESSION_ID=a1; Path=/realms/dgterritorio/; Secure; HttpOnly', 'KC_RESTART=x; Path=/realms/dgterritorio/; Max-Age=0']);
jar.store(new URL('https://cdd.dgterritorio.gov.pt/auth/callback'), ['session=s9; Path=/; Domain=.dgterritorio.gov.pt']);
eq(jar.header(new URL('https://auth.cdd.dgterritorio.gov.pt/realms/dgterritorio/login-actions/authenticate')), 'AUTH_SESSION_ID=a1; session=s9', 'auth cookies');
eq(jar.header(new URL('https://cdd.dgterritorio.gov.pt/dgt-be/v1/search')), 'session=s9', 'portal cookies');
console.log('DGT sign-in parser and cookie jar OK');
