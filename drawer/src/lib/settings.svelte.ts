// User settings, kept in localStorage. The parts worth sharing between devices (look, view,
// bookmarks) also go to a secret GitHub Gist that is overwritten on each save.

import type { ThemeId } from './themes';
import type { SortKey } from './format';
import type { PCloudAuth } from './pcloud';
import type { MegaSession } from './mega';

export interface Bookmark {
  label: string;
  path: string;
}

export interface Settings {
  theme: ThemeId;
  mode: 'auto' | 'day' | 'night';
  view: 'list' | 'grid';
  sortKey: SortKey;
  sortDesc: boolean;
  foldersFirst: boolean;
  showHidden: boolean;
  thumbnails: boolean;
  confirmDelete: boolean;
  useTrash: boolean;
  /** Where Drawer opens: "" = where you left off. */
  startPath: string;
  lastPath: string;
  bookmarks: Bookmark[];
  pcloud: PCloudAuth | null;
  mega: MegaSession | null;
  gistId: string;
  gistToken: string;
  /** When the synced part last changed (ms). */
  syncedAt: number;
}

export const DEFAULTS: Settings = {
  theme: 'manifest',
  mode: 'auto',
  view: 'list',
  sortKey: 'name',
  sortDesc: false,
  foldersFirst: true,
  showHidden: false,
  thumbnails: true,
  confirmDelete: true,
  useTrash: true,
  startPath: '',
  lastPath: '',
  bookmarks: [],
  pcloud: null,
  mega: null,
  gistId: '',
  gistToken: '',
  syncedAt: 0,
};

/** The fields that travel through the Gist. Tokens and the pCloud and MEGA sign-ins never do. */
export const SYNCED: (keyof Settings)[] = ['theme', 'mode', 'view', 'sortKey', 'sortDesc', 'foldersFirst', 'showHidden', 'thumbnails', 'confirmDelete', 'useTrash', 'startPath', 'bookmarks'];

const KEY = 'drawer.settings.v1';

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    /* first run, or storage unavailable */
  }
  return { ...DEFAULTS };
}

export const settings: Settings = $state(load());

let timer: ReturnType<typeof setTimeout> | undefined;
let onSyncedChange: (() => void) | null = null;

export function watchSynced(cb: () => void) {
  onSyncedChange = cb;
}

export function save(touchSynced = false) {
  if (touchSynced) settings.syncedAt = Date.now();
  clearTimeout(timer);
  timer = setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch {
      /* storage full or blocked: settings simply do not persist */
    }
  }, 150);
  if (touchSynced) onSyncedChange?.();
}

export function set<K extends keyof Settings>(key: K, value: Settings[K]) {
  settings[key] = value;
  save(SYNCED.includes(key));
}
