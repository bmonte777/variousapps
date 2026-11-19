// Thermal images: EXIF/XMP position, pairing thermal with visual frames, radiometric read-out through
// DJI Thermal SDK (Windows) and annotated thumbnails for findings and the PDF.
import exifr from 'exifr';
import type { PickedFile } from './platform';
import { isTauri } from './platform';
import { settings } from './settings.svelte';

export interface ImageInfo {
  name: string;
  file: PickedFile;
  thermal: boolean;
  key: string; // DJI capture key shared by the thermal and visual frames
  lat?: number;
  lng?: number;
  relAlt?: number;
  takenAt?: number;
  width?: number;
  height?: number;
  model?: string;
}

/** DJI names frames DJI_<timestamp>_<index>_<lens>.JPG with lens T (thermal), W (wide), Z (zoom), V (visible). */
export function captureKey(name: string): { key: string; lens: string } {
  const m = /^(.*?_\d{4})_([A-Z]+)\.(jpe?g)$/i.exec(name);
  if (m) return { key: m[1].toUpperCase(), lens: m[2].toUpperCase() };
  return { key: name.replace(/\.[^.]+$/, '').toUpperCase(), lens: '' };
}

export async function readImageInfo(file: PickedFile): Promise<ImageInfo> {
  const { key, lens } = captureKey(file.name);
  let tags: Record<string, unknown> = {};
  try {
    const head = await file.slice(0, 256 * 1024);
    tags = ((await exifr.parse(head, { xmp: true, gps: true, tiff: true, exif: true, mergeOutput: true })) || {}) as Record<string, unknown>;
  } catch {
    /* some files carry no EXIF */
  }
  const width = Number(tags.ExifImageWidth || tags.ImageWidth || 0) || undefined;
  const height = Number(tags.ExifImageHeight || tags.ImageHeight || 0) || undefined;
  const thermalBySize = !!width && !!height && Math.abs(width / height - 1.25) < 0.01 && width <= 2560;
  const lat = typeof tags.latitude === 'number' ? (tags.latitude as number) : undefined;
  const lng = typeof tags.longitude === 'number' ? (tags.longitude as number) : undefined;
  const dt = tags.DateTimeOriginal instanceof Date ? (tags.DateTimeOriginal as Date).getTime() : undefined;
  return {
    name: file.name,
    file,
    thermal: lens === 'T' || (lens === '' && thermalBySize),
    key,
    lat,
    lng,
    relAlt: tags.RelativeAltitude != null ? Number(tags.RelativeAltitude) : undefined,
    takenAt: dt,
    width,
    height,
    model: tags.Model ? String(tags.Model) : undefined,
  };
}

export interface TempGrid {
  w: number;
  h: number;
  t: Float32Array;
}

export const tsdkAvailable = () => isTauri && !!settings.tsdkPath;

/** Windows only: real temperatures from the R-JPEG via dji_irp (DJI Thermal SDK). */
export async function measure(file: PickedFile, emissivity: number, distance: number, humidity: number, reflected: number): Promise<TempGrid> {
  if (!isTauri || !file.path) throw new Error('Radiometric read-out needs the Windows app and DJI Thermal SDK (Settings → Thermal SDK).');
  if (!settings.tsdkPath) throw new Error('Set the path to dji_irp.exe in Settings → Thermal SDK.');
  const { invoke } = await import('@tauri-apps/api/core');
  const buf = await invoke<ArrayBuffer>('tsdk_measure', { exe: settings.tsdkPath, image: file.path, emissivity, distance, humidity, reflection: reflected });
  const dv = new DataView(buf);
  const w = dv.getUint32(0, true);
  const h = dv.getUint32(4, true);
  return { w, h, t: new Float32Array(buf.slice(8, 8 + w * h * 4)) };
}

export async function checkTsdk(path: string): Promise<string> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<string>('tsdk_check', { exe: path });
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BoxStats {
  max: number;
  min: number;
  mean: number;
  maxAt: { x: number; y: number }; // fraction
}

export function boxStats(g: TempGrid, b: Box): BoxStats {
  const x0 = Math.max(0, Math.floor(b.x * g.w));
  const y0 = Math.max(0, Math.floor(b.y * g.h));
  const x1 = Math.min(g.w, Math.ceil((b.x + b.w) * g.w));
  const y1 = Math.min(g.h, Math.ceil((b.y + b.h) * g.h));
  let max = -Infinity;
  let min = Infinity;
  let sum = 0;
  let n = 0;
  let mx = x0;
  let my = y0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const v = g.t[y * g.w + x];
      if (!Number.isFinite(v)) continue;
      if (v > max) {
        max = v;
        mx = x;
        my = y;
      }
      if (v < min) min = v;
      sum += v;
      n++;
    }
  }
  if (!n) return { max: NaN, min: NaN, mean: NaN, maxAt: { x: b.x, y: b.y } };
  return { max, min, mean: sum / n, maxAt: { x: (mx + 0.5) / g.w, y: (my + 0.5) / g.h } };
}

export const SEV_COLORS: Record<string, string> = { critical: '#B3261E', serious: '#E8590C', moderate: '#F5C518', minor: '#4A90D2' };

/** A JPEG thumbnail (max 1280 px) with the finding ring and pill drawn in the brand style. */
export async function annotatedThumb(src: Blob | string, box: Box | undefined, label: string, severity: string, caption: string): Promise<Blob> {
  const url = typeof src === 'string' ? src : URL.createObjectURL(src);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('Image could not be opened'));
      i.src = url;
    });
    const scale = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
    const W = Math.round(img.naturalWidth * scale);
    const H = Math.round(img.naturalHeight * scale);
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0, W, H);
    if (box) {
      const cx = (box.x + box.w / 2) * W;
      const cy = (box.y + box.h / 2) * H;
      const r = Math.max(14, (Math.max(box.w * W, box.h * H) / 2) * 1.15);
      g.lineWidth = Math.max(3, W / 320);
      g.strokeStyle = '#FFFFFF';
      g.beginPath();
      g.arc(cx, cy, r + g.lineWidth, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = SEV_COLORS[severity] || '#E8590C';
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.stroke();
      const fs = Math.max(14, Math.round(W / 50));
      g.font = `600 ${fs}px "IBM Plex Mono", monospace`;
      const tw = g.measureText(label).width + fs;
      const px = Math.min(W - tw - 6, cx + r + 8);
      const py = Math.max(6, cy - r);
      g.fillStyle = SEV_COLORS[severity] || '#E8590C';
      g.fillRect(px, py, tw, fs * 1.6);
      g.fillStyle = severity === 'critical' ? '#FFFFFF' : '#0E1A24';
      g.fillText(label, px + fs / 2, py + fs * 1.15);
    }
    if (caption) {
      const fs = Math.max(11, Math.round(W / 80));
      g.font = `500 ${fs}px "IBM Plex Mono", monospace`;
      const tw = g.measureText(caption).width + fs;
      g.fillStyle = 'rgba(11,20,28,0.82)';
      g.fillRect(8, H - fs * 1.9 - 8, tw, fs * 1.9);
      g.fillStyle = '#F6F3EE';
      g.fillText(caption, 8 + fs / 2, H - 8 - fs * 0.6);
    }
    return await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/jpeg', 0.86));
  } finally {
    if (typeof src !== 'string') URL.revokeObjectURL(url);
  }
}
