import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { Anchor, Battery, Edge, Entry, MonitorBrightness, Volume } from './types.ts';

export const inTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export const EVENTS = {
  config: 'stackdock://config',
  popup: 'stackdock://popup',
  selectStack: 'stackdock://select-stack',
} as const;

export interface PopupRequest {
  kind: 'stack' | 'controls';
  stackId?: string | null;
}

// ---------------------------------------------------------------- demo data
// Used only when the pages are opened in a plain browser (design previews, screenshots).

const demoFiles = (dir: string): Entry[] => {
  const mk = (name: string, isDir = false, size = 0, days = 0): Entry => ({
    name,
    path: `${dir}\\${name}`,
    isDir,
    modified: Date.now() - days * 86400000,
    size,
    ext: isDir || !name.includes('.') ? '' : name.split('.').pop()!.toLowerCase(),
  });
  return [
    mk('Archive', true), mk('Invoices', true), mk('Drafts', true),
    mk('Quarterly report.pdf', false, 2400000, 2), mk('Budget 2027.xlsx', false, 88000, 5),
    mk('Notes.txt', false, 3200, 1), mk('Site plan.png', false, 940000, 9),
    mk('Flight log.csv', false, 54000, 12), mk('Proposal.docx', false, 126000, 3),
    mk('Photo 0412.jpg', false, 4100000, 20), mk('Setup.exe', false, 72000000, 40),
    mk('Handbook.pdf', false, 5200000, 60),
  ];
};

const demo = {
  volume: { available: true, level: 0.62, muted: false } as Volume,
  brightness: [
    { id: 'ddc:0:0', name: 'DELL U2723QE', min: 0, max: 100, current: 70, kind: 'ddc' },
    { id: 'ddc:1:0', name: 'LG ULTRAGEAR', min: 0, max: 100, current: 45, kind: 'ddc' },
  ] as MonitorBrightness[],
};

function demoInvoke(cmd: string, args: Record<string, unknown> = {}): unknown {
  switch (cmd) {
    case 'load_config': {
      const theme = new URLSearchParams(location.search).get('theme') ?? 'night';
      const mk = (id: string, name: string, color: string, glyph: string, n: number) => ({
        id, name, color, glyph, style: n % 2 ? 'glyph' : 'pile',
        sources: [{ id: id + 's', path: `C:\\Users\\Bruno\\${name}`, kind: 'contents' }],
        sort: 'name', descending: false, foldersFirst: true, view: 'grid', showHidden: false,
      });
      return JSON.stringify({
        theme,
        stacks: [
          mk('a', 'Documents', '#5b8cff', 'doc', 0), mk('b', 'Photos', '#e463c8', 'camera', 1),
          mk('c', 'Projects', '#4cc38a', 'code', 2), mk('d', 'Downloads', '#ff9a3c', 'download', 3),
          mk('e', 'Flights', '#2fb8c6', 'plane', 4),
        ],
      });
    }
    case 'list_dir': return demoFiles(String(args.path ?? 'C:\\Demo'));
    case 'stat_paths': return [];
    case 'get_icon': return Promise.reject('no icons in the browser');
    case 'list_brightness': return demo.brightness;
    case 'get_volume': return demo.volume;
    case 'get_battery': return { present: true, percent: 78, charging: false, onAc: false } as Battery;
    default: return null;
  }
}

async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!inTauri) return (await demoInvoke(cmd, args)) as T;
  return invoke<T>(cmd, args);
}

// --------------------------------------------------------------------- API

export const bridge = {
  loadConfig: () => call<string | null>('load_config'),
  saveConfig: (json: string) => call<void>('save_config', { json }),
  listDir: (path: string, showHidden: boolean) => call<Entry[]>('list_dir', { path, showHidden }),
  statPaths: (paths: string[]) => call<Entry[]>('stat_paths', { paths }),
  getIcon: (path: string, size: number, thumbnail: boolean) =>
    call<string>('get_icon', { path, size, thumbnail }),
  openPath: (path: string) => call<void>('open_path', { path }),
  revealPath: (path: string) => call<void>('reveal_path', { path }),
  openUrl: (url: string) => call<void>('open_url', { url }),

  listBrightness: () => call<MonitorBrightness[]>('list_brightness'),
  setBrightness: (id: string, value: number) => call<void>('set_brightness', { id, value }),
  getVolume: () => call<Volume>('get_volume'),
  setVolume: (level: number) => call<void>('set_volume', { level }),
  setMute: (muted: boolean) => call<void>('set_mute', { muted }),
  getBattery: () => call<Battery>('get_battery'),
  displayMode: (mode: 'internal' | 'clone' | 'extend' | 'external') => call<void>('display_mode', { mode }),

  dockLayout: (width: number, height: number, edge: Edge) => call<void>('dock_layout', { width, height, edge }),
  setDockVisible: (visible: boolean) => call<void>('set_dock_visible', { visible }),
  popupShow: (key: string, kind: PopupRequest['kind'], stackId: string | null, anchor: Anchor, edge: Edge) =>
    call<void>('popup_show', { key, kind, stackId, anchor, edge }),
  popupPlace: (width: number, height: number) => call<void>('popup_place', { width, height }),
  popupHide: () => call<void>('popup_hide'),
  openSettings: (stackId: string | null = null) => call<void>('open_settings', { stackId }),
  quit: () => call<void>('quit_app'),
};

export async function on<T>(event: string, handler: (payload: T) => void): Promise<() => void> {
  if (!inTauri) return () => {};
  return listen<T>(event, (e) => handler(e.payload));
}
