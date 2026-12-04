import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export const isAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
export const platformName = isAndroid ? 'Android' : isTauri ? 'Windows' : 'Web';

export interface SavedFile {
  /** Where it went, in plain words. */
  where: string;
  /** Full path or URI, for Share / Show in folder. */
  path: string;
}

/** Save a recording. Android: Documents › Pulsar. Windows: Music › Pulsar. Web: Downloads. */
export async function saveAudio(name: string, bytes: Uint8Array, mime: string): Promise<SavedFile> {
  if (isAndroid) {
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
    const res = await Filesystem.writeFile({
      path: `Pulsar/${name}`,
      data: bytesToBase64(bytes),
      directory: Directory.Documents,
      recursive: true,
    });
    return { where: `Documents › Pulsar › ${name}`, path: res.uri };
  }
  if (isTauri) {
    const { writeFile, mkdir, exists, BaseDirectory } = await import('@tauri-apps/plugin-fs');
    const { audioDir, join } = await import('@tauri-apps/api/path');
    if (!(await exists('Pulsar', { baseDir: BaseDirectory.Audio }))) await mkdir('Pulsar', { baseDir: BaseDirectory.Audio, recursive: true });
    await writeFile(`Pulsar/${name}`, bytes, { baseDir: BaseDirectory.Audio });
    const full = await join(await audioDir(), 'Pulsar', name);
    return { where: `Music › Pulsar › ${name}`, path: full };
  }
  const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 8000);
  return { where: `Downloads › ${name}`, path: '' };
}

/** Android: open the share sheet. Windows: show the file in Explorer. */
export async function shareOrReveal(file: SavedFile, title: string) {
  if (!file.path) return;
  if (isAndroid) {
    const { Share } = await import('@capacitor/share');
    await Share.share({ title, url: file.path, dialogTitle: `Share ${title}` });
    return;
  }
  if (isTauri) {
    const { revealItemInDir } = await import('@tauri-apps/plugin-opener');
    await revealItemInDir(file.path);
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let s = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) s += String.fromCharCode(...bytes.subarray(i, i + step));
  return btoa(s);
}

// ---------------------------------------------------------------- Android media notification
interface MediaPlugin {
  update(o: { title: string; text: string; playing: boolean }): Promise<void>;
  stop(): Promise<void>;
  addListener(ev: 'action', cb: (d: { action: 'play' | 'pause' | 'next' | 'stop' | 'noisy' }) => void): Promise<PluginListenerHandle>;
}

const NativeMedia = isAndroid ? registerPlugin<MediaPlugin>('PulsarMedia') : null;

export const media = {
  async update(title: string, text: string, playing: boolean) {
    if (NativeMedia) {
      try {
        await NativeMedia.update({ title, text, playing });
      } catch {
        /* no notification is fine */
      }
    }
    if ('mediaSession' in navigator && typeof MediaMetadata !== 'undefined') {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({ title, artist: 'Pulsar', album: text });
        navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
      } catch {
        /* ignore */
      }
    }
  },
  async stop() {
    if (NativeMedia) {
      try {
        await NativeMedia.stop();
      } catch {
        /* ignore */
      }
    }
  },
  listen(handler: (a: 'play' | 'pause' | 'next' | 'stop' | 'noisy') => void) {
    NativeMedia?.addListener('action', (d) => handler(d.action));
    if ('mediaSession' in navigator) {
      const ms = navigator.mediaSession;
      const set = (a: MediaSessionAction, h: () => void) => {
        try {
          ms.setActionHandler(a, h);
        } catch {
          /* unsupported action */
        }
      };
      set('play', () => handler('play'));
      set('pause', () => handler('pause'));
      set('nexttrack', () => handler('next'));
      set('stop', () => handler('stop'));
    }
  },
};
