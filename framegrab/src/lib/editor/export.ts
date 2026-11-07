// Turns a capture (+ its edits) into a file in the chosen format.

import type { ExportFormat } from '../settings.svelte';
import { loadCaptureImage, readDoc, type CaptureEntry } from '../native';
import { parseDoc, type Doc } from './doc';
import { canvasToBlob, orientedBase, renderFinal } from './render';
import { jpegToPdf } from './pdf';

export const FORMATS: { id: ExportFormat; label: string; mime: string; ext: string; lossy: boolean }[] = [
  { id: 'png', label: 'PNG', mime: 'image/png', ext: 'png', lossy: false },
  { id: 'jpg', label: 'JPEG', mime: 'image/jpeg', ext: 'jpg', lossy: true },
  { id: 'webp', label: 'WebP', mime: 'image/webp', ext: 'webp', lossy: true },
  { id: 'pdf', label: 'PDF', mime: 'application/pdf', ext: 'pdf', lossy: true },
];

export function formatInfo(f: ExportFormat) {
  return FORMATS.find((x) => x.id === f) || FORMATS[0];
}

export async function encode(base: HTMLCanvasElement, doc: Doc, format: ExportFormat, quality: number, scale: number): Promise<Blob> {
  const info = formatInfo(format);
  const opaque = format === 'jpg' || format === 'pdf';
  const c = renderFinal(base, doc, scale, opaque ? '#ffffff' : undefined);
  if (format === 'pdf') {
    const jpg = await canvasToBlob(c, 'image/jpeg', Math.max(0.5, quality));
    const bytes = new Uint8Array(await jpg.arrayBuffer());
    const pdf = jpegToPdf(bytes, c.width, c.height);
    return new Blob([pdf as BlobPart], { type: 'application/pdf' });
  }
  const blob = await canvasToBlob(c, info.mime, info.lossy ? quality : undefined);
  // Older WebViews quietly fall back to PNG for WebP.
  if (format === 'webp' && blob.type !== 'image/webp') return canvasToBlob(c, 'image/jpeg', quality);
  return blob;
}

/** Loads a capture with its saved edits, ready for encode(). */
export async function loadForExport(entry: CaptureEntry): Promise<{ base: HTMLCanvasElement; doc: Doc }> {
  const [img, text] = await Promise.all([loadCaptureImage(entry), readDoc(entry.id)]);
  const doc = parseDoc(text);
  return { base: orientedBase(img, doc), doc };
}

export async function encodeEntry(entry: CaptureEntry, format: ExportFormat, quality: number, scale: number): Promise<Blob> {
  const { base, doc } = await loadForExport(entry);
  return encode(base, doc, format, quality, scale);
}
