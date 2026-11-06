import { Capacitor } from '@capacitor/core';

export const isAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
export const platformName = isAndroid ? 'Android' : isTauri ? 'Windows' : 'Web';

/** Save a text file somewhere the user can find it. Returns a plain-words location. */
export async function saveTextFile(name: string, text: string, mime = 'application/json'): Promise<string> {
  const blob = new Blob([text], { type: mime });
  if (isAndroid) {
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
    const b64 = await blobToBase64(blob);
    const path = `PropBlur/${name}`;
    const res = await Filesystem.writeFile({ path, data: b64, directory: Directory.Documents, recursive: true });
    try {
      const { Share } = await import('@capacitor/share');
      const can = await Share.canShare();
      if (can.value) await Share.share({ title: name, url: res.uri, dialogTitle: `Save ${name}` });
    } catch {
      /* sharing is optional */
    }
    return `Documents › PropBlur › ${name}`;
  }
  if (isTauri) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const { writeTextFile } = await import('@tauri-apps/plugin-fs');
    const ext = name.split('.').pop() || 'json';
    const target = await save({ defaultPath: name, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
    if (!target) throw new Error('Save cancelled');
    await writeTextFile(target, text);
    return target;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return `Downloads › ${name}`;
}

/** Pick one text file and return its contents. */
export async function pickTextFile(extensions = ['json']): Promise<{ name: string; text: string } | null> {
  if (isTauri) {
    const { open } = await import('@tauri-apps/plugin-dialog');
    const { readTextFile } = await import('@tauri-apps/plugin-fs');
    const picked = await open({ multiple: false, filters: [{ name: 'Backup', extensions }] });
    if (!picked) return null;
    const path = String(picked);
    const text = await readTextFile(path);
    return { name: path.split(/[\\/]/).pop() || path, text };
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.style.display = 'none';
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        input.remove();
        return;
      }
      resolve({ name: file.name, text: await file.text() });
      input.remove();
    });
    input.addEventListener('cancel', () => {
      resolve(null);
      input.remove();
    });
    document.body.appendChild(input);
    input.click();
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const s = String(r.result);
      resolve(s.slice(s.indexOf(',') + 1));
    };
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

export async function openExternal(url: string) {
  if (!url) return;
  try {
    if (isTauri) {
      const { openUrl } = await import('@tauri-apps/plugin-opener');
      await openUrl(url);
      return;
    }
  } catch {
    /* fall through to the browser */
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function backupFilename(): string {  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `prop-blur-backup-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.json`;
}

export function downloadText(name: string, text: string) {
  const blob = new Blob([text], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
