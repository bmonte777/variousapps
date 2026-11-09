// The edit document saved next to each recording (<id>.json). Like screenshots, edits never
// change the recorded file: trim, crop and mute are applied when the video is exported.

export interface VRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface VideoDoc {
  v: 1;
  kind: 'video';
  /** Seconds kept, or null for the whole recording. */
  trim: [number, number] | null;
  /** In video pixels, or null for the full picture. */
  crop: VRect | null;
  mute: boolean;
}

export function emptyVideoDoc(): VideoDoc {
  return { v: 1, kind: 'video', trim: null, crop: null, mute: false };
}

export function parseVideoDoc(text: string | null): VideoDoc {
  if (!text) return emptyVideoDoc();
  try {
    const d = JSON.parse(text);
    if (d && d.v === 1) {
      const out = emptyVideoDoc();
      if (Array.isArray(d.trim) && d.trim.length === 2 && d.trim.every((n: unknown) => typeof n === 'number')) out.trim = [d.trim[0], d.trim[1]];
      if (d.crop && typeof d.crop.w === 'number' && d.crop.w > 0) out.crop = { x: +d.crop.x || 0, y: +d.crop.y || 0, w: +d.crop.w, h: +d.crop.h };
      out.mute = !!d.mute;
      return out;
    }
  } catch {
    /* fall through */
  }
  return emptyVideoDoc();
}

export function isEmptyVideoDoc(d: VideoDoc): boolean {
  return !d.trim && !d.crop && !d.mute;
}

/** The kept range, clamped to the video. A trim covering everything counts as none. */
export function keptRange(d: VideoDoc, duration: number): [number, number] {
  if (!d.trim) return [0, duration];
  const a = Math.max(0, Math.min(duration, d.trim[0]));
  const b = Math.max(a, Math.min(duration, d.trim[1]));
  return [a, b];
}

export function isTrimmed(d: VideoDoc, duration: number): boolean {
  const [a, b] = keptRange(d, duration);
  return a > 0.05 || b < duration - 0.05;
}

/** Even-sized crop inside the picture, or null when it covers (almost) everything. */
export function cleanCrop(c: VRect | null, vw: number, vh: number): VRect | null {
  if (!c || !vw || !vh) return null;
  const x = Math.max(0, Math.min(vw - 2, Math.round(c.x)));
  const y = Math.max(0, Math.min(vh - 2, Math.round(c.y)));
  const w = Math.max(2, Math.min(vw - x, Math.round(c.w))) & ~1;
  const h = Math.max(2, Math.min(vh - y, Math.round(c.h))) & ~1;
  if (x <= 1 && y <= 1 && w >= vw - 2 && h >= vh - 2) return null;
  return { x, y, w, h };
}

/** Output size for a largest short side (0 = keep), even numbers. */
export function scaledSize(w: number, h: number, maxShort: number): [number, number] {
  const short = Math.min(w, h);
  if (!maxShort || short <= maxShort) return [w & ~1, h & ~1];
  const k = maxShort / short;
  return [Math.max(2, Math.round(w * k) & ~1), Math.max(2, Math.round(h * k) & ~1)];
}

export function formatTime(t: number, precise = false): string {
  if (!isFinite(t) || t < 0) t = 0;
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  const h = Math.floor(m / 60);
  const ss = precise ? s.toFixed(1).padStart(4, '0') : String(Math.floor(s)).padStart(2, '0');
  return h ? `${h}:${String(m % 60).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

export function formatBytes(b: number): string {
  if (b >= 1024 * 1024 * 1024) return `${(b / 1024 / 1024 / 1024).toFixed(1)} GB`;
  if (b >= 1024 * 1024) return `${(b / 1024 / 1024).toFixed(b > 100 * 1024 * 1024 ? 0 : 1)} MB`;
  return `${Math.max(1, Math.round(b / 1024))} KB`;
}
