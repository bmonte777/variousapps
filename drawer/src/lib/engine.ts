// One API for the three places the UI can run. Android goes through the Drawer Capacitor plugin
// (Java), Windows through Tauri commands (Rust), and a plain browser uses an in-memory sample
// disk so the screens can be built and checked without a device.

import { Capacitor, registerPlugin } from '@capacitor/core';
import { isAndroid, isTauri, platform } from './platform';
import type { ArchiveEntry, ArchiveFormat, Entry, EngineStatus, FileItem, Progress, Root, TrashItem } from './types';
import { previewEngine } from './preview';

export interface Engine {
  status(): Promise<EngineStatus>;
  openAllFilesSettings(): Promise<void>;
  roots(): Promise<{ roots: Root[] }>;
  list(a: { path: string }): Promise<{ entries: Entry[] }>;
  stat(a: { path: string }): Promise<Entry>;
  mkdir(a: { path: string }): Promise<void>;
  rename(a: { path: string; to: string }): Promise<void>;
  exists(a: { paths: string[] }): Promise<{ exists: boolean[] }>;
  remove(a: { job: string; paths: string[]; trash: boolean }): Promise<void>;
  trashList(): Promise<{ items: TrashItem[] }>;
  trashRestore(a: { ids: string[] }): Promise<{ restored: number }>;
  trashEmpty(a: { ids: string[] }): Promise<void>;
  copy(a: { job: string; items: FileItem[]; move: boolean; overwrite: boolean }): Promise<void>;
  cancel(a: { job: string }): Promise<void>;
  size(a: { paths: string[] }): Promise<{ bytes: number; files: number; dirs: number }>;
  walk(a: { path: string }): Promise<{ files: { rel: string; size: number }[]; dirs: string[] }>;
  archiveList(a: { path: string; password?: string }): Promise<{ entries: ArchiveEntry[]; encrypted: boolean }>;
  /** `entries` are inner paths to extract (folders include their contents); `base` is stripped from the front of each output path. Empty `entries` extracts everything. */
  archiveExtract(a: { job: string; path: string; dest: string; entries: string[]; base: string; password?: string; overwrite: boolean }): Promise<void>;
  archiveCreate(a: { job: string; paths: string[]; dest: string; format: ArchiveFormat; password?: string }): Promise<void>;
  thumb(a: { path: string; size: number }): Promise<{ path: string }>;
  open(a: { path: string }): Promise<void>;
  share(a: { paths: string[] }): Promise<void>;
  search(a: { job: string; path: string; query: string; max: number }): Promise<{ entries: Entry[]; truncated: boolean }>;
  /** With aesKey/aesIv (hex) the bytes are AES-128-CTR decrypted on the way to disk (MEGA). */
  download(a: { job: string; url: string; dest: string; size: number; aesKey?: string; aesIv?: string }): Promise<void>;
  upload(a: { job: string; url: string; path: string; size: number }): Promise<{ body: string }>;
  readText(a: { path: string; max: number }): Promise<{ text: string; truncated: boolean }>;
  /** Plain HTTPS GET made by the native side, so there is no CORS and no WebView limit. */
  httpGet(a: { url: string }): Promise<{ body: string }>;
  /** A URL an <img>/<video>/<audio> can load for a local file. */
  fileUrl(path: string): string;
  onProgress(cb: (p: Progress) => void): Promise<() => void>;
  onVolumes(cb: () => void): Promise<() => void>;
}

// ------------------------------------------------------------------ Android
type DrawerPlugin = any;

function androidEngine(): Engine {
  const P = registerPlugin<DrawerPlugin>('Drawer');
  const call = (m: string, a?: unknown) => P[m](a ?? {});
  return {
    status: async () => ({ platform: 'android', ...(await call('status')) }) as EngineStatus,
    openAllFilesSettings: () => call('openAllFilesSettings'),
    roots: () => call('roots'),
    list: (a) => call('list', a),
    stat: (a) => call('stat', a),
    mkdir: (a) => call('mkdir', a),
    rename: (a) => call('rename', a),
    exists: (a) => call('exists', a),
    remove: (a) => call('remove', a),
    trashList: () => call('trashList'),
    trashRestore: (a) => call('trashRestore', a),
    trashEmpty: (a) => call('trashEmpty', a),
    copy: (a) => call('copy', a),
    cancel: (a) => call('cancel', a),
    size: (a) => call('size', a),
    walk: (a) => call('walk', a),
    archiveList: (a) => call('archiveList', a),
    archiveExtract: (a) => call('archiveExtract', a),
    archiveCreate: (a) => call('archiveCreate', a),
    thumb: (a) => call('thumb', a),
    open: (a) => call('open', a),
    share: (a) => call('share', a),
    search: (a) => call('search', a),
    download: (a) => call('download', a),
    upload: (a) => call('upload', a),
    readText: (a) => call('readText', a),
    httpGet: (a) => call('httpGet', a),
    fileUrl: (p) => Capacitor.convertFileSrc(p),
    onProgress: async (cb) => {
      const h = await P.addListener('progress', cb);
      return () => void h.remove();
    },
    onVolumes: async (cb) => {
      const h = await P.addListener('volumes', cb);
      return () => void h.remove();
    },
  };
}

// ------------------------------------------------------------------ Windows
function tauriEngine(): Engine {
  const inv = async (cmd: string, args?: Record<string, unknown>) => {
    const { invoke } = await import('@tauri-apps/api/core');
    // every Rust command takes one struct named `a`
    return invoke<any>('drawer_' + cmd, { a: args ?? {} });
  };
  let convert: ((p: string) => string) | null = null;
  void import('@tauri-apps/api/core').then((m) => (convert = m.convertFileSrc));
  return {
    status: async () => ({ platform: 'windows', sdk: 0, allFiles: true, ...(await inv('status')) }) as EngineStatus,
    openAllFilesSettings: async () => {},
    roots: () => inv('roots'),
    list: (a) => inv('list', a),
    stat: (a) => inv('stat', a),
    mkdir: (a) => inv('mkdir', a),
    rename: (a) => inv('rename', a),
    exists: (a) => inv('exists', a),
    remove: (a) => inv('remove', a),
    trashList: () => inv('trash_list'),
    trashRestore: (a) => inv('trash_restore', a),
    trashEmpty: (a) => inv('trash_empty', a),
    copy: (a) => inv('copy', a),
    cancel: (a) => inv('cancel', a),
    size: (a) => inv('size', a),
    walk: (a) => inv('walk', a),
    archiveList: (a) => inv('archive_list', a),
    archiveExtract: (a) => inv('archive_extract', a),
    archiveCreate: (a) => inv('archive_create', a),
    thumb: (a) => inv('thumb', a),
    open: (a) => inv('open', a),
    share: async (a) => {
      // Windows has no share sheet: reveal the first item in Explorer instead.
      await inv('reveal', { path: a.paths[0] });
    },
    search: (a) => inv('search', a),
    download: (a) => inv('download', a),
    upload: (a) => inv('upload', a),
    readText: (a) => inv('read_text', a),
    httpGet: (a) => inv('http_get', a),
    fileUrl: (p) => (convert ? convert(p) : p),
    onProgress: async (cb) => {
      const { listen } = await import('@tauri-apps/api/event');
      const un = await listen<Progress>('drawer-progress', (e) => cb(e.payload));
      return un;
    },
    onVolumes: async () => () => {},
  };
}

export const engine: Engine = isAndroid ? androidEngine() : isTauri ? tauriEngine() : previewEngine(platform);

/** Job ids are only used to match progress events and to cancel. */
export function newJob(): string {
  return Math.random().toString(36).slice(2, 10);
}
