// Everything the screens share: where you are, what is selected, the clipboard, running jobs and
// the operations (open, paste, delete, rename, archives, pCloud, MEGA). The screens only call these.

import { SvelteSet } from 'svelte/reactivity';
import { engine, newJob } from './engine';
import * as pc from './pcloud';
import * as mg from './mega';
import { ARCH, MEGA, PCLOUD, archivePath, basename, extOf, isCloud, isInside, join, kindOf, parent, splitArchive } from './paths';
import { badName, isArchiveName, plural, uniqueName, viewable } from './format';
import { indexArchive, innerParent } from './archive';
import { settings, set, save } from './settings.svelte';
import type { ArchiveEntry, ArchiveFormat, EngineStatus, Entry, JobKind, Progress, Root, TrashItem } from './types';

export interface JobView {
  id: string;
  kind: JobKind;
  title: string;
  name: string;
  done: number;
  total: number;
  files: number;
  filesTotal: number;
  state: 'running' | 'done' | 'error' | 'cancelled';
  error?: string;
}

export type Dialog =
  | { type: 'input'; title: string; label: string; value: string; confirm: string; secret?: boolean; validate?: (v: string) => string | null; resolve: (v: string | null) => void }
  | { type: 'confirm'; title: string; body: string; confirm: string; danger?: boolean; resolve: (ok: boolean) => void }
  | { type: 'conflict'; names: string[]; resolve: (r: 'replace' | 'keep' | 'skip' | null) => void }
  | { type: 'compress'; count: number; suggested: string; resolve: (r: { name: string; format: ArchiveFormat; password: string } | null) => void }
  | { type: 'properties'; entries: Entry[] }
  | { type: 'sort' }
  | { type: 'pcloud' }
  | { type: 'mega' }
  | { type: 'menu'; entry: Entry | null; x: number; y: number };

export const app = $state({
  ready: false,
  status: null as EngineStatus | null,
  gate: false,
  roots: [] as Root[],
  path: '',
  entries: [] as Entry[],
  loading: false,
  error: '',
  history: [] as string[],
  view: 'files' as 'files' | 'trash',
  clipboard: null as { mode: 'copy' | 'cut'; items: Entry[]; from: string } | null,
  jobs: [] as JobView[],
  toasts: [] as { id: number; text: string; kind: 'info' | 'error' }[],
  dialog: null as Dialog | null,
  viewer: null as { entries: Entry[]; index: number } | null,
  search: null as { q: string; results: Entry[]; busy: boolean; truncated: boolean } | null,
  trash: [] as TrashItem[],
  settingsOpen: false,
  sidebarOpen: false,
  selecting: false,
  pcloudUser: null as pc.PCloudUser | null,
  megaUser: null as mg.MegaUser | null,
});

export const selected = new SvelteSet<string>();

export const msg = (e: unknown): string => {
  if (typeof e === 'string') return e;
  const m = (e as any)?.message ?? (e as any)?.errorMessage ?? (e as any)?.error;
  return m ? String(m) : 'Something went wrong.';
};

let toastId = 0;
export function toast(text: string, kind: 'info' | 'error' = 'info') {
  const id = ++toastId;
  app.toasts.push({ id, text, kind });
  setTimeout(() => {
    const i = app.toasts.findIndex((t) => t.id === id);
    if (i >= 0) app.toasts.splice(i, 1);
  }, kind === 'error' ? 6000 : 3200);
}

// ------------------------------------------------------------------ dialogs
export function ask<T>(make: (resolve: (v: T) => void) => Dialog): Promise<T> {
  return new Promise((resolve) => {
    app.dialog = make((v) => {
      app.dialog = null;
      resolve(v);
    });
  });
}

export const askText = (title: string, label: string, value = '', confirm = 'OK', opts: { secret?: boolean; validate?: (v: string) => string | null } = {}) =>
  ask<string | null>((resolve) => ({ type: 'input', title, label, value, confirm, resolve, ...opts }));

export const askConfirm = (title: string, body: string, confirm: string, danger = false) => ask<boolean>((resolve) => ({ type: 'confirm', title, body, confirm, danger, resolve }));

export function closeDialog() {
  const d = app.dialog;
  if (!d) return;
  if (d.type === 'input' || d.type === 'compress') d.resolve(null);
  else if (d.type === 'confirm') d.resolve(false);
  else if (d.type === 'conflict') d.resolve(null);
  else app.dialog = null;
  app.dialog = null;
}

// ------------------------------------------------------------------ jobs
const cancelled = new Set<string>();

function addJob(kind: JobKind, title: string, id = newJob()): JobView {
  app.jobs.push({ id, kind, title, name: '', done: 0, total: 0, files: 0, filesTotal: 0, state: 'running' });
  return app.jobs[app.jobs.length - 1];
}

function finishJob(id: string, state: JobView['state'], error?: string) {
  const j = app.jobs.find((x) => x.id === id);
  if (!j) return;
  if (j.state === 'running') {
    j.state = state;
    j.error = error;
  }
  if (state === 'done') setTimeout(() => dropJob(id), 2500);
}

export function dropJob(id: string) {
  const i = app.jobs.findIndex((j) => j.id === id);
  if (i >= 0) app.jobs.splice(i, 1);
}

export async function cancelJob(id: string) {
  cancelled.add(id);
  try {
    await engine.cancel({ job: id });
  } catch {
    /* already finished */
  }
}

/** Progress of single-file transfers that belong to a bigger job of ours. */
const subJobs = new Map<string, { parent: string; base: number }>();

function onProgress(p: Progress) {
  const sub = subJobs.get(p.job);
  if (sub) {
    const parentJob = app.jobs.find((x) => x.id === sub.parent);
    if (parentJob) parentJob.done = sub.base + p.done;
    return;
  }
  const j = app.jobs.find((x) => x.id === p.job);
  if (!j) return;
  j.name = p.name || j.name;
  j.done = p.done;
  j.total = p.total;
  j.files = p.files;
  j.filesTotal = p.filesTotal;
  if (p.state === 'error') finishJob(p.job, 'error', p.error);
  else if (p.state === 'cancelled') finishJob(p.job, 'cancelled');
}

/** Runs a native job and keeps the job list in step with the outcome. */
async function native(kind: JobKind, title: string, run: (job: string) => Promise<unknown>): Promise<boolean> {
  const j = addJob(kind, title);
  try {
    await run(j.id);
    if (cancelled.has(j.id)) finishJob(j.id, 'cancelled');
    else finishJob(j.id, 'done');
    return !cancelled.has(j.id);
  } catch (e) {
    finishJob(j.id, cancelled.has(j.id) ? 'cancelled' : 'error', msg(e));
    if (!cancelled.has(j.id)) toast(msg(e), 'error');
    return false;
  }
}

// ------------------------------------------------------------------ start up
export async function init() {
  app.status = await engine.status();
  if (app.status.platform === 'android' && !app.status.allFiles) app.gate = true;
  await engine.onProgress(onProgress);
  await engine.onVolumes(() => void refreshRoots());
  if (settings.pcloud) {
    pc.setAuth(settings.pcloud);
    void pc.userInfo().then((u) => (app.pcloudUser = u)).catch(() => {});
  }
  if (settings.mega) {
    void mg
      .restore(settings.mega)
      .then(() => mg.userInfo())
      .then((u) => (app.megaUser = u))
      .catch(() => {});
  }
  if (!app.gate) await begin();
  app.ready = true;
}

/** After the permission is granted (or on Windows straight away). */
export async function begin() {
  await refreshRoots();
  const first = app.roots.find((r) => r.kind === 'place' && r.label === 'Downloads') ?? app.roots[0];
  const want = settings.startPath || settings.lastPath || first?.path || '';
  await go(want, false, true);
}

export async function recheckPermission() {
  if (!app.status) return;
  const s = await engine.status();
  app.status = s;
  if (s.allFiles && app.gate) {
    app.gate = false;
    await begin();
  }
}

export async function refreshRoots() {
  try {
    app.roots = (await engine.roots()).roots;
  } catch (e) {
    toast(msg(e), 'error');
  }
}

// ------------------------------------------------------------------ browsing
const archiveCache = new Map<string, Map<string, ArchiveEntry[]>>();
let navToken = 0;

async function archiveTree(archive: string, password?: string): Promise<Map<string, ArchiveEntry[]>> {
  const hit = archiveCache.get(archive);
  if (hit) return hit;
  const r = await engine.archiveList({ path: archive, password });
  const tree = indexArchive(r.entries);
  archiveCache.set(archive, tree);
  return tree;
}

/** Set by reload(): the next MEGA listing fetches the tree again instead of using the copy in memory. */
let forceList = false;

async function listAt(path: string): Promise<Entry[]> {
  const k = kindOf(path);
  const force = forceList;
  forceList = false;
  if (k === 'local') return (await engine.list({ path })).entries;
  if (k === 'pcloud') return pc.listFolder(path);
  if (k === 'mega') return mg.listFolder(path, force);
  const { archive, inner } = splitArchive(path);
  const tree = await archiveTree(archive);
  return (tree.get(inner) ?? []).map((e) => ({ name: basename(e.path), path: archivePath(archive, e.path), isDir: e.isDir, size: e.size, mtime: e.mtime, hidden: false }));
}

export async function go(path: string, push = true, first = false) {
  const token = ++navToken;
  app.view = 'files';
  app.search = null;
  app.loading = true;
  app.sidebarOpen = false;
  try {
    const entries = await listAt(path);
    if (token !== navToken) return;
    if (push && app.path && app.path !== path) app.history.push(app.path);
    app.path = path;
    app.entries = entries;
    app.error = '';
    clearSelection();
    if (kindOf(path) !== 'archive') {
      settings.lastPath = path;
      save();
    }
  } catch (e) {
    if (token !== navToken) return;
    if (/password/i.test(msg(e)) && kindOf(path) === 'archive') {
      const pw = await askText('This archive is locked', 'Password', '', 'Open', { secret: true });
      if (pw) {
        const { archive } = splitArchive(path);
        archiveCache.delete(archive);
        try {
          await archiveTree(archive, pw);
          app.loading = false;
          return go(path, push);
        } catch (e2) {
          toast(msg(e2), 'error');
        }
      }
    } else if (first) {
      // Saved place is gone (a removed SD card, say): fall back to the first storage.
      app.path = '';
      const fallback = app.roots.find((r) => r.kind === 'internal') ?? app.roots[0];
      if (fallback && fallback.path !== path) {
        app.loading = false;
        return go(fallback.path, false);
      }
      app.error = msg(e);
    } else toast(msg(e), 'error');
  } finally {
    if (token === navToken) app.loading = false;
  }
}

export function reload() {
  forceList = true;
  return go(app.path, false);
}

export function up() {
  const p = parent(app.path);
  if (p) return go(p);
  // top of an archive / pCloud: leave it
  return Promise.resolve();
}

export function back(): boolean {
  if (app.dialog) {
    closeDialog();
    return true;
  }
  if (app.viewer) {
    app.viewer = null;
    return true;
  }
  if (app.settingsOpen) {
    app.settingsOpen = false;
    return true;
  }
  if (app.sidebarOpen) {
    app.sidebarOpen = false;
    return true;
  }
  if (selected.size || app.selecting) {
    clearSelection();
    return true;
  }
  if (app.search) {
    app.search = null;
    return true;
  }
  if (app.view === 'trash') {
    app.view = 'files';
    return true;
  }
  if (app.history.length) {
    const prev = app.history.pop()!;
    void go(prev, false);
    return true;
  }
  const p = parent(app.path);
  if (p && kindOf(app.path) !== 'local') {
    void go(p, false);
    return true;
  }
  return false;
}

// ------------------------------------------------------------------ selection
export function clearSelection() {
  selected.clear();
  app.selecting = false;
}

export function toggle(path: string) {
  if (selected.has(path)) selected.delete(path);
  else selected.add(path);
  app.selecting = selected.size > 0 || app.selecting;
  if (!selected.size) app.selecting = false;
}

export function selectAll(visible: Entry[]) {
  for (const e of visible) selected.add(e.path);
  app.selecting = true;
}

export function visibleEntries(): Entry[] {
  const src = app.search ? app.search.results : app.entries;
  return settings.showHidden ? src : src.filter((e) => !e.hidden);
}

export function selectedEntries(): Entry[] {
  const all = app.search ? app.search.results : app.entries;
  return all.filter((e) => selected.has(e.path));
}

// ------------------------------------------------------------------ opening
function cacheFile(name: string): string {
  const base = app.status?.cacheDir ?? '/tmp';
  return join(join(base, 'open'), name);
}

/** Brings a file inside an archive or on pCloud to a real local path. */
async function materialize(e: Entry): Promise<string | null> {
  const k = kindOf(e.path);
  if (k === 'local') return e.path;
  const dir = join(app.status?.cacheDir ?? '/tmp', 'open');
  const local = join(dir, `${Date.now().toString(36)}-${e.name}`);
  if (k === 'archive') {
    const { archive, inner } = splitArchive(e.path);
    const ok = await native('extract', `Opening ${e.name}`, (job) => engine.archiveExtract({ job, path: archive, dest: dir, entries: [inner], base: innerParent(inner), overwrite: true }));
    return ok ? join(dir, e.name) : null;
  }
  if (k === 'mega') {
    const d = await mg.download(e.path);
    const ok = await native('download', `Opening ${e.name}`, (job) => engine.download({ job, url: d.url, dest: local, size: d.size, aesKey: d.aesKey, aesIv: d.aesIv }));
    return ok ? local : null;
  }
  const url = await pc.fileLink(e.path);
  const ok = await native('download', `Opening ${e.name}`, (job) => engine.download({ job, url, dest: local, size: e.size }));
  return ok ? local : null;
}

export async function openEntry(e: Entry) {
  try {
    if (e.isDir) return go(e.path);
    const k = kindOf(e.path);
    if (k === 'local' && isArchiveName(e.name)) return go(archivePath(e.path, ''));
    const v = viewable(e.name);
    if (v === 'image' || v === 'video' || v === 'audio') {
      const same = visibleEntries().filter((x) => !x.isDir && viewable(x.name) === v);
      const index = Math.max(0, same.findIndex((x) => x.path === e.path));
      app.viewer = { entries: same.length ? same : [e], index };
      return;
    }
    if (v === 'text' && e.size < 2_000_000) {
      app.viewer = { entries: [e], index: 0 };
      return;
    }
    const local = await materialize(e);
    if (local) await engine.open({ path: local });
  } catch (err) {
    toast(msg(err), 'error');
  }
}

/** URL for showing an entry inside the viewer (local file, a pCloud link, or a decrypted MEGA copy). */
export async function viewUrl(e: Entry): Promise<string> {
  const k = kindOf(e.path);
  if (k === 'local') return engine.fileUrl(e.path);
  if (k === 'pcloud') return pc.fileLink(e.path);
  const local = await materialize(e);
  if (!local) throw new Error('Could not open that file.');
  return engine.fileUrl(local);
}

export async function viewText(e: Entry): Promise<{ text: string; truncated: boolean }> {
  const local = await materialize(e);
  if (!local) throw new Error('Could not open that file.');
  return engine.readText({ path: local, max: 400_000 });
}

export async function openWith(e: Entry) {
  const local = await materialize(e);
  if (local) await engine.open({ path: local });
}

export async function shareSelected() {
  const items = selectedEntries().filter((e) => !e.isDir && kindOf(e.path) === 'local');
  if (!items.length) return toast('Pick files from storage to share.', 'error');
  try {
    await engine.share({ paths: items.map((e) => e.path) });
  } catch (e) {
    toast(msg(e), 'error');
  }
}

// ------------------------------------------------------------------ clipboard + paste
export function copySelected(cut: boolean) {
  const items = selectedEntries();
  if (!items.length) return;
  if (cut && kindOf(app.path) === 'archive') cut = false;
  app.clipboard = { mode: cut ? 'cut' : 'copy', items, from: app.path };
  clearSelection();
  toast(`${cut ? 'Cut' : 'Copied'} ${plural(items.length, 'item')}. Open a folder and tap Paste.`);
}

export function clearClipboard() {
  app.clipboard = null;
}

async function resolveConflicts(names: string[]): Promise<'replace' | 'keep' | 'skip' | null> {
  const taken = new Set(app.entries.map((e) => e.name.toLowerCase()));
  const clashes = names.filter((n) => taken.has(n.toLowerCase()));
  if (!clashes.length) return 'keep';
  return ask((resolve) => ({ type: 'conflict', names: clashes, resolve }));
}

export async function paste() {
  const clip = app.clipboard;
  if (!clip) return;
  const dest = app.path;
  const dk = kindOf(dest);
  if (dk === 'archive') return toast('Archives are read-only. Use “Add to archive” to make a new one.', 'error');
  const move = clip.mode === 'cut';
  const items = clip.items;
  const sk = kindOf(items[0].path);

  // a folder cannot go into itself
  if (sk === 'local' && dk === 'local') {
    for (const it of items) if (it.isDir && isInside(dest, it.path)) return toast(`Can’t put “${it.name}” inside itself.`, 'error');
  }
  if (move && parent(items[0].path) === dest && sk === dk) {
    app.clipboard = null;
    return toast('Already in this folder.');
  }

  const sameFolder = clip.from === dest;
  const res = sameFolder ? 'keep' : await resolveConflicts(items.map((i) => i.name));
  if (!res) return;
  const taken = new Set(app.entries.map((e) => e.name));
  const plan = items
    .map((it) => {
      const clash = taken.has(it.name) || [...taken].some((n) => n.toLowerCase() === it.name.toLowerCase());
      if (clash && res === 'skip') return null;
      const name = clash && res === 'keep' ? uniqueName(it.name, taken) : it.name;
      taken.add(name);
      return { it, name, to: join(dest, name), overwrite: clash && res === 'replace' };
    })
    .filter((x): x is NonNullable<typeof x> => !!x);
  if (!plan.length) return;
  const overwrite = plan.some((p) => p.overwrite);
  const title = `${move ? 'Moving' : 'Copying'} ${plural(plan.length, 'item')}`;

  let ok = false;
  try {
    if (sk === 'local' && dk === 'local') {
      ok = await native(move ? 'move' : 'copy', title, (job) => engine.copy({ job, items: plan.map((p) => ({ from: p.it.path, to: p.to })), move, overwrite }));
    } else if (sk === 'archive' && dk === 'local') {
      const { archive } = splitArchive(items[0].path);
      const inner = items.map((i) => splitArchive(i.path).inner);
      ok = await native('extract', `Extracting ${plural(plan.length, 'item')}`, (job) => engine.archiveExtract({ job, path: archive, dest, entries: inner, base: innerParent(inner[0]), overwrite }));
    } else if (sk === 'local' && isCloud(dk)) {
      ok = await uploadAll(dk, plan.map((p) => ({ from: p.it.path, to: p.to, isDir: p.it.isDir, size: p.it.size })), move);
    } else if (isCloud(sk) && dk === 'local') {
      ok = await downloadAll(sk, plan.map((p) => ({ from: p.it.path, to: p.to, isDir: p.it.isDir, size: p.it.size })), move);
    } else if (isCloud(sk) && sk === dk) {
      const c = CLOUD[sk];
      const j = addJob(move ? 'move' : 'copy', title);
      try {
        for (const p of plan) {
          j.name = p.it.name;
          if (move) await c.rename(p.it.path, p.to);
          else await c.copy(p.it.path, p.to);
          j.files++;
        }
        finishJob(j.id, 'done');
        ok = true;
      } catch (e) {
        finishJob(j.id, 'error', msg(e));
        toast(msg(e), 'error');
      }
    } else if (isCloud(sk) && isCloud(dk)) {
      toast(`Copy from ${CLOUD[sk].label} to your phone or PC first, then on to ${CLOUD[dk].label}.`, 'error');
    } else {
      toast('That combination isn’t supported yet.', 'error');
    }
  } finally {
    if (ok && move) app.clipboard = null;
    await reload();
  }
}

// ------------------------------------------------------------------ cloud transfers
/** What the two clouds have in common, so paste, delete, rename and new folder treat them alike. */
const CLOUD = {
  pcloud: { label: 'pCloud', list: (p: string) => pc.listFolder(p), ensureFolder: async (p: string) => void (await pc.ensureFolder(p)), remove: pc.remove, rename: pc.rename, copy: pc.copy, mkdir: pc.mkdir },
  mega: { label: 'MEGA', list: (p: string) => mg.listFolder(p), ensureFolder: mg.ensureFolder, remove: mg.remove, rename: mg.rename, copy: mg.copy, mkdir: mg.mkdir },
} as const;
type CloudKind = keyof typeof CLOUD;

interface Xfer {
  from: string;
  to: string;
  isDir: boolean;
  size: number;
}

async function uploadAll(cloud: CloudKind, list: Xfer[], move: boolean): Promise<boolean> {
  const c = CLOUD[cloud];
  const j = addJob('upload', `Uploading ${plural(list.length, 'item')} to ${c.label}`);
  try {
    for (const x of list) {
      if (cancelled.has(j.id)) break;
      if (x.isDir) {
        const w = await engine.walk({ path: x.from });
        await c.ensureFolder(x.to);
        j.filesTotal += w.files.length;
        for (const d of w.dirs) await c.ensureFolder(join(x.to, d));
        for (const f of w.files) {
          if (cancelled.has(j.id)) break;
          await uploadOne(cloud, j, join(x.from, f.rel), join(x.to, f.rel), f.size);
        }
      } else {
        j.filesTotal += 1;
        await uploadOne(cloud, j, x.from, x.to, x.size);
      }
    }
    if (cancelled.has(j.id)) {
      finishJob(j.id, 'cancelled');
      return false;
    }
    if (move) await engine.remove({ job: newJob(), paths: list.map((x) => x.from), trash: false });
    finishJob(j.id, 'done');
    return true;
  } catch (e) {
    finishJob(j.id, 'error', msg(e));
    toast(msg(e), 'error');
    return false;
  }
}

async function uploadOne(cloud: CloudKind, j: JobView, local: string, remote: string, size: number) {
  j.name = basename(local);
  if (cloud === 'mega') {
    // megajs encrypts and sends the file itself; there is no native job to follow.
    const base = j.done;
    await mg.upload(engine.fileUrl(local), remote, size, (n) => (j.done = base + n), () => cancelled.has(j.id));
    j.total += size;
    j.done = base + size;
    j.files++;
    return;
  }
  const url = await pc.uploadUrl(parent(remote) ?? PCLOUD + '/', basename(remote));
  // The engine reports bytes for this file under its own job id; map them onto ours.
  const sub = newJob();
  const base = j.done;
  subJobs.set(sub, { parent: j.id, base });
  try {
    const r = await engine.upload({ job: sub, url, path: local, size });
    const body = JSON.parse(r.body || '{}');
    if (body.result !== 0) throw new Error(`pCloud: ${body.error ?? 'upload failed'}`);
  } finally {
    subJobs.delete(sub);
  }
  j.total += size;
  j.done = base + size;
  j.files++;
}
async function downloadAll(cloud: CloudKind, list: Xfer[], move: boolean): Promise<boolean> {
  const c = CLOUD[cloud];
  const j = addJob('download', `Downloading ${plural(list.length, 'item')} from ${c.label}`);
  const fetchOne = async (from: string, to: string, size: number) => {
    j.name = basename(from);
    const sub = newJob();
    const base = j.done;
    subJobs.set(sub, { parent: j.id, base });
    try {
      if (cloud === 'mega') {
        const d = await mg.download(from);
        await engine.download({ job: sub, url: d.url, dest: to, size: d.size, aesKey: d.aesKey, aesIv: d.aesIv });
      } else {
        await engine.download({ job: sub, url: await pc.fileLink(from), dest: to, size });
      }
    } finally {
      subJobs.delete(sub);
    }
    j.done = base + size;
    j.files++;
  };
  const walkRemote = async (dir: string, localDir: string) => {
    await engine.mkdir({ path: localDir });
    for (const e of await c.list(dir)) {
      if (cancelled.has(j.id)) return;
      if (e.isDir) await walkRemote(e.path, join(localDir, e.name));
      else {
        j.total += e.size;
        j.filesTotal++;
        await fetchOne(e.path, join(localDir, e.name), e.size);
      }
    }
  };
  try {
    for (const x of list) {
      if (cancelled.has(j.id)) break;
      if (x.isDir) await walkRemote(x.from, x.to);
      else {
        j.total += x.size;
        j.filesTotal++;
        await fetchOne(x.from, x.to, x.size);
      }
    }
    if (cancelled.has(j.id)) {
      finishJob(j.id, 'cancelled');
      return false;
    }
    if (move) for (const x of list) await c.remove(x.from);
    finishJob(j.id, 'done');
    return true;
  } catch (e) {
    finishJob(j.id, 'error', msg(e));
    toast(msg(e), 'error');
    return false;
  }
}

// ------------------------------------------------------------------ delete, rename, new folder
export async function deleteSelected() {
  const items = selectedEntries();
  if (!items.length) return;
  const k = kindOf(items[0].path);
  if (k === 'archive') return toast('Archives are read-only here.', 'error');
  const what = items.length === 1 ? `“${items[0].name}”` : plural(items.length, 'item');
  const toBin = k === 'local' && settings.useTrash;
  const them = items.length === 1 ? 'it' : 'them';
  if (settings.confirmDelete) {
    const ok =
      k === 'mega'
        ? await askConfirm('Move to MEGA’s Rubbish Bin?', `${what} will go to the Rubbish Bin in your MEGA account, where you can bring ${them} back from mega.nz.`, 'Move to Rubbish Bin')
        : await askConfirm(
            toBin ? 'Move to the bin?' : 'Delete for good?',
            toBin ? `${what} will go to the bin, where you can bring ${them} back.` : `${what} will be deleted and can’t be brought back.`,
            toBin ? 'Move to bin' : 'Delete',
            !toBin,
          );
    if (!ok) return;
  }
  clearSelection();
  if (isCloud(k)) {
    const j = addJob('delete', `Deleting ${plural(items.length, 'item')}`);
    try {
      for (const e of items) {
        j.name = e.name;
        await CLOUD[k].remove(e.path);
        j.files++;
      }
      finishJob(j.id, 'done');
    } catch (e) {
      finishJob(j.id, 'error', msg(e));
      toast(msg(e), 'error');
    }
  } else {
    await native('delete', `Deleting ${plural(items.length, 'item')}`, (job) => engine.remove({ job, paths: items.map((i) => i.path), trash: toBin }));
  }
  await reload();
}

export async function renameEntry(e: Entry) {
  if (kindOf(e.path) === 'archive') return toast('Archives are read-only here.', 'error');
  const name = await askText('Rename', 'Name', e.name, 'Rename', {
    validate: (v) => badName(v) ?? (v.trim() !== e.name && app.entries.some((x) => x.name.toLowerCase() === v.trim().toLowerCase()) ? 'That name is already used here.' : null),
  });
  if (!name || name.trim() === e.name) return;
  const to = join(parent(e.path) ?? app.path, name.trim());
  try {
    const k = kindOf(e.path);
    if (isCloud(k)) await CLOUD[k].rename(e.path, to);
    else await engine.rename({ path: e.path, to });
    clearSelection();
    await reload();
  } catch (err) {
    toast(msg(err), 'error');
  }
}

export async function newFolder() {
  if (kindOf(app.path) === 'archive') return toast('Archives are read-only here.', 'error');
  const name = await askText('New folder', 'Name', '', 'Create', {
    validate: (v) => badName(v) ?? (app.entries.some((x) => x.name.toLowerCase() === v.trim().toLowerCase()) ? 'That name is already used here.' : null),
  });
  if (!name) return;
  const path = join(app.path, name.trim());
  try {
    const k = kindOf(path);
    if (isCloud(k)) await CLOUD[k].mkdir(path);
    else await engine.mkdir({ path });
    await reload();
  } catch (e) {
    toast(msg(e), 'error');
  }
}

// ------------------------------------------------------------------ archives
export async function extractHere(e: Entry) {
  if (kindOf(e.path) !== 'local') return;
  const stem = e.name.replace(/\.(tar\.(gz|bz2|xz)|[^.]+)$/i, '') || e.name;
  const dest = join(app.path, uniqueName(stem, new Set(app.entries.map((x) => x.name))));
  const run = (password?: string) => native('extract', `Extracting ${e.name}`, (job) => engine.archiveExtract({ job, path: e.path, dest, entries: [], base: '', password, overwrite: false }));
  let ok = await run();
  if (!ok && /password/i.test(app.jobs[app.jobs.length - 1]?.error ?? '')) {
    const pw = await askText('This archive is locked', 'Password', '', 'Extract', { secret: true });
    if (pw) ok = await run(pw);
  }
  if (ok) toast(`Extracted to “${basename(dest)}”.`);
  await reload();
}

export async function extractAllFromBrowsedArchive() {
  const { archive } = splitArchive(app.path);
  const where = parent(archive) ?? '';
  if (!where) return;
  const stem = basename(archive).replace(/\.(tar\.(gz|bz2|xz)|[^.]+)$/i, '');
  const dest = join(where, uniqueName(stem, new Set()));
  const ok = await native('extract', `Extracting ${basename(archive)}`, (job) => engine.archiveExtract({ job, path: archive, dest, entries: [], base: '', overwrite: false }));
  if (ok) toast(`Extracted to “${basename(dest)}”.`);
}

export async function compressSelected() {
  const items = selectedEntries().filter((e) => kindOf(e.path) === 'local');
  if (!items.length) return toast('Pick files or folders from storage to compress.', 'error');
  const suggested = items.length === 1 ? items[0].name.replace(/\.[^.]+$/, '') || items[0].name : basename(app.path) || 'Archive';
  const r = await ask<{ name: string; format: ArchiveFormat; password: string } | null>((resolve) => ({ type: 'compress', count: items.length, suggested, resolve }));
  if (!r) return;
  const ext = r.format === 'tar.gz' ? '.tar.gz' : '.' + r.format;
  const name = uniqueName(r.name.trim() + ext, new Set(app.entries.map((e) => e.name)));
  const dest = join(app.path, name);
  clearSelection();
  const ok = await native('archive', `Compressing to ${name}`, (job) => engine.archiveCreate({ job, paths: items.map((i) => i.path), dest, format: r.format, password: r.format === 'zip' ? r.password || undefined : undefined }));
  if (ok) toast(`Created “${name}”.`);
  await reload();
}

// ------------------------------------------------------------------ search
let searchJob = '';
export async function runSearch(q: string) {
  q = q.trim();
  if (!q) {
    app.search = null;
    return;
  }
  const k = kindOf(app.path);
  const needle = q.toLowerCase();
  if (k !== 'local') {
    app.search = { q, results: app.entries.filter((e) => e.name.toLowerCase().includes(needle)), busy: false, truncated: false };
    return;
  }
  if (searchJob) void engine.cancel({ job: searchJob });
  const job = newJob();
  searchJob = job;
  app.search = { q, results: [], busy: true, truncated: false };
  try {
    const r = await engine.search({ job, path: app.path, query: q, max: 400 });
    if (searchJob !== job || !app.search) return;
    app.search = { q, results: r.entries, busy: false, truncated: r.truncated };
  } catch (e) {
    if (app.search) app.search.busy = false;
    toast(msg(e), 'error');
  }
}

// ------------------------------------------------------------------ bin
export async function showTrash() {
  app.view = 'trash';
  app.sidebarOpen = false;
  await loadTrash();
}

export async function loadTrash() {
  try {
    app.trash = (await engine.trashList()).items.sort((a, b) => b.deleted - a.deleted);
  } catch (e) {
    toast(msg(e), 'error');
  }
}

export async function restoreTrash(ids: string[]) {
  try {
    const r = await engine.trashRestore({ ids });
    toast(`Restored ${plural(r.restored, 'item')}.`);
  } catch (e) {
    toast(msg(e), 'error');
  }
  await loadTrash();
}

export async function emptyTrash(ids: string[]) {
  const ok = await askConfirm(ids.length ? 'Delete for good?' : 'Empty the bin?', ids.length ? 'These items can’t be brought back.' : 'Everything in the bin will be deleted and can’t be brought back.', ids.length ? 'Delete' : 'Empty bin', true);
  if (!ok) return;
  try {
    await engine.trashEmpty({ ids });
  } catch (e) {
    toast(msg(e), 'error');
  }
  await loadTrash();
}

// ------------------------------------------------------------------ bookmarks, properties, pCloud
export function isBookmarked(path: string): boolean {
  return settings.bookmarks.some((b) => b.path === path);
}

export function toggleBookmark(path: string = app.path) {
  if (isBookmarked(path)) set('bookmarks', settings.bookmarks.filter((b) => b.path !== path));
  else set('bookmarks', [...settings.bookmarks, { label: basename(path), path }]);
}

export function showProperties() {
  const items = selectedEntries();
  app.dialog = { type: 'properties', entries: items.length ? items : [] };
}

export function openPCloud() {
  if (settings.pcloud) void go(PCLOUD + '/');
  else app.dialog = { type: 'pcloud' };
}

export async function pcloudSignedIn(a: pc.PCloudAuth, user: pc.PCloudUser) {
  set('pcloud', a);
  app.pcloudUser = user;
  app.dialog = null;
  await go(PCLOUD + '/');
}

export function pcloudSignOut() {
  pc.setAuth(null);
  set('pcloud', null);
  app.pcloudUser = null;
  if (kindOf(app.path) === 'pcloud') void go(app.roots[0]?.path ?? '', false);
}

export function openMega() {
  if (settings.mega) void go(MEGA + '/');
  else app.dialog = { type: 'mega' };
}

export async function megaSignedIn(s: mg.MegaSession, user: mg.MegaUser) {
  set('mega', s);
  app.megaUser = user;
  app.dialog = null;
  await go(MEGA + '/');
}

export function megaSignOut() {
  mg.signOut();
  set('mega', null);
  app.megaUser = null;
  if (kindOf(app.path) === 'mega') void go(app.roots[0]?.path ?? '', false);
}

export { ARCH, extOf };
