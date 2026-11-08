import type { Entry, Settings, SortKey, Source, Stack } from './types.ts';
import { DEFAULT_CONTROLS, DEFAULT_SETTINGS, STACK_COLORS } from './types.ts';

const IMAGE_EXT = new Set(['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp', 'tif', 'tiff', 'heic', 'avif', 'ico']);
const THUMB_EXT = new Set([
  ...IMAGE_EXT,
  'mp4', 'mov', 'mkv', 'avi', 'webm', 'pdf', 'raw', 'arw', 'cr2', 'cr3', 'nef', 'dng', 'psd',
]);

export function newId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function isImage(ext: string): boolean {
  return IMAGE_EXT.has(ext.toLowerCase());
}

/** Files that Windows can show a real thumbnail for. */
export function wantsThumbnail(entry: Entry): boolean {
  return !entry.isDir && THUMB_EXT.has(entry.ext.toLowerCase());
}

/** Shortcuts show without their `.lnk` / `.url` tail. */
export function displayName(entry: Entry): string {
  if (!entry.isDir && (entry.ext === 'lnk' || entry.ext === 'url')) {
    return entry.name.slice(0, -(entry.ext.length + 1));
  }
  return entry.name;
}

export function baseName(path: string): string {
  const clean = path.replace(/[\\/]+$/, '');
  const i = Math.max(clean.lastIndexOf('\\'), clean.lastIndexOf('/'));
  return i >= 0 ? clean.slice(i + 1) || clean : clean;
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export function compareEntries(a: Entry, b: Entry, key: SortKey, descending: boolean, foldersFirst: boolean): number {
  if (foldersFirst && a.isDir !== b.isDir) return a.isDir ? -1 : 1;
  let r = 0;
  switch (key) {
    case 'modified':
      r = a.modified - b.modified;
      break;
    case 'size':
      r = a.size - b.size;
      break;
    case 'kind':
      r = collator.compare(a.isDir ? '' : a.ext, b.isDir ? '' : b.ext);
      break;
    default:
      r = 0;
  }
  if (r === 0) r = collator.compare(displayName(a), displayName(b));
  return descending ? -r : r;
}

export function sortEntries(entries: Entry[], stack: Pick<Stack, 'sort' | 'descending' | 'foldersFirst'>): Entry[] {
  return [...entries].sort((a, b) => compareEntries(a, b, stack.sort, stack.descending, stack.foldersFirst));
}

/** Merges several listings, keeping each path once. */
export function mergeEntries(lists: Entry[][]): Entry[] {
  const seen = new Set<string>();
  const out: Entry[] = [];
  for (const list of lists) {
    for (const e of list) {
      const key = e.path.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(e);
    }
  }
  return out;
}

export interface FileApi {
  listDir(path: string, showHidden: boolean): Promise<Entry[]>;
  statPaths(paths: string[]): Promise<Entry[]>;
}

/** Everything a stack currently holds, merged and sorted. Missing folders are skipped. */
export async function loadStack(stack: Stack, api: FileApi): Promise<Entry[]> {
  const lists = await Promise.all(
    stack.sources.map(async (src: Source) => {
      try {
        if (src.kind === 'contents') return await api.listDir(src.path, stack.showHidden);
        return await api.statPaths([src.path]);
      } catch {
        return [] as Entry[];
      }
    }),
  );
  return sortEntries(mergeEntries(lists), stack);
}

export function makeStack(name: string, index: number, sources: Source[] = []): Stack {
  return {
    id: newId(),
    name,
    color: STACK_COLORS[index % STACK_COLORS.length],
    glyph: 'folder',
    style: 'pile',
    sources,
    sort: 'name',
    descending: false,
    foldersFirst: true,
    view: 'grid',
    showHidden: false,
  };
}

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function num(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, n));
}

/** Turns whatever is on disk into a complete, valid settings object. */
export function normalizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const stacksRaw = Array.isArray(r.stacks) ? r.stacks : [];
  const stacks: Stack[] = stacksRaw
    .filter((s) => s && typeof s === 'object')
    .map((s, i) => {
      const o = s as Record<string, unknown>;
      const base = makeStack(typeof o.name === 'string' && o.name ? o.name : 'Stack', i);
      const sources = (Array.isArray(o.sources) ? o.sources : [])
        .filter((x) => x && typeof (x as Source).path === 'string')
        .map((x) => ({
          id: typeof (x as Source).id === 'string' ? (x as Source).id : newId(),
          path: (x as Source).path,
          kind: (x as Source).kind === 'item' ? ('item' as const) : ('contents' as const),
        }));
      return {
        id: typeof o.id === 'string' && o.id ? o.id : base.id,
        name: base.name,
        color: typeof o.color === 'string' ? o.color : base.color,
        glyph: typeof o.glyph === 'string' ? o.glyph : base.glyph,
        style: pick(o.style, ['pile', 'glyph'] as const, 'pile'),
        sources,
        sort: pick(o.sort, ['name', 'modified', 'kind', 'size'] as const, 'name'),
        descending: o.descending === true,
        foldersFirst: o.foldersFirst !== false,
        view: pick(o.view, ['grid', 'list'] as const, 'grid'),
        showHidden: o.showHidden === true,
        ...(typeof o.pinnedPath === 'string' && o.pinnedPath ? { pinnedPath: o.pinnedPath } : {}),
      };
    });
  const c = (r.controls && typeof r.controls === 'object' ? r.controls : {}) as Record<string, unknown>;
  const flag = (k: keyof typeof DEFAULT_CONTROLS) => (typeof c[k] === 'boolean' ? (c[k] as boolean) : DEFAULT_CONTROLS[k]);
  return {
    stacks,
    edge: pick(r.edge, ['bottom', 'top', 'left', 'right'] as const, DEFAULT_SETTINGS.edge),
    iconSize: num(r.iconSize, DEFAULT_SETTINGS.iconSize, 36, 96),
    magnify: r.magnify !== false,
    magnification: num(r.magnification, DEFAULT_SETTINGS.magnification, 1, 2.2),
    autoHide: r.autoHide === true,
    smartHide: r.smartHide === true,
    dockX: unit(r.dockX, 0.5),
    dockY: unit(r.dockY, 1),
    theme: pick(r.theme, ['auto', 'day', 'night'] as const, DEFAULT_SETTINGS.theme),
    startWithWindows: r.startWithWindows === true,
    showControls: r.showControls !== false,
    controls: {
      clock: flag('clock'),
      brightness: flag('brightness'),
      volume: flag('volume'),
      display: flag('display'),
      battery: flag('battery'),
      shortcuts: flag('shortcuts'),
      wifi: flag('wifi'),
      bluetooth: flag('bluetooth'),
      taskbar: flag('taskbar'),
      power: flag('power'),
    },
  };
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v >= 100 ? v.toFixed(0) : v.toFixed(1)} ${units[i]}`;
}

export function formatDate(ms: number): string {
  if (!ms) return '';
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** A steady hue for a file type, for the fallback tile when no shell icon is available. */
export function extHue(ext: string): number {
  let h = 0;
  for (const ch of ext) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

/** A number clamped to 0..1, or the fallback. */
function unit(v: unknown, fallback: number): number {
  return typeof v === 'number' && isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;
}
