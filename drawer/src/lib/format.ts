// Formatting, file kinds, sorting and naming. Pure, shared by the UI and the tests.
import { extOf } from './paths';

export function formatSize(bytes: number): string {
  if (!isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = bytes / 1024;
  let u = 0;
  while (v >= 1024 && u < units.length - 1) {
    v /= 1024;
    u++;
  }
  return `${v >= 100 ? v.toFixed(0) : v.toFixed(1)} ${units[u]}`;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** dd/mm/yyyy HH:mm, 24-hour. */
export function formatDate(ms: number): string {
  if (!ms) return '';
  const d = new Date(ms);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatDay(ms: number): string {
  if (!ms) return '';
  const d = new Date(ms);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

export type FileKind = 'folder' | 'image' | 'video' | 'audio' | 'pdf' | 'doc' | 'sheet' | 'slides' | 'archive' | 'text' | 'code' | 'apk' | 'other';

const KINDS: Record<string, string[]> = {
  image: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'heic', 'heif', 'avif', 'svg', 'tif', 'tiff', 'arw', 'dng', 'cr2', 'cr3', 'nef', 'raf', 'orf', 'rw2'],
  video: ['mp4', 'mkv', 'mov', 'avi', 'webm', 'm4v', '3gp', 'ts', 'mts', 'm2ts', 'wmv', 'flv'],
  audio: ['mp3', 'm4a', 'aac', 'wav', 'flac', 'ogg', 'opus', 'wma', 'mid', 'midi'],
  pdf: ['pdf'],
  doc: ['doc', 'docx', 'odt', 'rtf', 'pages'],
  sheet: ['xls', 'xlsx', 'ods', 'csv', 'numbers'],
  slides: ['ppt', 'pptx', 'odp', 'key'],
  archive: ['zip', '7z', 'rar', 'tar', 'tar.gz', 'tgz', 'tar.bz2', 'tbz2', 'tar.xz', 'txz', 'gz', 'bz2', 'xz', 'cbz', 'cbr', 'jar'],
  text: ['txt', 'md', 'log', 'ini', 'cfg', 'conf', 'nfo', 'srt', 'gpx', 'kml', 'tsv'],
  code: ['json', 'xml', 'html', 'htm', 'css', 'js', 'mjs', 'tsx', 'jsx', 'py', 'rs', 'java', 'kt', 'c', 'h', 'cpp', 'cs', 'go', 'sh', 'bat', 'ps1', 'yml', 'yaml', 'toml', 'svelte', 'sql'],
  apk: ['apk', 'xapk', 'apks', 'aab'],
};
const BY_EXT = new Map<string, FileKind>();
for (const [k, list] of Object.entries(KINDS)) for (const e of list) BY_EXT.set(e, k as FileKind);

export function fileKind(name: string, isDir: boolean): FileKind {
  if (isDir) return 'folder';
  return BY_EXT.get(extOf(name)) ?? 'other';
}

export function isArchiveName(name: string): boolean {
  const e = extOf(name);
  return ['zip', '7z', 'rar', 'tar', 'tar.gz', 'tgz', 'tar.bz2', 'tbz2', 'tar.xz', 'txz', 'cbz', 'cbr', 'jar'].includes(e);
}

/** Kinds Drawer shows itself instead of handing to another app. */
export function viewable(name: string): 'image' | 'video' | 'audio' | 'text' | null {
  const e = extOf(name);
  const k = BY_EXT.get(e);
  if (k === 'image' && ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'avif'].includes(e)) return 'image';
  if (k === 'video' && ['mp4', 'webm', 'm4v', 'mov', 'mkv', '3gp'].includes(e)) return 'video';
  if (k === 'audio' && ['mp3', 'm4a', 'aac', 'wav', 'flac', 'ogg', 'opus'].includes(e)) return 'audio';
  if (k === 'text' || ['json', 'xml', 'html', 'css', 'js', 'py', 'yml', 'yaml', 'toml', 'sql', 'sh', 'bat', 'md'].includes(e)) return 'text';
  return null;
}

export function hasThumb(name: string): boolean {
  const k = fileKind(name, false);
  const e = extOf(name);
  if (k === 'image') return !['arw', 'dng', 'cr2', 'cr3', 'nef', 'raf', 'orf', 'rw2', 'tif', 'tiff', 'heic', 'heif'].includes(e);
  return k === 'video' || k === 'pdf' || k === 'apk';
}

// ---------------------------------------------------------------- sorting
export type SortKey = 'name' | 'size' | 'date' | 'type';

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export function sortEntries<T extends { name: string; isDir: boolean; size: number; mtime: number }>(list: T[], key: SortKey, desc: boolean, foldersFirst: boolean): T[] {
  const dir = desc ? -1 : 1;
  const cmp = (a: T, b: T): number => {
    if (foldersFirst && a.isDir !== b.isDir) return a.isDir ? -1 : 1;
    let r = 0;
    if (key === 'size') r = (a.isDir ? 0 : a.size) - (b.isDir ? 0 : b.size);
    else if (key === 'date') r = a.mtime - b.mtime;
    else if (key === 'type') r = collator.compare(extOf(a.name), extOf(b.name));
    if (r === 0) r = collator.compare(a.name, b.name);
    return r * dir;
  };
  return [...list].sort(cmp);
}

/** "photo.jpg" taken → "photo (2).jpg". */
export function uniqueName(name: string, taken: Set<string>): string {
  const lower = new Set([...taken].map((n) => n.toLowerCase()));
  if (!lower.has(name.toLowerCase())) return name;
  const n = extOf(name).length;
  const e = n ? name.slice(name.length - n) : ''; // keeps the original letter case
  const stem = n ? name.slice(0, name.length - n - 1) : name;
  for (let i = 2; i < 10000; i++) {
    const cand = e ? `${stem} (${i}).${e}` : `${stem} (${i})`;
    if (!lower.has(cand.toLowerCase())) return cand;
  }
  return `${stem} (${Date.now()})${e ? '.' + e : ''}`;
}

/** Characters no filesystem Drawer touches accepts in a name. */
export function badName(name: string): string | null {
  const n = name.trim();
  if (!n) return 'Type a name.';
  if (n === '.' || n === '..') return 'That name is not allowed.';
  if (/[\\/:*?"<>|\u0000]/.test(n)) return 'A name can’t contain \\ / : * ? " < > |';
  if (n.length > 200) return 'That name is too long.';
  return null;
}

export function plural(n: number, one: string, many = one + 's'): string {
  return `${n} ${n === 1 ? one : many}`;
}
