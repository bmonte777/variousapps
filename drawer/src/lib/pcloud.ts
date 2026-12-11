// pCloud, through its public HTTP API. Every call is made by the native side (engine.httpGet) so
// there is no CORS; file bytes move through engine.download / engine.upload. Paths look like
// "pcloud:/Photos/2026/a.jpg". Folder and file ids are remembered from listings.

import { engine } from './engine';
import { PCLOUD, basename, join, parent } from './paths';
import type { Entry } from './types';

export interface PCloudAuth {
  /** api.pcloud.com (US) or eapi.pcloud.com (Europe). */
  host: string;
  /** "auth" comes from signing in with email and password, "token" is an OAuth access token. */
  kind: 'auth' | 'token';
  token: string;
  email: string;
}

export class PCloudError extends Error {
  constructor(public code: number, message: string, public token?: string) {
    super(message);
  }
  /** pCloud wants (or rejected) a verification code: 1022 "Please provide 'code'", 2012 invalid code, and so on. */
  get asksForCode(): boolean {
    return this.code === 1022 || this.code === 2012 || this.code === 2064 || this.code === 2074 || (this.code !== TFA_REQUIRED && /code/i.test(this.message));
  }
}

/** pCloud answers 2297 when the account uses two-factor sign-in; the answer carries a token to finish with. */
export const TFA_REQUIRED = 2297;
/** How Drawer names itself in pCloud's "Logged devices" list. */
const DEVICE_NAME = 'Drawer';

/**
 * pCloud wants a code before it signs you in. Two kinds:
 *  - two-factor ([tfaToken] set): the code comes by SMS or as a pCloud notification on a device already signed in;
 *  - new-device check (no token): pCloud e-mails the code, and the sign-in is repeated with it.
 * [rejected] means a code was sent and pCloud said it was wrong or expired.
 */
export class CodeNeeded extends Error {
  constructor(public host: string, public tfaToken: string | undefined, public rejected: boolean, public pcloudMessage: string) {
    super(pcloudMessage);
  }
  get twoFactor(): boolean {
    return !!this.tfaToken;
  }
}

export interface PCloudUser {
  email: string;
  quota: number;
  used: number;
}

let auth: PCloudAuth | null = null;
const ids = new Map<string, { id: number; isDir: boolean }>();

export function setAuth(a: PCloudAuth | null) {
  auth = a;
  ids.clear();
}
export function getAuth(): PCloudAuth | null {
  return auth;
}

const q = (o: Record<string, string | number | boolean | undefined>) =>
  Object.entries(o)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');

function authParam(a: PCloudAuth): Record<string, string> {
  return a.kind === 'auth' ? { auth: a.token } : { access_token: a.token };
}

async function rawCall(host: string, method: string, params: Record<string, string | number | boolean | undefined>): Promise<any> {
  const { body } = await engine.httpGet({ url: `https://${host}/${method}?${q(params)}` });
  let j: any;
  try {
    j = JSON.parse(body);
  } catch {
    throw new PCloudError(-1, 'pCloud sent an answer Drawer could not read.');
  }
  if (j.result !== 0) throw new PCloudError(j.result ?? -1, friendly(j.result, j.error), typeof j.token === 'string' && j.token ? j.token : undefined);
  return j;
}

function friendly(code: number, msg?: string): string {
  switch (code) {
    case 2000:
    case 2094:
      return 'pCloud signed you out. Sign in again.';
    case 2005:
      return 'That folder does not exist in pCloud.';
    case 2009:
      return 'That file does not exist in pCloud.';
    case 2004:
      return 'A file or folder with that name already exists in pCloud.';
    case 2003:
      return 'pCloud says you do not have access to that.';
    case 2008:
      return 'Your pCloud storage is full.';
    case 4000:
      return 'pCloud asks you to wait a moment (too many requests). Try again shortly.';
    default:
      return msg ? `pCloud: ${msg}` : `pCloud error ${code}.`;
  }
}

async function call(method: string, params: Record<string, string | number | boolean | undefined> = {}): Promise<any> {
  if (!auth) throw new PCloudError(2000, 'Sign in to pCloud first.');
  return rawCall(auth.host, method, { ...params, ...authParam(auth) });
}

/**
 * Signs in with email and password. Tries the European server first, then the US one.
 * When pCloud wants a verification code this throws [CodeNeeded]; call again with the code and the
 * same CodeNeeded as [pending] (two-factor is finished with the token pCloud gave; a new-device
 * check repeats the sign-in with the code). Calling again without a code asks pCloud for a fresh one.
 */
export async function login(
  email: string,
  password: string,
  opts: { code?: string; pending?: CodeNeeded | null; onlyHost?: string } = {},
): Promise<{ auth: PCloudAuth; user: PCloudUser }> {
  const code = opts.code?.trim() || undefined;
  const pending = opts.pending ?? null;
  const user = email.trim();

  // Second step of two-factor: the token from the first answer plus the code.
  if (pending?.tfaToken && code) {
    try {
      const j = await rawCall(pending.host, 'tfa_login', { token: pending.tfaToken, code, trustdevice: 1, device: DEVICE_NAME });
      const token: string = j.auth || j.token || '';
      if (!token) throw new PCloudError(-1, 'pCloud did not accept the code.');
      const a: PCloudAuth = { host: pending.host, kind: 'auth', token, email: user };
      setAuth(a);
      const info = await rawCall(a.host, 'userinfo', authParam(a));
      a.email = info.email ?? user;
      return { auth: a, user: { email: a.email, quota: info.quota ?? 0, used: info.usedquota ?? 0 } };
    } catch (e) {
      if (e instanceof PCloudError && e.asksForCode) throw new CodeNeeded(pending.host, pending.tfaToken, true, e.message);
      throw e;
    }
  }

  const hosts = opts.onlyHost ? [opts.onlyHost] : pending ? [pending.host] : ['eapi.pcloud.com', 'api.pcloud.com'];
  let last: PCloudError | null = null;
  for (const host of hosts) {
    try {
      const j = await rawCall(host, 'userinfo', { getauth: 1, logout: 1, username: user, password, device: DEVICE_NAME, code });
      const a: PCloudAuth = { host, kind: 'auth', token: j.auth, email: j.email ?? user };
      setAuth(a);
      return { auth: a, user: { email: a.email, quota: j.quota ?? 0, used: j.usedquota ?? 0 } };
    } catch (e) {
      if (!(e instanceof PCloudError)) throw e;
      // pCloud knows this account and wants a code: stop here, do not try the other server.
      if (e.code === TFA_REQUIRED) throw new CodeNeeded(host, e.token, false, e.message);
      if (e.asksForCode) throw new CodeNeeded(host, undefined, !!code && e.code !== 1022, e.message);
      last = e;
      // "Log in failed" on one server may only mean the account lives on the other one.
      if (e.code !== 2000 && e.code !== 2321) throw e;
    }
  }
  if (last?.code === 2000) throw new PCloudError(2000, 'Wrong email or password.');
  throw last ?? new Error('Could not reach pCloud.');
}

/** Uses a token the user pasted (an OAuth access token or an auth token), on either server. */
export async function loginWithToken(token: string): Promise<{ auth: PCloudAuth; user: PCloudUser }> {
  let lastErr: unknown;
  for (const host of ['eapi.pcloud.com', 'api.pcloud.com']) {
    for (const kind of ['token', 'auth'] as const) {
      try {
        const j = await rawCall(host, 'userinfo', { ...(kind === 'auth' ? { auth: token.trim() } : { access_token: token.trim() }) });
        const a: PCloudAuth = { host, kind, token: token.trim(), email: j.email ?? 'pCloud' };
        setAuth(a);
        return { auth: a, user: { email: a.email, quota: j.quota ?? 0, used: j.usedquota ?? 0 } };
      } catch (e) {
        lastErr = e;
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('pCloud did not accept that token.');
}

export async function userInfo(): Promise<PCloudUser> {
  const j = await call('userinfo');
  return { email: j.email ?? auth?.email ?? '', quota: j.quota ?? 0, used: j.usedquota ?? 0 };
}

const folderPath = (p: string): string => {
  const body = p.slice(PCLOUD.length).replace(/\/+$/, '');
  return body === '' ? '/' : body.startsWith('/') ? body : '/' + body;
};

function remember(path: string, md: any) {
  ids.set(path, md.isfolder ? { id: md.folderid, isDir: true } : { id: md.fileid, isDir: false });
}

function toEntry(dir: string, md: any): Entry {
  const path = join(dir, md.name);
  remember(path, md);
  return {
    name: md.name,
    path,
    isDir: !!md.isfolder,
    size: md.isfolder ? 0 : (md.size ?? 0),
    mtime: md.modified ? Date.parse(md.modified) || 0 : 0,
    hidden: md.name.startsWith('.'),
  };
}

export async function listFolder(path: string): Promise<Entry[]> {
  const j = await call('listfolder', { path: folderPath(path), nofiles: 0 });
  return (j.metadata?.contents ?? []).map((md: any) => toEntry(path, md));
}

async function idOf(path: string): Promise<{ id: number; isDir: boolean }> {
  const hit = ids.get(path);
  if (hit) return hit;
  const j = await call('stat', { path: folderPath(path) });
  remember(path, j.metadata);
  return ids.get(path)!;
}

export async function mkdir(path: string): Promise<void> {
  const j = await call('createfolder', { path: folderPath(path) });
  remember(path, j.metadata);
}

export async function ensureFolder(path: string): Promise<number> {
  const j = await call('createfolderifnotexists', { path: folderPath(path) });
  remember(path, j.metadata);
  return j.metadata.folderid as number;
}

export async function rename(path: string, to: string): Promise<void> {
  const it = await idOf(path);
  const dest = parent(to) ?? PCLOUD + '/';
  const destId = await folderId(dest);
  await call(it.isDir ? 'renamefolder' : 'renamefile', { [it.isDir ? 'folderid' : 'fileid']: it.id, tofolderid: destId, toname: basename(to) });
  ids.delete(path);
}

export async function folderId(path: string): Promise<number> {
  if (folderPath(path) === '/') return 0;
  const hit = ids.get(path);
  if (hit?.isDir) return hit.id;
  const j = await call('stat', { path: folderPath(path) });
  remember(path, j.metadata);
  return j.metadata.folderid as number;
}

export async function remove(path: string): Promise<void> {
  const it = await idOf(path);
  if (it.isDir) await call('deletefolderrecursive', { folderid: it.id });
  else await call('deletefile', { fileid: it.id });
  ids.delete(path);
}

export async function copy(path: string, to: string): Promise<void> {
  const it = await idOf(path);
  const destId = await folderId(parent(to) ?? PCLOUD + '/');
  await call(it.isDir ? 'copyfolder' : 'copyfile', { [it.isDir ? 'folderid' : 'fileid']: it.id, tofolderid: destId, toname: basename(to), noover: 1 });
}

export async function exists(path: string): Promise<boolean> {
  try {
    await call('stat', { path: folderPath(path) });
    return true;
  } catch (e) {
    if (e instanceof PCloudError && (e.code === 2009 || e.code === 2005)) return false;
    throw e;
  }
}

/** A direct download URL for a file (valid for a few hours). */
export async function fileLink(path: string): Promise<string> {
  const it = await idOf(path);
  const j = await call('getfilelink', { fileid: it.id, forcedownload: 1 });
  return `https://${j.hosts[0]}${j.path}`;
}

export async function thumbLink(path: string, size = 160): Promise<string | null> {
  try {
    const it = await idOf(path);
    const j = await call('getthumblink', { fileid: it.id, size: `${size}x${size}`, crop: 1 });
    return `https://${j.hosts[0]}${j.path}`;
  } catch {
    return null;
  }
}

/** The URL engine.upload PUTs the file body to. */
export async function uploadUrl(folder: string, name: string): Promise<string> {
  if (!auth) throw new PCloudError(2000, 'Sign in to pCloud first.');
  const id = await folderId(folder);
  return `https://${auth.host}/uploadfile?${q({ folderid: id, filename: name, nopartial: 1, ...authParam(auth) })}`;
}
