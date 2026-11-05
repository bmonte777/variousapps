export function bytes(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '—';
  if (n < 1000) return `${n} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = n;
  let i = -1;
  while (v >= 1000 && i < units.length - 1) {
    v /= 1000;
    i++;
  }
  return `${v >= 100 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}

export function when(epochSeconds: number): string {
  if (!epochSeconds) return '';
  const d = new Date(epochSeconds * 1000);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (sameDay) return `Today ${time}`;
  const yesterday = new Date(now.getTime() - 86400000);
  if (d.toDateString() === yesterday.toDateString()) return `Yesterday ${time}`;
  return d.toLocaleDateString([], { day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}

export function duration(ms: number): string {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  const p = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m % 60)}:${p(s % 60)}` : `${p(m)}:${p(s % 60)}`;
}

export type Kind = 'folder' | 'image' | 'video' | 'audio' | 'doc' | 'archive' | 'apk' | 'file';

export function kindOf(name: string, isDir: boolean): Kind {
  if (isDir) return 'folder';
  const ext = name.toLowerCase().split('.').pop() ?? '';
  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'heif', 'bmp', 'dng', 'arw', 'tif', 'tiff', 'svg'].includes(ext)) return 'image';
  if (['mp4', 'mov', 'mkv', 'webm', '3gp', 'avi', 'm4v'].includes(ext)) return 'video';
  if (['mp3', 'm4a', 'flac', 'wav', 'ogg', 'opus', 'aac', 'amr'].includes(ext)) return 'audio';
  if (['pdf', 'txt', 'md', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'ppt', 'pptx', 'odt', 'rtf', 'json', 'gpx', 'kml', 'html'].includes(ext)) return 'doc';
  if (['zip', 'rar', '7z', 'tar', 'gz', 'xz'].includes(ext)) return 'archive';
  if (ext === 'apk' || ext === 'apks' || ext === 'xapk') return 'apk';
  return 'file';
}

export const KIND_ICON: Record<Kind, string> = {
  folder: 'folder',
  image: 'image',
  video: 'video',
  audio: 'music',
  doc: 'doc',
  archive: 'archive',
  apk: 'apk',
  file: 'file',
};

/** Image types the window can show directly (others open in their Windows app). */
export function previewable(name: string): boolean {
  const ext = name.toLowerCase().split('.').pop() ?? '';
  return ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'avif'].includes(ext);
}

export function playable(name: string): boolean {
  const ext = name.toLowerCase().split('.').pop() ?? '';
  return ['mp4', 'webm', 'm4v', 'mp3', 'm4a', 'ogg', 'opus', 'wav', 'flac'].includes(ext);
}
