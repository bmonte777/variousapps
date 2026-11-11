// Saving exported files (video, PDF, KML) somewhere the user can find them, on each platform.
import { Capacitor } from '@capacitor/core';

export const isAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

const CHUNK = 6 * 1024 * 1024;   // a multiple of 3 bytes, so base64 pieces join cleanly

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1] ?? '');
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
}

/** Save a file; returns where it went, in plain words. Throws 'Save cancelled' if the user backs out. */
export async function saveFile(name: string, blob: Blob): Promise<string> {
  if (isAndroid) {
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
    // long animatics run to hundreds of MB: write in pieces so the phone never holds it all as text
    const path = `CruisePrevis/${name}`;
    const res = await Filesystem.writeFile({ path, data: await blobToBase64(blob.slice(0, CHUNK)), directory: Directory.Documents, recursive: true });
    for (let o = CHUNK; o < blob.size; o += CHUNK) await Filesystem.appendFile({ path, data: await blobToBase64(blob.slice(o, o + CHUNK)), directory: Directory.Documents });
    try {
      const { Share } = await import('@capacitor/share');
      if ((await Share.canShare()).value) await Share.share({ title: name, url: res.uri, dialogTitle: `Save or send ${name}` });
    } catch { /* sharing is optional */ }
    return `Documents › CruisePrevis › ${name}`;
  }
  if (isTauri) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const { writeFile } = await import('@tauri-apps/plugin-fs');
    const ext = name.split('.').pop() || 'bin';
    const target = await save({ defaultPath: name, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
    if (!target) throw new Error('Save cancelled');
    for (let o = 0; o < blob.size || o === 0; o += CHUNK) await writeFile(target, new Uint8Array(await blob.slice(o, o + CHUNK).arrayBuffer()), { append: o > 0 });
    return target;
  }
  // the hosted browser version (a claude.ai page) may not start downloads itself: it asks its host
  const host = (window as unknown as { claude?: { use(name: string): Promise<{ save(r: { filename: string; data: Blob }): Promise<unknown> } | null> } }).claude;
  if (host?.use) {
    const downloads = await host.use('downloads');
    if (!downloads) throw new Error('Saving files is not available in this browser view. Use the Windows or Android app.');
    const allowed = /\.(pdf|mp4|webm|txt|json|csv|zip|png|jpg)$/i.test(name);
    const filename = allowed ? name : name + '.txt';
    try { await downloads.save({ filename, data: blob }); }
    catch (e) { throw new Error((e as { code?: string }).code === 'declined' ? 'Save cancelled' : 'The file could not be saved: ' + ((e as { message?: string }).message ?? 'unknown reason')); }
    return allowed ? `Downloads › ${filename}` : `Downloads › ${filename} — remove ".txt" from the name to open it`;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 8000);
  return `Downloads › ${name}`;
}
