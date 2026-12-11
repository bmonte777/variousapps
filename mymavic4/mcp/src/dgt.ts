/**
 * DGT "Centro de Descarregamento de Dados" sign-in, STAC search and tile download, ported from the
 * Windows app's Rust code (src-tauri/src/dgt_core.rs). Keycloak sign-in with a normal web form; the
 * session lives in cookies, so this keeps its own cookie jar and follows redirects by hand.
 */
import fs from 'node:fs';
import path from 'node:path';
import { paths } from './config';

const MAIN = 'https://cdd.dgterritorio.gov.pt';
const AUTH = 'https://auth.cdd.dgterritorio.gov.pt/realms/dgterritorio/protocol/openid-connect/auth';
const AUTH_HOST = 'https://auth.cdd.dgterritorio.gov.pt';
const REDIRECT = 'https://cdd.dgterritorio.gov.pt/auth/callback';
const CLIENT_ID = 'aai-oidc-dgt';
const SEARCH = 'https://cdd.dgterritorio.gov.pt/dgt-be/v1/search';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 MyMavic4';
const SESSION_MAX = 20 * 60_000;

// ---------------------------------------------------------------- cookies

interface Cookie { name: string; value: string; domain: string; hostOnly: boolean; path: string; expires?: number }

export class CookieJar {
  cookies: Cookie[] = [];
  store(url: URL, setCookies: string[]) {
    for (const sc of setCookies) {
      const [nv, ...attrs] = sc.split(';').map((s) => s.trim());
      const eq = nv.indexOf('=');
      if (eq < 1) continue;
      const name = nv.slice(0, eq).trim(), value = nv.slice(eq + 1).trim();
      let domain = url.hostname.toLowerCase(), hostOnly = true;
      let cpath = url.pathname.includes('/') ? url.pathname.slice(0, url.pathname.lastIndexOf('/')) || '/' : '/';
      let expires: number | undefined;
      let maxAgeSeen = false;
      for (const a of attrs) {
        const i = a.indexOf('=');
        const key = (i < 0 ? a : a.slice(0, i)).trim().toLowerCase();
        const val = i < 0 ? '' : a.slice(i + 1).trim();
        if (key === 'domain' && val) { domain = val.replace(/^\./, '').toLowerCase(); hostOnly = false; }
        else if (key === 'path' && val.startsWith('/')) cpath = val;
        else if (key === 'max-age') { expires = Date.now() + Number(val) * 1000; maxAgeSeen = true; }
        else if (key === 'expires' && !maxAgeSeen) { const t = Date.parse(val); if (!Number.isNaN(t)) expires = t; }
      }
      this.cookies = this.cookies.filter((c) => !(c.name === name && c.domain === domain && c.path === cpath));
      if (expires !== undefined && expires <= Date.now()) continue;
      this.cookies.push({ name, value, domain, hostOnly, path: cpath, expires });
    }
  }
  header(url: URL): string {
    const host = url.hostname.toLowerCase();
    const now = Date.now();
    return this.cookies
      .filter((c) => (c.hostOnly ? host === c.domain : host === c.domain || host.endsWith(`.${c.domain}`)))
      .filter((c) => url.pathname === c.path || url.pathname.startsWith(c.path.endsWith('/') ? c.path : `${c.path}/`) || c.path === '/')
      .filter((c) => !c.expires || c.expires > now)
      .map((c) => `${c.name}=${c.value}`)
      .join('; ');
  }
}

interface Req { method?: 'GET' | 'POST'; headers?: Record<string, string>; body?: string; timeoutMs?: number }

/** fetch with this jar's cookies, following up to 12 redirects; returns the final response and URL. */
async function request(jar: CookieJar, url: string, req: Req = {}): Promise<{ res: Response; url: string }> {
  let current = new URL(url);
  let method = req.method ?? 'GET';
  let body = req.body;
  for (let hop = 0; hop < 13; hop++) {
    const headers: Record<string, string> = { 'User-Agent': UA, ...(req.headers ?? {}) };
    const cookie = jar.header(current);
    if (cookie) headers.Cookie = cookie;
    if (method === 'GET') { delete headers['Content-Type']; }
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), req.timeoutMs ?? 120_000);
    let res: Response;
    try {
      res = await fetch(current, { method, headers, body: method === 'GET' ? undefined : body, redirect: 'manual', signal: ctl.signal });
    } catch (e) {
      throw new Error(`Could not reach the DGT portal (${(e as Error).message}). Check the internet connection.`);
    } finally { clearTimeout(t); }
    const set = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : (res.headers.get('set-cookie') ? [res.headers.get('set-cookie')!] : []);
    jar.store(current, set);
    const loc = res.headers.get('location');
    if ([301, 302, 303, 307, 308].includes(res.status) && loc) {
      await res.arrayBuffer().catch(() => undefined);
      const next = new URL(loc, current);
      if (res.status === 303 || ((res.status === 301 || res.status === 302) && method === 'POST')) { method = 'GET'; body = undefined; }
      current = next;
      continue;
    }
    return { res, url: current.toString() };
  }
  throw new Error('The DGT portal redirected too many times.');
}

// ---------------------------------------------------------------- sign-in form

const unescape = (s: string) => s.replace(/&amp;/g, '&').replace(/&#x3D;/gi, '=').replace(/&#61;/g, '=').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

function attr(tag: string, name: string): string | null {
  const re = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = tag.match(re);
  return m ? unescape(m[1] ?? m[2] ?? m[3] ?? '') : null;
}

/** The sign-in form: its action URL and hidden fields (same rules as the Rust version). */
export function parseLoginForm(html: string): { action: string; fields: [string, string][] } | null {
  const forms = html.matchAll(/<form\b([^>]*)>([\s\S]*?)(?:<\/form>|$)/gi);
  for (const f of forms) {
    const body = f[2];
    if (!/name=["']password["']|type=["']password["']/i.test(body)) continue;
    let action = attr(f[1], 'action');
    if (!action) continue;
    const fields: [string, string][] = [];
    for (const inp of body.matchAll(/<input\b([^>]*)>/gi)) {
      if ((attr(inp[1], 'type') ?? '').toLowerCase() === 'hidden') {
        const n = attr(inp[1], 'name');
        if (n) fields.push([n, attr(inp[1], 'value') ?? '']);
      }
    }
    if (action.startsWith('/')) action = `${AUTH_HOST}${action}`;
    return { action, fields };
  }
  return null;
}

async function searchOk(jar: CookieJar): Promise<boolean> {
  try {
    const { res, url } = await request(jar, SEARCH, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: '{"bbox":[-7.66,39.198,-7.659,39.199],"collections":["MDT-2m"],"limit":1}' });
    const text = await res.text();
    return res.ok && !url.startsWith(AUTH_HOST) && text.trimStart().startsWith('{');
  } catch { return false; }
}

async function login(user: string, password: string): Promise<CookieJar> {
  const jar = new CookieJar();
  await request(jar, MAIN).then((r) => r.res.arrayBuffer()).catch(() => undefined);
  const q = new URLSearchParams({ client_id: CLIENT_ID, response_type: 'code', redirect_uri: REDIRECT, scope: 'openid profile email' });
  const page = await request(jar, `${AUTH}?${q}`);
  const html = await page.res.text();
  const form = parseLoginForm(html);
  if (!form) {
    if (!page.url.startsWith(AUTH_HOST) && (await searchOk(jar))) return jar;
    throw new Error('The DGT sign-in page did not look as expected. The portal may have changed or be down.');
  }
  const fields = form.fields.filter(([k]) => k !== 'username' && k !== 'password');
  fields.push(['username', user], ['password', password]);
  const res = await request(jar, form.action, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: AUTH_HOST }, body: new URLSearchParams(fields).toString() });
  const body = await res.res.text().catch(() => '');
  if (res.url.startsWith(AUTH_HOST) && parseLoginForm(body)) {
    const low = body.toLowerCase();
    if (low.includes('verify') && low.includes('email')) throw new Error("DGT says the account's email address is not confirmed yet. Open the confirmation email from DGT first.");
    throw new Error('DGT did not accept the email or password.');
  }
  if (!(await searchOk(jar))) throw new Error('Signed in to DGT, but the data search did not answer. Try again in a minute.');
  return jar;
}

let sessionCache: { jar: CookieJar; user: string; at: number } | null = null;

async function jarFor(user: string, password: string, fresh: boolean): Promise<CookieJar> {
  if (!fresh && sessionCache && sessionCache.user === user && Date.now() - sessionCache.at < SESSION_MAX) return sessionCache.jar;
  const jar = await login(user, password);
  sessionCache = { jar, user, at: Date.now() };
  return jar;
}

export async function checkLogin(user: string, password: string): Promise<void> {
  await jarFor(user, password, true);
}

export async function search(user: string, password: string, bbox: number[], collection: string): Promise<string> {
  const body = JSON.stringify({ bbox, collections: [collection], limit: 200 });
  for (let attempt = 0; attempt < 2; attempt++) {
    const jar = await jarFor(user, password, attempt > 0);
    const { res, url } = await request(jar, SEARCH, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body });
    const text = await res.text();
    const bounced = url.startsWith(AUTH_HOST) || url.includes('/login');
    if (res.ok && !bounced && text.trimStart().startsWith('{')) return text;
    if (attempt === 1) throw new Error(`The DGT data search failed (HTTP ${res.status}).`);
  }
  throw new Error('unreachable');
}

const isTiff = (b: Uint8Array) => b.length > 8 && ((b[0] === 0x49 && b[1] === 0x49 && (b[2] === 0x2a || b[2] === 0x2b) && b[3] === 0) || (b[0] === 0x4d && b[1] === 0x4d && b[2] === 0 && (b[3] === 0x2a || b[3] === 0x2b)));

function cachePath(name: string): string {
  const safe = name.replace(/[^A-Za-z0-9._-]/g, '_');
  return path.join(paths.lidarCache, `${safe}.tif`);
}

/** One tile as GeoTIFF bytes, from the cache shared with the Windows app when possible. */
export async function tile(user: string, password: string, url: string, name: string): Promise<Uint8Array> {
  const file = cachePath(name);
  try { const b = fs.readFileSync(file); if (b.length > 1024) return new Uint8Array(b); } catch { /* not cached */ }
  for (let attempt = 0; attempt < 2; attempt++) {
    const jar = await jarFor(user, password, attempt > 0);
    const { res, url: final } = await request(jar, url, { timeoutMs: 300_000 });
    const bytes = new Uint8Array(await res.arrayBuffer());
    const bounced = final.startsWith(AUTH_HOST) || final.includes('/login');
    if (res.ok && !bounced && isTiff(bytes)) {
      try { fs.mkdirSync(paths.lidarCache, { recursive: true }); fs.writeFileSync(file, bytes); } catch { /* cache is optional */ }
      return bytes;
    }
    if (attempt === 1) throw new Error(`A DGT tile could not be downloaded (HTTP ${res.status}).`);
  }
  throw new Error('unreachable');
}

export function cacheInfo(): [number, number] {
  let size = 0, n = 0;
  try { for (const f of fs.readdirSync(paths.lidarCache)) { size += fs.statSync(path.join(paths.lidarCache, f)).size; n++; } } catch { /* none */ }
  return [size, n];
}
