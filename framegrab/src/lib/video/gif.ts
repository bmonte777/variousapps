// Builds an animated GIF in the page by stepping a <video> through the kept range.
// Used on Android (the video comes from the app's own origin, so its pixels can be read).

import { GIFEncoder, quantize, applyPalette } from 'gifenc';
import type { VRect } from './vdoc';

export interface GifOptions {
  src: string;
  start: number;
  end: number;
  crop: VRect | null;
  width: number;
  fps: number;
  onProgress?: (fraction: number) => void;
  signal?: { cancelled: boolean };
}

function seek(v: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((res, rej) => {
    const done = () => {
      v.removeEventListener('seeked', done);
      v.removeEventListener('error', fail);
      res();
    };
    const fail = () => {
      v.removeEventListener('seeked', done);
      v.removeEventListener('error', fail);
      rej(new Error('The video could not be read'));
    };
    v.addEventListener('seeked', done);
    v.addEventListener('error', fail);
    v.currentTime = t;
  });
}

export async function makeGif(o: GifOptions): Promise<Blob> {
  const v = document.createElement('video');
  v.muted = true;
  v.preload = 'auto';
  v.playsInline = true;
  v.crossOrigin = 'anonymous';
  v.src = o.src;
  await new Promise<void>((res, rej) => {
    v.onloadeddata = () => res();
    v.onerror = () => rej(new Error('The video could not be opened'));
  });
  const vw = v.videoWidth;
  const vh = v.videoHeight;
  const c = o.crop ?? { x: 0, y: 0, w: vw, h: vh };
  const outW = Math.max(16, Math.min(Math.round(o.width), Math.round(c.w)));
  const outH = Math.max(16, Math.round((c.h * outW) / c.w));
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  const gif = GIFEncoder();
  const step = 1 / o.fps;
  const delay = Math.round(1000 / o.fps);
  const total = Math.max(1, Math.floor((o.end - o.start) / step));
  for (let i = 0; i < total; i++) {
    if (o.signal?.cancelled) throw new Error('Cancelled');
    await seek(v, Math.min(o.end - 0.001, o.start + i * step));
    g.drawImage(v, c.x, c.y, c.w, c.h, 0, 0, outW, outH);
    const { data } = g.getImageData(0, 0, outW, outH);
    const palette = quantize(data, 256, { format: 'rgb565' });
    const index = applyPalette(data, palette, 'rgb565');
    gif.writeFrame(index, outW, outH, { palette, delay, repeat: 0 });
    o.onProgress?.((i + 1) / total);
    // let the page breathe so the progress bar moves
    if (i % 4 === 3) await new Promise((r) => setTimeout(r, 0));
  }
  gif.finish();
  v.removeAttribute('src');
  v.load();
  return new Blob([gif.bytes() as BlobPart], { type: 'image/gif' });
}

/** The current frame of a playing <video> as a PNG, with the crop applied. */
export async function frameToPng(v: HTMLVideoElement, crop: VRect | null): Promise<Blob> {
  const c = crop ?? { x: 0, y: 0, w: v.videoWidth, h: v.videoHeight };
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(c.w);
  canvas.height = Math.round(c.h);
  canvas.getContext('2d')!.drawImage(v, c.x, c.y, c.w, c.h, 0, 0, canvas.width, canvas.height);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not take the frame'))), 'image/png'));
}
