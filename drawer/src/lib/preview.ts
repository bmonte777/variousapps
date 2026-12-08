// The browser preview: an in-memory disk with a phone's storage, an SD card, a USB stick and a
// zip, so every screen can be built and checked without a device. Never used inside the apps.

import type { Engine } from './engine';
import type { ArchiveEntry, Entry, EngineStatus, FileItem, Progress, Root, TrashItem } from './types';
import { basename, join, parent, splitArchive } from './paths';

interface Node {
  isDir: boolean;
  size: number;
  mtime: number;
  kids?: Map<string, Node>;
}

const DAY = 86_400_000;
const NOW = Date.now();

function dir(kids: Record<string, Node> = {}, ago = 3): Node {
  return { isDir: true, size: 0, mtime: NOW - ago * DAY, kids: new Map(Object.entries(kids)) };
}
function file(size: number, ago = 5): Node {
  return { isDir: false, size, mtime: NOW - ago * DAY - Math.floor(Math.random() * DAY) };
}

function makeDisk(): Map<string, Node> {
  const photos: Record<string, Node> = {};
  for (let i = 1; i <= 24; i++) photos[`DSC0${4100 + i}.jpg`] = file(3_200_000 + i * 90_000, 1 + (i % 9));
  photos['Alentejo-sunset.png'] = file(5_800_000, 12);
  photos['Segovia-corona-HDR.tif'] = file(96_000_000, 40);
  const internal = dir({
    Documents: dir({
      'Eclipse 2027 field guide.pdf': file(12_400_000, 4),
      'Shift roster Dec.xlsx': file(88_000, 2),
      'Mavic 4 Pro checklist.docx': file(41_000, 20),
      'notes.md': file(2_300, 1),
      Invoices: dir({ 'invoice-0412.pdf': file(220_000, 30), 'invoice-0413.pdf': file(231_000, 28) }),
    }, 2),
    Download: dir({
      'Trip-Lisbon.zip': file(48_000_000, 1),
      'drawer-latest.apk': file(9_100_000, 0),
      'Kettle.apk': file(7_400_000, 6),
      'camera-profile.7z': file(1_900_000, 9),
      'readme.txt': file(900, 12),
      'flight-plan.gpx': file(180_000, 3),
    }, 0),
    DCIM: dir({ Camera: dir({ 'PXL_20261207_093012.jpg': file(4_100_000, 1), 'PXL_20261207_093044.mp4': file(86_000_000, 1), ...photos }) }, 1),
    Pictures: dir({ Screenshots: dir({ 'Screenshot_1.png': file(900_000, 2), 'Screenshot_2.png': file(1_100_000, 2) }) }, 7),
    Music: dir({ 'Pulsar - Night Drive.mp3': file(7_900_000, 8), 'Ambient 01.flac': file(31_000_000, 15) }, 20),
    Movies: dir({ 'Cruise arrival.mp4': file(412_000_000, 14) }, 14),
    '.hidden-config': file(120, 100),
    Android: dir({}, 60),
  }, 0);
  const sd = dir({
    DCIM: dir({ 'A7R5_0001.ARW': file(62_000_000, 9), 'A7R5_0002.ARW': file(61_500_000, 9), 'A7R5_0003.ARW': file(62_300_000, 9) }, 9),
    Backup: dir({ 'phone-backup-nov.tar.gz': file(2_100_000_000, 20) }, 20),
  }, 9);
  const usb = dir({ 'Eclipse2026-RAW': dir({ 'C0001.ARW': file(61_000_000, 110), 'C0002.ARW': file(61_200_000, 110) }, 110), 'readme.txt': file(300, 200) }, 110);
  const d = new Map<string, Node>();
  d.set('/storage/emulated/0', internal);
  d.set('/storage/6A1B-30C2', sd);
  d.set('/storage/F39D-7E10', usb);
  return d;
}

const ARCHIVE_SAMPLE: ArchiveEntry[] = [
  { path: 'Trip-Lisbon', isDir: true, size: 0, mtime: NOW - DAY },
  { path: 'Trip-Lisbon/photos', isDir: true, size: 0, mtime: NOW - DAY },
  { path: 'Trip-Lisbon/photos/IMG_0001.jpg', isDir: false, size: 3_100_000, mtime: NOW - DAY },
  { path: 'Trip-Lisbon/photos/IMG_0002.jpg', isDir: false, size: 3_400_000, mtime: NOW - DAY },
  { path: 'Trip-Lisbon/itinerary.pdf', isDir: false, size: 410_000, mtime: NOW - DAY },
  { path: 'Trip-Lisbon/notes.txt', isDir: false, size: 1800, mtime: NOW - DAY },
];

const svgFor = (name: string): string => {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const a = h % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${a} 45% 55%)"/><stop offset="1" stop-color="hsl(${(a + 50) % 360} 50% 30%)"/></linearGradient></defs><rect width="160" height="160" fill="url(#g)"/><circle cx="${40 + (h % 80)}" cy="${40 + ((h >> 3) % 50)}" r="${14 + (h % 18)}" fill="rgba(255,255,255,.35)"/></svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
};

export function previewEngine(platform: 'android' | 'windows'): Engine {
  const disk = makeDisk();
  const trash: { item: TrashItem; node: Node }[] = [];
  const listeners = new Set<(p: Progress) => void>();
  const cancelled = new Set<string>();
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const emit = (p: Progress) => listeners.forEach((l) => l(p));

  const rootOf = (p: string) => [...disk.keys()].find((k) => p === k || p.startsWith(k + '/'));
  const find = (p: string): Node | undefined => {
    const r = rootOf(p);
    if (!r) return undefined;
    let n: Node | undefined = disk.get(r);
    for (const part of p.slice(r.length).split('/').filter(Boolean)) {
      n = n?.kids?.get(part);
      if (!n) return undefined;
    }
    return n;
  };
  const entry = (path: string, n: Node): Entry => ({ name: basename(path), path, isDir: n.isDir, size: n.size, mtime: n.mtime, hidden: basename(path).startsWith('.') });
  const total = (n: Node): number => (n.isDir ? [...(n.kids?.values() ?? [])].reduce((s, k) => s + total(k), 0) : n.size);
  const clone = (n: Node): Node => ({ ...n, kids: n.kids ? new Map([...n.kids].map(([k, v]) => [k, clone(v)])) : undefined });

  const roots = (): Root[] => {
    const gb = 1_000_000_000;
    const r: Root[] = [
      { id: 'internal', label: 'Internal storage', path: '/storage/emulated/0', kind: 'internal', total: 128 * gb, free: 41 * gb },
      { id: '6A1B-30C2', label: 'SD card', path: '/storage/6A1B-30C2', kind: 'sd', total: 512 * gb, free: 330 * gb },
      { id: 'F39D-7E10', label: 'USB drive', path: '/storage/F39D-7E10', kind: 'usb', total: 64 * gb, free: 12 * gb },
    ];
    for (const [label, sub] of [['Documents', 'Documents'], ['Downloads', 'Download'], ['Camera', 'DCIM/Camera'], ['Pictures', 'Pictures'], ['Music', 'Music'], ['Movies', 'Movies']] as const) {
      r.push({ id: 'place-' + sub, label, path: '/storage/emulated/0/' + sub, kind: 'place', total: 0, free: 0 });
    }
    return r;
  };

  const status = async (): Promise<EngineStatus> => ({ platform: 'preview', sdk: platform === 'android' ? 35 : 0, allFiles: true, cacheDir: '/cache' });

  const run = async (job: string, kind: Progress['kind'], names: string[], work: () => void) => {
    const filesTotal = names.length || 1;
    for (let i = 0; i < filesTotal; i++) {
      if (cancelled.has(job)) {
        emit({ job, kind, name: '', done: i, total: filesTotal, files: i, filesTotal, state: 'cancelled' });
        return;
      }
      emit({ job, kind, name: names[i] ?? '', done: i, total: filesTotal, files: i, filesTotal, state: 'running' });
      await sleep(260);
    }
    work();
    emit({ job, kind, name: '', done: filesTotal, total: filesTotal, files: filesTotal, filesTotal, state: 'done' });
  };

  const putNode = (to: string, n: Node) => {
    const p = parent(to);
    const d = p ? find(p) : undefined;
    if (d?.kids) d.kids.set(basename(to), n);
  };

  return {
    status,
    openAllFilesSettings: async () => {},
    roots: async () => ({ roots: roots() }),
    list: async ({ path }) => {
      await sleep(40);
      if (path.includes('::')) throw new Error('Use archiveList');
      const n = find(path);
      if (!n || !n.isDir) throw new Error('Folder not found');
      return { entries: [...(n.kids ?? new Map()).entries()].map(([k, v]) => entry(join(path, k), v)) };
    },
    stat: async ({ path }) => {
      const n = find(path);
      if (!n) throw new Error('Not found');
      return entry(path, n);
    },
    mkdir: async ({ path }) => putNode(path, dir({}, 0)),
    rename: async ({ path, to }) => {
      const n = find(path);
      const p = parent(path);
      if (!n || !p) return;
      find(p)?.kids?.delete(basename(path));
      putNode(to, n);
    },
    exists: async ({ paths }) => ({ exists: paths.map((p) => !!find(p)) }),
    remove: async ({ job, paths, trash: toTrash }) => {
      await run(job, 'delete', paths.map(basename), () => {
        for (const p of paths) {
          const n = find(p);
          const par = parent(p);
          if (!n || !par) continue;
          find(par)?.kids?.delete(basename(p));
          if (toTrash) trash.push({ node: n, item: { id: Math.random().toString(36).slice(2), name: basename(p), origin: p, isDir: n.isDir, size: total(n), deleted: Date.now() } });
        }
      });
    },
    trashList: async () => ({ items: trash.map((t) => t.item) }),
    trashRestore: async ({ ids }) => {
      let c = 0;
      for (const id of ids) {
        const i = trash.findIndex((t) => t.item.id === id);
        if (i < 0) continue;
        putNode(trash[i].item.origin, trash[i].node);
        trash.splice(i, 1);
        c++;
      }
      return { restored: c };
    },
    trashEmpty: async ({ ids }) => {
      for (let i = trash.length - 1; i >= 0; i--) if (!ids.length || ids.includes(trash[i].item.id)) trash.splice(i, 1);
    },
    copy: async ({ job, items, move }: { job: string; items: FileItem[]; move: boolean; overwrite: boolean }) => {
      await run(job, move ? 'move' : 'copy', items.map((i) => basename(i.from)), () => {
        for (const it of items) {
          const n = find(it.from);
          if (!n) continue;
          putNode(it.to, clone(n));
          if (move) {
            const par = parent(it.from);
            if (par) find(par)?.kids?.delete(basename(it.from));
          }
        }
      });
    },
    cancel: async ({ job }) => void cancelled.add(job),
    size: async ({ paths }) => ({ bytes: paths.reduce((s, p) => s + (find(p) ? total(find(p)!) : 0), 0), files: paths.length, dirs: 0 }),
    walk: async ({ path }) => {
      const files: { rel: string; size: number }[] = [];
      const dirs: string[] = [];
      const go = (n: Node, rel: string) => {
        for (const [k, v] of n.kids ?? []) {
          const r = rel ? rel + '/' + k : k;
          if (v.isDir) {
            dirs.push(r);
            go(v, r);
          } else files.push({ rel: r, size: v.size });
        }
      };
      const n = find(path);
      if (n) go(n, '');
      return { files, dirs };
    },
    archiveList: async ({ path }) => {
      await sleep(120);
      if (!/\.(zip|7z|rar|tar|gz|cbz)$/i.test(splitArchive(path).archive)) throw new Error('Not an archive');
      return { entries: ARCHIVE_SAMPLE, encrypted: false };
    },
    archiveExtract: async ({ job, dest, entries }) => {
      await run(job, 'extract', (entries ?? ['everything']).map(basename), () => putNode(join(dest, 'Trip-Lisbon'), dir({ 'itinerary.pdf': file(410_000, 0) }, 0)));
    },
    archiveCreate: async ({ job, paths, dest }) => {
      await run(job, 'archive', paths.map(basename), () => putNode(dest, file(Math.round(paths.length * 2_000_000), 0)));
    },
    thumb: async ({ path }) => ({ path }),
    open: async () => {},
    share: async () => {},
    search: async ({ path, query }) => {
      await sleep(250);
      const out: Entry[] = [];
      const q = query.toLowerCase();
      const go = (n: Node, p: string) => {
        for (const [k, v] of n.kids ?? []) {
          const kp = join(p, k);
          if (k.toLowerCase().includes(q)) out.push(entry(kp, v));
          if (v.isDir) go(v, kp);
        }
      };
      const n = find(path);
      if (n) go(n, path);
      return { entries: out.slice(0, 300), truncated: out.length > 300 };
    },
    download: async ({ job, dest }) => {
      await run(job, 'download', [basename(dest)], () => putNode(dest, file(1_000_000, 0)));
    },
    upload: async ({ job, path }) => {
      await run(job, 'upload', [basename(path)], () => {});
      return { body: '{"result":0,"metadata":[{"fileid":1}]}' };
    },
    readText: async ({ path }) => ({ text: `# ${basename(path)}\n\nThis is preview text for ${path}.\n\nLine two.\nLine three.`, truncated: false }),
    httpGet: async ({ url }) => {
      await sleep(120);
      if (url.includes('/userinfo')) return { body: JSON.stringify({ result: 0, auth: 'preview-token', email: 'bruno@example.com', quota: 2_000_000_000_000, usedquota: 640_000_000_000 }) };
      if (url.includes('/listfolder')) {
        const mk = (name: string, isfolder: boolean, size = 0) => ({ name, isfolder, folderid: isfolder ? Math.floor(Math.random() * 1e6) : undefined, fileid: isfolder ? undefined : Math.floor(Math.random() * 1e6), size, modified: new Date(NOW - 9 * DAY).toUTCString(), thumb: !isfolder && /jpg|png/.test(name) });
        return { body: JSON.stringify({ result: 0, metadata: { contents: [mk('Photos', true), mk('Courses', true), mk('Backups', true), mk('eclipse-2027.pdf', false, 5_200_000), mk('cover.jpg', false, 2_100_000)] } }) };
      }
      return { body: JSON.stringify({ result: 0, metadata: {} }) };
    },
    fileUrl: (p) => svgFor(p),
    onProgress: async (cb) => {
      listeners.add(cb);
      return () => void listeners.delete(cb);
    },
    onVolumes: async () => () => {},
  };
}
