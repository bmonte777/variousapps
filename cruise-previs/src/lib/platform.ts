// Saving exported files (video, PDF, KML) somewhere the user can find them, on each platform.
import { Capacitor } from '@capacitor/core';

export const isAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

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
    const res = await Filesystem.writeFile({ path: `CruisePrevis/${name}`, data: await blobToBase64(blob), directory: Directory.Documents, recursive: true });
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
    await writeFile(target, new Uint8Array(await blob.arrayBuffer()));
    return target;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 8000);
  return `Downloads › ${name}`;
}
