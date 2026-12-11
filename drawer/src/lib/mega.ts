// MEGA, through the megajs library (loaded only when MEGA is used). MEGA encrypts everything on
// the device, so names are decrypted here and file contents are decrypted while they download:
// the native downloader gets the AES key with the URL (see engine.download). Uploads are encrypted
// by megajs, which reads the local file through the WebView. Paths look like "mega:/Photos/a.jpg".

import { MEGA, basename, parent } from './paths';
import type { Entry } from './types';

/** What Drawer keeps after signing in: MEGA's session id and the account's master key. Never the password. */
export interface MegaSession {
  email: string;
  key: string;
  sid: string;
  name: string;
  user: string;
}

export interface MegaUser {
  email: string;
  quota: number;
  used: number;
}

export class MegaError extends Error {
  constructor(public code: number, message: string) {
    super(message);
  }
}

/** The account has two-factor sign-in on: ask for the 6-digit code from the authenticator app. */
export class MegaCodeNeeded extends Error {
  constructor(public rejected: boolean) {
    super(rejected ? 'MEGA did not accept that code. Check it in your authenticator app and try again.' : 'Enter the 6-digit code from your authenticator app.');
  }
}

/** A direct download for one file: the URL serves the encrypted bytes, key and iv decrypt them (AES-128-CTR). */
export interface MegaDownload {
  url: string;
  size: number;
  aesKey: string;
  aesIv: string;
}

type Lib = typeof import('megajs');
type Storage = InstanceType<Lib['Storage']>;
type Node = Storage['root'];

let libP: Promise<Lib> | null = null;
const lib = () => (libP ??= import('megajs'));

let storage: Storage | null = null;
let session: MegaSession | null = null;
let loadedAt = 0;
let stale = true;
let loading: Promise<void> | null = null;

/** No long-poll connection and no automatic tree load: Drawer reloads the tree when it needs it. */
const OPTS = { keepalive: false, autoload: false, userAgent: null } as const;
/** Listings older than this are fetched again, so changes made on other devices show up. */
const FRESH_MS = 30_000;

/** pulls "-9" out of megajs's "ENOENT (-9): ..." messages */
export function errorCode(e: unknown): number {
  const m = /\((-\d+)\)/.exec(String((e as any)?.message ?? e));
  return m ? Number(m[1]) : 0;
}

export function friendly(e: unknown): Error {
  if (e instanceof MegaError || e instanceof MegaCodeNeeded) return e;
  const code = errorCode(e);
  switch (code) {
    case -9:
      return new MegaError(code, 'Wrong email or password. If you just signed up, open the confirmation link MEGA emailed you first.');
    case -15:
      return new MegaError(code, 'MEGA signed you out. Sign in again.');
    case -16:
      return new MegaError(code, 'MEGA has blocked this account. Sign in at mega.io to see why.');
    case -17:
    case -24:
      return new MegaError(code, 'Your MEGA storage is full.');
    case -3:
    case -18:
      return new MegaError(code, 'MEGA is busy right now. Try again in a moment.');
    case -4:
    case -6:
    case -19:
      return new MegaError(code, 'Too many tries. Wait a few minutes and try again.');
    case -11:
      return new MegaError(code, 'MEGA says you do not have access to that.');
    case -12:
      return new MegaError(code, 'A file or folder with that name already exists in MEGA.');
    case 0:
      return new MegaError(-1, /fetch|network|load failed/i.test(String((e as any)?.message)) ? 'Could not reach MEGA. Check the connection.' : `MEGA: ${(e as any)?.message ?? e}`);
    default:
      return new MegaError(code, `MEGA error ${code}.`);
  }
}

async function guard<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    throw friendly(e);
  }
}

// ------------------------------------------------------------------ signing in

function sessionOf(s: Storage, email: string): MegaSession {
  const j = s.toJSON();
  return { email: s.email || email, key: j.key, sid: j.sid, name: j.name ?? '', user: j.user ?? '' };
}

/**
 * Signs in with email and password, plus the authenticator code when the account asks for one.
 * Throws [MegaCodeNeeded] when MEGA wants that code (call again with it).
 */
export async function login(email: string, password: string, code?: string): Promise<{ session: MegaSession; user: MegaUser }> {
  const { Storage } = await lib();
  const c = code?.replace(/\s+/g, '') || undefined;
  let s: Storage;
  try {
    s = await new Storage({ ...OPTS, email: email.trim(), password, secondFactorCode: c }).ready;
  } catch (e) {
    const n = errorCode(e);
    if (n === -26) throw new MegaCodeNeeded(!!c);
    // The password was already accepted when MEGA asked for the code, so a failure now is the code.
    if (c && (n === -9 || n === -5)) throw new MegaCodeNeeded(true);
    throw friendly(e);
  }
  storage = s;
  session = sessionOf(s, email.trim());
  stale = true;
  return { session, user: await userInfo() };
}

/** Picks up a saved session (no network until the first call that needs it). */
export async function restore(saved: MegaSession | null): Promise<void> {
  session = saved;
  storage = null;
  stale = true;
  if (!saved) return;
  const { Storage } = await lib();
  storage = Storage.fromJSON({ key: saved.key, sid: saved.sid, name: saved.name, user: saved.user, options: { ...OPTS, email: saved.email } as any });
}

export function signOut() {
  const s = storage;
  storage = null;
  session = null;
  stale = true;
  if (s) {
    // Ends the session on MEGA's side too; failures do not matter, the session is forgotten here.
    void s.api.request({ a: 'sml' } as any).catch(() => {});
    void s.close().catch(() => {});
  }
}

export const signedIn = () => !!session;

async function ready(): Promise<Storage> {
  if (!storage && session) await restore(session);
  if (!storage) throw new MegaError(-15, 'Sign in to MEGA first.');
  return storage;
}

export async function userInfo(): Promise<MegaUser> {
  const s = await ready();
  const a = await guard(() => s.getAccountInfo());
  return { email: session?.email ?? s.email ?? '', quota: a.spaceTotal ?? 0, used: a.spaceUsed ?? 0 };
}

// ------------------------------------------------------------------ the file tree

/** Loads (or reloads) the whole file tree; MEGA sends it in one answer. */
async function tree(force = false): Promise<Storage> {
  const s = await ready();
  if (!force && !stale && Date.now() - loadedAt < FRESH_MS && s.root) return s;
  loading ??= guard(() => s.reload(true))
    .then(() => {
      loadedAt = Date.now();
      stale = false;
    })
    .finally(() => (loading = null));
  await loading;
  return s;
}

/** Marks the tree out of date after a change, so the next listing fetches it again. */
const changed = () => (stale = true);

const parts = (p: string) => p.slice(MEGA.length).split('/').filter(Boolean);

function find(s: Storage, path: string): Node | null {
  let n: Node | undefined = s.root;
  for (const name of parts(path)) {
    n = n?.children?.find((c) => c.name === name);
    if (!n) return null;
  }
  return n ?? null;
}

async function nodeAt(path: string): Promise<Node> {
  let n = find(await tree(), path);
  if (!n) n = find(await tree(true), path);
  if (!n) throw new MegaError(-9, `“${basename(path)}” is not in MEGA any more.`);
  return n;
}

async function folderAt(path: string): Promise<Node> {
  const n = await nodeAt(path);
  if (!n.directory) throw new MegaError(-2, `“${basename(path)}” is not a folder.`);
  return n;
}

function toEntry(dir: string, n: Node): Entry {
  const name = n.name ?? '(name cannot be read)';
  return {
    name,
    path: `${dir.replace(/\/+$/, '')}/${name}`,
    isDir: !!n.directory,
    size: n.directory ? 0 : (n.size ?? 0),
    mtime: (n.timestamp ?? 0) * 1000,
    hidden: name.startsWith('.'),
  };
}

export async function listFolder(path: string, force = false): Promise<Entry[]> {
  const s = await tree(force);
  const n = find(s, path) ?? (await folderAt(path));
  return (n.children ?? []).map((c) => toEntry(path, c));
}

export async function exists(path: string): Promise<boolean> {
  return !!find(await tree(), path);
}

export async function mkdir(path: string): Promise<void> {
  const dir = await folderAt(parent(path) ?? MEGA + '/');
  await guard(() => dir.mkdir(basename(path)));
  changed();
}

/** Creates the folder (and any missing ones above it) unless it is already there. */
export async function ensureFolder(path: string): Promise<void> {
  let s = await tree();
  let at: Node = s.root;
  for (const name of parts(path)) {
    let next = at.children?.find((c) => c.name === name && c.directory);
    if (!next) {
      next = await guard(() => at.mkdir(name));
      changed();
    }
    at = next;
  }
}

/** Renames and/or moves in one go (MEGA moves first, then renames). */
export async function rename(path: string, to: string): Promise<void> {
  const n = await nodeAt(path);
  const from = parent(path);
  const dest = parent(to) ?? MEGA + '/';
  if (from !== dest) {
    const d = await folderAt(dest);
    await guard(() => n.moveTo(d));
  }
  if (basename(to) !== n.name) await guard(() => n.rename(basename(to)));
  changed();
}

/** Moves to MEGA's Rubbish Bin, where it can be brought back from mega.nz. */
export async function remove(path: string): Promise<void> {
  const n = await nodeAt(path);
  await guard(() => n.delete(false));
  changed();
}

/** Copies on MEGA's side (no download): files directly, folders one level at a time. */
export async function copy(path: string, to: string): Promise<void> {
  const n = await nodeAt(path);
  if (n.directory) {
    await ensureFolder(to);
    for (const c of [...(n.children ?? [])]) await copy(`${path}/${c.name}`, `${to}/${c.name}`);
    return;
  }
  const s = await tree();
  const dest = await folderAt(parent(to) ?? MEGA + '/');
  const r: any = await guard(() => n.copyTo(dest));
  changed();
  const handle: string | undefined = r?.f?.[0]?.h;
  if (handle && basename(to) !== n.name) {
    await tree(true);
    const made = s.files[handle];
    if (made) await guard(() => made.rename(basename(to)));
    changed();
  }
}

// ------------------------------------------------------------------ transfers

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

/** MEGA's 32-byte file key → the AES-128 key and the CTR starting block (8-byte nonce, then a zero counter). */
export function contentCipher(fileKey: Uint8Array): { aesKey: string; aesIv: string } {
  if (fileKey.length !== 32) throw new MegaError(-14, 'MEGA sent a file key Drawer could not use.');
  const k = new Uint8Array(16);
  for (let i = 0; i < 16; i++) k[i] = fileKey[i] ^ fileKey[i + 16];
  const iv = new Uint8Array(16);
  iv.set(fileKey.subarray(16, 24), 0);
  return { aesKey: hex(k), aesIv: hex(iv) };
}

/** A temporary URL for the encrypted file plus what the downloader needs to decrypt it. */
export async function download(path: string): Promise<MegaDownload> {
  const n = await nodeAt(path);
  if (n.directory) throw new MegaError(-2, 'That is a folder.');
  if (!n.key) throw new MegaError(-14, `Drawer cannot decrypt “${basename(path)}”.`);
  const s = await ready();
  const r: any = await guard(() => s.api.request({ a: 'g', g: 1, ssl: 2, n: n.nodeId } as any));
  if (!r?.g) throw new MegaError(-9, `MEGA would not hand out “${basename(path)}”.`);
  return { url: r.g, size: r.s ?? n.size ?? 0, ...contentCipher(new Uint8Array(n.key)) };
}

/** Local files are read in pieces this big (Windows would otherwise load the whole file at once). */
const READ_STEP = 8 * 1024 * 1024;

/** Reads a local file through the WebView in ranges; falls back to one stream if ranges are not served. */
export async function* readLocal(fileUrl: string, size: number, get: typeof fetch = fetch): AsyncGenerator<Uint8Array> {
  let pos = 0;
  while (pos < size) {
    const end = Math.min(size, pos + READ_STEP) - 1;
    const r = await get(fileUrl, { headers: { Range: `bytes=${pos}-${end}` } });
    if (!r.ok) throw new MegaError(-1, `Could not read the file (error ${r.status}).`);
    if (r.status !== 206) {
      // The whole file came back: stream it once from the start.
      if (pos !== 0 || !r.body) throw new MegaError(-1, 'Could not read the file in pieces.');
      const reader = r.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return;
        if (value?.length) yield value;
      }
    }
    const piece = new Uint8Array(await r.arrayBuffer());
    if (!piece.length) throw new MegaError(-1, 'The file ended sooner than expected.');
    yield piece;
    pos += piece.length;
  }
}

/**
 * Encrypts and uploads one local file, read through `fileUrl` (the WebView's view of the file).
 * `onBytes` gets the bytes sent so far; `isCancelled` is checked between pieces.
 */
export async function upload(fileUrl: string, remote: string, size: number, onBytes: (n: number) => void, isCancelled: () => boolean): Promise<void> {
  const dir = await folderAt(parent(remote) ?? MEGA + '/');
  const up: any = dir.upload({ name: basename(remote), size });
  let failed: unknown = null;
  up.on('error', (e: unknown) => (failed ??= e));
  up.on('progress', (p: { bytesUploaded: number }) => onBytes(p.bytesUploaded));
  const done: Promise<unknown> = up.complete;
  done.catch(() => {});
  try {
    for await (const piece of readLocal(fileUrl, size)) {
      if (isCancelled()) {
        up.destroy();
        return;
      }
      if (failed) throw failed;
      // megajs takes up to ~1 MB at a time; hand it smaller slices so memory stays flat.
      for (let i = 0; i < piece.length; i += 1 << 20) {
        if (!up.write(piece.subarray(i, i + (1 << 20)))) await new Promise<void>((ok) => up.once('drain', ok));
      }
    }
    if (isCancelled()) {
      up.destroy();
      return;
    }
    up.end();
    await done;
  } catch (e) {
    up.destroy();
    throw friendly(failed ?? e);
  } finally {
    changed();
  }
}
