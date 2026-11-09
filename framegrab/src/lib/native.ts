// One API for both shells. Android goes through the Framegrab Capacitor plugin, Windows through
// Tauri commands, and the plain browser preview uses a few generated sample screenshots.

import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { isAndroid, isTauri } from './platform';
import { makeSamples } from './samples';

export interface CaptureEntry {
  id: string;
  kind: 'image' | 'video';
  path: string;
  thumb: string;
  hasEdits: boolean;
  mtime: number;
  width: number;
  height: number;
  bytes: number;
  /** Seconds (videos only). */
  duration: number;
  /** URL for <img> / <video> */
  src: string;
  thumbSrc: string;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RecStatus {
  phase: 'idle' | 'countdown' | 'starting' | 'recording' | 'paused' | 'finishing';
  count: number;
  /** Recorded time before the current stretch. */
  elapsedMs: number;
  /** Wall-clock start of the current stretch (ms since 1970), 0 when not recording. */
  segmentStart: number;
  sound: boolean;
}

export const IDLE: RecStatus = { phase: 'idle', count: 0, elapsedMs: 0, segmentStart: 0, sound: false };

export interface Pending {
  id?: string;
  pick?: boolean;
  action?: string;
  purpose?: 'pick' | 'record' | 'edit';
}

export interface AndroidStatus {
  running: boolean;
  overlay: boolean;
  notifications: boolean;
  xiaomi: boolean;
  mic: boolean;
  sdk: number;
  rec?: RecStatus;
  pending?: Pending;
}

interface FramegrabPlugin {
  status(): Promise<AndroidStatus>;
  takePending(): Promise<Pending>;
  openOverlaySettings(): Promise<void>;
  openAppSettings(): Promise<void>;
  openXiaomiPermissions(): Promise<void>;
  requestNotifications(): Promise<void>;
  configure(o: Record<string, unknown>): Promise<void>;
  startSession(): Promise<{ granted: boolean; error?: string }>;
  stopSession(): Promise<void>;
  capture(o: { delay: number; leave?: boolean }): Promise<void>;
  setImmersive(o: { on: boolean }): Promise<void>;
  moveToBack(): Promise<void>;
  libraryDir(): Promise<{ path: string }>;
  list(): Promise<{ items: Omit<CaptureEntry, 'src' | 'thumbSrc'>[] }>;
  remove(o: { ids: string[] }): Promise<void>;
  readDoc(o: { id: string }): Promise<{ text?: string }>;
  writeDoc(o: { id: string; text: string | null }): Promise<void>;
  writeThumb(o: { id: string; data: string }): Promise<void>;
  cropCapture(o: { id: string; x: number; y: number; w: number; h: number }): Promise<{ width: number; height: number }>;
  replaceCapture(o: { id: string; data: string }): Promise<void>;
  saveToGallery(o: { data: string; name: string; mime: string }): Promise<{ location: string }>;
  saveOriginal(o: { id: string; name: string }): Promise<{ location: string }>;
  share(o: { data: string; name: string; mime: string }): Promise<void>;
  copyImage(o: { data: string }): Promise<void>;
  requestMic(): Promise<void>;
  startRecording(o: { crop?: Rect; discardId?: string; leave?: boolean }): Promise<void>;
  areaForRecording(): Promise<void>;
  pauseRecording(): Promise<void>;
  resumeRecording(): Promise<void>;
  stopRecording(): Promise<void>;
  exportVideo(o: {
    id: string;
    start?: number;
    end?: number;
    crop?: Rect;
    mute: boolean;
    maxShort: number;
    width: number;
    height: number;
    name: string;
    action: 'save' | 'share';
  }): Promise<{ location?: string }>;
  importImage(o: { data: string }): Promise<{ id: string }>;
  addListener(event: 'captured' | 'open' | 'session' | 'recState' | 'videoProgress', cb: (d: any) => void): Promise<PluginListenerHandle>;
}

export const Framegrab = registerPlugin<FramegrabPlugin>('Framegrab');

async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(cmd, args);
}

async function fileUrl(path: string, v: number): Promise<string> {
  if (!path) return '';
  if (isAndroid) return Capacitor.convertFileSrc(path) + `?v=${v}`;
  if (isTauri) {
    const { convertFileSrc } = await import('@tauri-apps/api/core');
    return convertFileSrc(path) + `?v=${v}`;
  }
  return path;
}

export async function blobToBase64(b: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => {
      const s = String(r.result || '');
      res(s.slice(s.indexOf(',') + 1));
    };
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });
}

// ---------------------------------------------------------------- browser preview store
let preview: { entries: CaptureEntry[]; docs: Map<string, string> } | null = null;
async function previewStore() {
  if (!preview) {
    const samples = await makeSamples();
    preview = {
      entries: samples.map((s, i) => ({
        id: s.id,
        kind: s.kind,
        duration: s.duration,
        path: s.url,
        thumb: s.thumb,
        hasEdits: false,
        mtime: Date.now() - i * 3_600_000,
        width: s.width,
        height: s.height,
        bytes: s.bytes,
        src: s.url,
        thumbSrc: s.thumb,
      })),
      docs: new Map(),
    };
  }
  return preview;
}

// ---------------------------------------------------------------- library
export async function listCaptures(): Promise<CaptureEntry[]> {
  let raw: Omit<CaptureEntry, 'src' | 'thumbSrc'>[];
  if (isAndroid) raw = (await Framegrab.list()).items;
  else if (isTauri) raw = await tauriInvoke('list_captures');
  else return [...(await previewStore()).entries];
  return Promise.all(
    raw.map(async (e) => ({
      ...e,
      kind: e.kind === 'video' ? 'video' : 'image',
      duration: e.duration || 0,
      src: await fileUrl(e.path, e.mtime),
      // a video without a thumbnail shows its own first frame
      thumbSrc: e.thumb ? await fileUrl(e.thumb, e.mtime) : e.kind === 'video' ? '' : await fileUrl(e.path, e.mtime),
    })),
  );
}

export async function removeCaptures(ids: string[]) {
  if (isAndroid) return Framegrab.remove({ ids });
  if (isTauri) return tauriInvoke('delete_captures', { ids });
  const p = await previewStore();
  p.entries = p.entries.filter((e) => !ids.includes(e.id));
}

/** An object URL (or same-origin URL) of the capture's full pixels, safe to read back from a canvas. */
export async function loadCaptureImage(entry: CaptureEntry): Promise<HTMLImageElement> {
  let url = entry.src;
  let revoke = false;
  if (isTauri) {
    const buf = await tauriInvoke<ArrayBuffer>('read_capture', { id: entry.id });
    url = URL.createObjectURL(new Blob([buf], { type: 'image/png' }));
    revoke = true;
  }
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  try {
    await img.decode();
  } finally {
    if (revoke) setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  return img;
}

export async function readDoc(id: string): Promise<string | null> {
  if (isAndroid) return (await Framegrab.readDoc({ id })).text ?? null;
  if (isTauri) return tauriInvoke<string | null>('read_doc', { id });
  return (await previewStore()).docs.get(id) ?? null;
}

export async function writeDoc(id: string, text: string | null) {
  if (isAndroid) return Framegrab.writeDoc({ id, text });
  if (isTauri) return tauriInvoke('write_doc', { id, text });
  const p = await previewStore();
  if (text == null) p.docs.delete(id);
  else p.docs.set(id, text);
  const e = p.entries.find((x) => x.id === id);
  if (e) e.hasEdits = text != null;
}

export async function writeThumb(id: string, jpeg: Blob) {
  if (isAndroid) return Framegrab.writeThumb({ id, data: await blobToBase64(jpeg) });
  if (isTauri) return tauriInvoke('write_thumb_b64', { id, data: await blobToBase64(jpeg) });
  const p = await previewStore();
  const e = p.entries.find((x) => x.id === id);
  if (e) {
    e.thumbSrc = URL.createObjectURL(jpeg);
    e.mtime = Date.now();
  }
}

/** Keeps only the chosen part of a fresh capture (Android picks the area after capturing). */
export async function cropCaptureFile(id: string, r: Rect) {
  if (isAndroid) return Framegrab.cropCapture({ id, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) });
  // Browser preview: crop in a canvas.
  const p = await previewStore();
  const e = p.entries.find((x) => x.id === id);
  if (!e) return;
  const img = await loadCaptureImage(e);
  const c = document.createElement('canvas');
  c.width = Math.round(r.w);
  c.height = Math.round(r.h);
  c.getContext('2d')!.drawImage(img, -r.x, -r.y);
  const url = c.toDataURL('image/png');
  Object.assign(e, { src: url, thumbSrc: url, path: url, width: c.width, height: c.height, mtime: Date.now() });
}

// ---------------------------------------------------------------- capture (Windows)
export type CaptureMode = 'region' | 'full' | 'all';

export async function captureWindows(mode: CaptureMode, delay: number, instant: boolean) {
  if (!isTauri) return;
  await tauriInvoke('capture_start', { mode, delay, instant });
}

// ---------------------------------------------------------------- export
export interface SaveResult {
  location: string;
  path?: string;
}

/** Saves into the export folder: Pictures\Framegrab on Windows (or the chosen one), Pictures/Framegrab on Android. */
export async function saveExport(blob: Blob, name: string, dir?: string): Promise<SaveResult> {
  const data = await blobToBase64(blob);
  if (isAndroid) return Framegrab.saveToGallery({ data, name, mime: blob.type || 'image/png' });
  if (isTauri) {
    const path = await tauriInvoke<string>('export_b64', { dir: dir || null, name, data });
    return { location: path, path };
  }
  downloadBlob(blob, name);
  return { location: 'Downloads' };
}

export async function saveOriginal(id: string, name: string, dir?: string): Promise<SaveResult> {
  if (isAndroid) return Framegrab.saveOriginal({ id, name });
  if (isTauri) {
    const path = await tauriInvoke<string>('export_original', { id, dir: dir || null, name });
    return { location: path, path };
  }
  const e = (await previewStore()).entries.find((x) => x.id === id);
  if (e) {
    const b = await (await fetch(e.src)).blob();
    downloadBlob(b, name);
  }
  return { location: 'Downloads' };
}

/** Windows only: asks where to save. Returns null when cancelled. */
export async function saveAs(blob: Blob, name: string, ext: string): Promise<SaveResult | null> {
  if (!isTauri) return saveExport(blob, name);
  const { save } = await import('@tauri-apps/plugin-dialog');
  const labels: Record<string, string> = { png: 'PNG image', jpg: 'JPEG image', webp: 'WebP image', pdf: 'PDF document' };
  const path = await save({ defaultPath: name, filters: [{ name: labels[ext] || ext, extensions: [ext] }] });
  if (!path) return null;
  await tauriInvoke('write_path_b64', { path, data: await blobToBase64(blob) });
  return { location: path, path };
}

export async function copyImage(png: Blob) {
  if (isAndroid) return Framegrab.copyImage({ data: await blobToBase64(png) });
  if (isTauri) return tauriInvoke('copy_image_b64', { data: await blobToBase64(png) });
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
}

export async function copyOriginal(id: string) {
  if (isTauri) return tauriInvoke('copy_original', { id });
}

export async function shareImage(blob: Blob, name: string) {
  if (isAndroid) return Framegrab.share({ data: await blobToBase64(blob), name, mime: blob.type || 'image/png' });
  const file = new File([blob], name, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) await nav.share({ files: [file] });
  else downloadBlob(blob, name);
}

export async function reveal(path: string) {
  if (isTauri) return tauriInvoke('reveal', { path });
}

export async function defaultExportDir(): Promise<string> {
  if (isTauri) return tauriInvoke<string>('default_export_dir');
  if (isAndroid) return 'Pictures/Framegrab';
  return 'Downloads';
}

export async function libraryDir(): Promise<string> {
  if (isTauri) return tauriInvoke<string>('library_dir');
  if (isAndroid) return (await Framegrab.libraryDir()).path;
  return '';
}

function downloadBlob(b: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export { tauriInvoke };

// ---------------------------------------------------------------- recording
import type { Settings } from './settings.svelte';
import type { VideoDoc, VRect } from './video/vdoc';
import { cleanCrop, keptRange, isTrimmed } from './video/vdoc';

export function recOptions(st: Settings, instant: boolean) {
  return {
    fps: st.recFps,
    maxShort: st.recMaxShort,
    cursor: st.recCursor,
    systemAudio: st.recSound !== 'none',
    mic: st.recSound === 'both',
    clicks: st.recClicks,
    countdown: st.recCountdown ? 3 : 0,
    instant,
  };
}

/** Windows: pick an area / window ('region') or take the screen under the pointer ('full'). */
export async function recordWindows(mode: 'region' | 'full', st: Settings) {
  if (!isTauri) return;
  await tauriInvoke('capture_start', { mode, delay: 0, instant: st.afterCapture === 'save', record: recOptions(st, st.afterCapture === 'save') });
}

export async function recStatus(): Promise<RecStatus> {
  if (isTauri) return tauriInvoke<RecStatus>('rec_status');
  if (isAndroid) return (await Framegrab.status()).rec ?? IDLE;
  return IDLE;
}

export async function recPause() {
  if (isTauri) return tauriInvoke('rec_pause');
  if (isAndroid) return Framegrab.pauseRecording();
}

export async function recResume() {
  if (isTauri) return tauriInvoke('rec_resume');
  if (isAndroid) return Framegrab.resumeRecording();
}

export async function recStop() {
  if (isTauri) return tauriInvoke('rec_stop');
  if (isAndroid) return Framegrab.stopRecording();
}

/** Recorded time so far, in ms. */
export function recElapsed(s: RecStatus, now = Date.now()): number {
  return s.elapsedMs + (s.phase === 'recording' && s.segmentStart ? Math.max(0, now - s.segmentStart) : 0);
}

// ---------------------------------------------------------------- video export
export interface VideoExportOptions {
  format: 'mp4' | 'gif';
  maxShort: number;
  gifWidth: number;
  gifFps: number;
  name: string;
  /** Windows: 'save' (export folder), 'saveas' (exact path), 'copy' (file on the clipboard). Android: 'save' or 'share'. */
  action: 'save' | 'saveas' | 'copy' | 'share';
  path?: string;
  dir?: string;
}

/** Exports a recording with its edits; returns where it went. */
export async function exportVideo(entry: CaptureEntry, doc: VideoDoc, o: VideoExportOptions, onProgress?: (f: number) => void): Promise<SaveResult> {
  const [a, b] = keptRange(doc, entry.duration || 0);
  const trimmed = entry.duration > 0 && isTrimmed(doc, entry.duration);
  const crop = cleanCrop(doc.crop, entry.width, entry.height);
  if (isTauri) {
    const { getCurrentWebviewWindow } = await import('@tauri-apps/api/webviewWindow');
    const un = await getCurrentWebviewWindow().listen<{ id: string; fraction: number }>('video-progress', (e) => {
      if (e.payload.id === entry.id) onProgress?.(e.payload.fraction);
    });
    try {
      const path = await tauriInvoke<string>('video_export', {
        id: entry.id,
        opts: {
          start: trimmed ? a : null,
          end: trimmed ? b : null,
          crop,
          mute: doc.mute,
          format: o.format,
          maxShort: o.maxShort,
          gifWidth: o.gifWidth,
          gifFps: o.gifFps,
          dir: o.dir || null,
          path: o.path || null,
          name: o.name,
          clipboard: o.action === 'copy',
        },
      });
      return { location: path, path };
    } finally {
      un();
    }
  }
  if (isAndroid) {
    if (o.format === 'gif') {
      const { makeGif } = await import('./video/gif');
      const blob = await makeGif({ src: entry.src, start: a, end: b || entry.duration, crop, width: o.gifWidth, fps: o.gifFps, onProgress });
      if (o.action === 'share') {
        await shareImage(blob, o.name);
        return { location: 'shared' };
      }
      return saveExport(blob, o.name);
    }
    const sub = await Framegrab.addListener('videoProgress', (d: { id: string; fraction: number }) => {
      if (d.id === entry.id) onProgress?.(d.fraction);
    });
    try {
      const r = await Framegrab.exportVideo({
        id: entry.id,
        start: trimmed ? a : undefined,
        end: trimmed ? b : undefined,
        crop: crop ?? undefined,
        mute: doc.mute,
        maxShort: o.maxShort,
        width: entry.width,
        height: entry.height,
        name: o.name,
        action: o.action === 'share' ? 'share' : 'save',
      });
      return { location: r.location || (o.action === 'share' ? 'shared' : 'Movies/Framegrab') };
    } finally {
      sub.remove();
    }
  }
  // Browser preview: GIFs can be made in the page, videos are downloaded as they are.
  if (o.format === 'gif') {
    const { makeGif } = await import('./video/gif');
    const blob = await makeGif({ src: entry.src, start: a, end: b || entry.duration, crop, width: o.gifWidth, fps: o.gifFps, onProgress });
    downloadBlob(blob, o.name);
  } else {
    const blob = await (await fetch(entry.src)).blob();
    downloadBlob(blob, o.name.replace(/\.mp4$/, blob.type.includes('webm') ? '.webm' : '.mp4'));
  }
  return { location: 'Downloads' };
}

/** Windows: ask where to save the exported video. Returns null when cancelled. */
export async function askVideoPath(name: string, ext: 'mp4' | 'gif'): Promise<string | null> {
  if (!isTauri) return null;
  const { save } = await import('@tauri-apps/plugin-dialog');
  const path = await save({ defaultPath: name, filters: [{ name: ext === 'gif' ? 'GIF animation' : 'MP4 video', extensions: [ext] }] });
  return path || null;
}

/** Saves the frame at `time` as a new screenshot (crop applied); returns its id. */
export async function frameToCapture(entry: CaptureEntry, time: number, crop: VRect | null, video?: HTMLVideoElement): Promise<string> {
  const c = cleanCrop(crop, entry.width, entry.height);
  if (isTauri) return tauriInvoke<string>('video_frame', { id: entry.id, time, crop: c });
  if (!video) throw new Error('The video is not ready');
  const { frameToPng } = await import('./video/gif');
  const png = await frameToPng(video, c);
  if (isAndroid) return (await Framegrab.importImage({ data: await blobToBase64(png) })).id;
  // preview: add it to the in-memory library
  const p = await previewStore();
  const url = URL.createObjectURL(png);
  const id = `frame-${Date.now()}`;
  const w = c ? c.w : video.videoWidth;
  const h = c ? c.h : video.videoHeight;
  p.entries.unshift({ id, kind: 'image', duration: 0, path: url, thumb: url, hasEdits: false, mtime: Date.now(), width: w, height: h, bytes: png.size, src: url, thumbSrc: url });
  return id;
}

export async function defaultVideoDir(): Promise<string> {
  if (isTauri) return tauriInvoke<string>('default_video_dir');
  if (isAndroid) return 'Movies/Framegrab';
  return 'Downloads';
}
