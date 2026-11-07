// The window's link to Tandem's Windows side. Outside the app (a plain browser, used for design
// screenshots) a demo backend stands in, so every screen can be looked at without a device.
import { invoke as tauriInvoke, convertFileSrc } from '@tauri-apps/api/core';
import { listen as tauriListen, type UnlistenFn } from '@tauri-apps/api/event';
import * as demo from './demo';

export const inApp = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export interface DeviceRow {
  serial: string;
  state: string;
  model: string;
  product: string;
  device: string;
  usb: boolean;
}

export interface DeviceInfo {
  manufacturer: string;
  model: string;
  marketingName: string;
  android: string;
  sdk: number;
  battery: number | null;
  charging: boolean;
  storageTotal: number;
  storageFree: number;
  screen: string;
  xiaomi: boolean;
}

export interface Entry {
  name: string;
  path: string;
  isDir: boolean;
  size: number;
  mtime: number;
}

export interface Place {
  label: string;
  path: string;
  kind: 'storage' | 'folder' | 'card';
}

export interface TransferStatus {
  id: number;
  serial: string;
  kind: 'upload' | 'download';
  label: string;
  doneBytes: number;
  totalBytes: number;
  filesDone: number;
  filesTotal: number;
  current: string;
  state: 'running' | 'done' | 'error' | 'cancelled';
  error: string | null;
  remoteDir: string | null;
  localDir: string | null;
  media: string[];
  saved: string[];
}

export interface MirrorOptions {
  maxSize: number;
  bitRate: number;
  maxFps: number;
  audio: boolean;
  audioOnDevice: boolean;
  stayAwake: boolean;
  showTouches: boolean;
  powerOffOnClose: boolean;
}

export interface StartInfo {
  sessionId: string;
  wsUrl: string;
  deviceName: string;
  audio: boolean;
  engine: string;
}

export interface EngineInfo {
  adbFound: boolean;
  serverFound: boolean;
  scrcpy: string;
  appVersion: string;
}

export interface Folders {
  pictures: string;
  videos: string;
  downloads: string;
}

function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!inApp) return demo.invoke(cmd, args) as Promise<T>;
  return tauriInvoke<T>(cmd, args);
}

export function listen<T>(event: string, cb: (payload: T) => void): Promise<UnlistenFn> {
  if (!inApp) return demo.listen(event, cb as (p: unknown) => void);
  return tauriListen<T>(event, (e) => cb(e.payload));
}

export const api = {
  engineInfo: () => call<EngineInfo>('engine_info'),
  devices: () => call<DeviceRow[]>('devices'),
  restartAdb: () => call<void>('restart_adb'),
  deviceInfo: (serial: string) => call<DeviceInfo>('device_info', { serial }),
  listDir: (serial: string, path: string) => call<Entry[]>('list_dir', { serial, path }),
  places: (serial: string) => call<Place[]>('places', { serial }),
  makeDir: (serial: string, path: string) => call<void>('make_dir', { serial, path }),
  rename: (serial: string, from: string, to: string) => call<void>('rename_entry', { serial, from, to }),
  move: (serial: string, paths: string[], dest: string) => call<number>('move_entries', { serial, paths, dest }),
  copy: (serial: string, paths: string[], dest: string) => call<number>('copy_entries', { serial, paths, dest }),
  remove: (serial: string, paths: string[]) => call<void>('delete_entries', { serial, paths }),
  upload: (serial: string, locals: string[], remoteDir: string) => call<number>('start_upload', { serial, locals, remoteDir }),
  download: (serial: string, remotes: string[], localDir: string) => call<number>('start_download', { serial, remotes, localDir }),
  cancelTransfer: (id: number) => call<void>('cancel_transfer', { id }),
  preview: (serial: string, e: Entry) => call<string>('preview_file', { serial, path: e.path, size: e.size, mtime: e.mtime }),
  openRemote: (serial: string, e: Entry) => call<void>('open_remote', { serial, path: e.path, size: e.size, mtime: e.mtime }),
  reveal: (path: string) => call<void>('reveal', { path }),
  openFolder: (path: string) => call<void>('open_folder', { path }),
  defaultFolders: () => call<Folders>('default_folders'),
  mirrorStart: (serial: string, options: MirrorOptions) => call<StartInfo>('mirror_start', { serial, options }),
  mirrorStop: (sessionId: string) => call<void>('mirror_stop', { sessionId }),
  mirrorLog: (sessionId: string) => call<string>('mirror_log', { sessionId }),
  deviceAction: (serial: string, action: string) => call<void>('device_action', { serial, action }),
  installApk: (serial: string, local: string) => call<string>('install_apk', { serial, local }),
  foreignAdb: () => call<string[]>('foreign_adb'),
  connectionReport: (windowInfo: string) => call<string>('connection_report', { windowInfo }),
  openLogFolder: () => call<void>('open_log_folder'),
};

/** Add a line to Tandem's log file (never throws). */
export function logEvent(area: string, text: string) {
  call('log_event', { area, text }).catch(() => {});
}

/** Save bytes to a new file (numbered if the name is taken); returns the path used. */
export async function writeFile(path: string, data: Uint8Array): Promise<string> {
  if (!inApp) return demo.writeFile(path, data);
  return tauriInvoke<string>('write_file', data, { headers: { 'x-path': encodeURIComponent(path) } });
}

export async function appendFile(path: string, data: Uint8Array): Promise<void> {
  if (!inApp) return;
  await tauriInvoke('append_file', data, { headers: { 'x-path': encodeURIComponent(path) } });
}

export function fileUrl(localPath: string): string {
  if (!inApp) return localPath;
  return convertFileSrc(localPath);
}

export async function readClipboard(): Promise<string> {
  if (!inApp) return navigator.clipboard?.readText?.().catch(() => '') ?? '';
  const { readText } = await import('@tauri-apps/plugin-clipboard-manager');
  return (await readText().catch(() => '')) ?? '';
}

export async function writeClipboard(text: string): Promise<void> {
  if (!inApp) return navigator.clipboard?.writeText?.(text).catch(() => {});
  const { writeText } = await import('@tauri-apps/plugin-clipboard-manager');
  await writeText(text).catch(() => {});
}

export async function pickFolder(defaultPath?: string): Promise<string | null> {
  if (!inApp) return null;
  const { open } = await import('@tauri-apps/plugin-dialog');
  const r = await open({ directory: true, defaultPath, title: 'Choose a folder' });
  return typeof r === 'string' ? r : null;
}

export async function pickFiles(): Promise<string[]> {
  if (!inApp) return [];
  const { open } = await import('@tauri-apps/plugin-dialog');
  const r = await open({ multiple: true, title: 'Choose files to copy to the device' });
  if (!r) return [];
  return Array.isArray(r) ? r : [r];
}

export async function setFullscreen(on: boolean): Promise<void> {
  if (!inApp) {
    if (on) await document.documentElement.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    return;
  }
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().setFullscreen(on);
}

export async function setAlwaysOnTop(on: boolean): Promise<void> {
  if (!inApp) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().setAlwaysOnTop(on);
}

export interface DropEvent {
  type: 'enter' | 'over' | 'drop' | 'leave';
  paths: string[];
  x: number;
  y: number;
}

/** Files dragged in from Windows Explorer. Positions are in CSS pixels. */
export async function onFileDrop(cb: (e: DropEvent) => void): Promise<UnlistenFn> {
  if (!inApp) return () => {};
  const { getCurrentWebview } = await import('@tauri-apps/api/webview');
  return getCurrentWebview().onDragDropEvent((event) => {
    const p = event.payload;
    const ratio = window.devicePixelRatio || 1;
    if (p.type === 'leave') return cb({ type: 'leave', paths: [], x: 0, y: 0 });
    const pos = 'position' in p ? p.position : { x: 0, y: 0 };
    cb({
      type: p.type,
      paths: 'paths' in p ? p.paths : [],
      x: pos.x / ratio,
      y: pos.y / ratio,
    });
  });
}
