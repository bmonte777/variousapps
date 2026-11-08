export type Edge = 'bottom' | 'top' | 'left' | 'right';
export type Theme = 'auto' | 'day' | 'night';
export type SortKey = 'name' | 'modified' | 'kind' | 'size';
export type StackView = 'grid' | 'list';
export type StackStyle = 'pile' | 'glyph';

/** One thing a stack draws from: a folder whose contents are listed live, or a single item. */
export interface Source {
  id: string;
  path: string;
  kind: 'contents' | 'item';
}

export interface Stack {
  id: string;
  name: string;
  color: string;
  glyph: string;
  style: StackStyle;
  sources: Source[];
  sort: SortKey;
  descending: boolean;
  foldersFirst: boolean;
  view: StackView;
  showHidden: boolean;
  /** Taskbar pin shortcut currently made for this stack, if any. */
  pinnedPath?: string;
}

export interface ControlsConfig {
  clock: boolean;
  brightness: boolean;
  volume: boolean;
  display: boolean;
  battery: boolean;
  shortcuts: boolean;
  wifi: boolean;
  bluetooth: boolean;
  taskbar: boolean;
  power: boolean;
}

export interface QuickState {
  wifi: boolean | null;
  bluetooth: boolean | null;
  taskbarAutohide: boolean;
  power: 'saver' | 'balanced' | 'performance' | 'custom';
}

export interface Settings {
  stacks: Stack[];
  edge: Edge;
  iconSize: number;
  magnify: boolean;
  magnification: number;
  autoHide: boolean;
  /** Hide the dock while another app is in front; show it on the desktop or when the pointer reaches it. */
  smartHide: boolean;
  /** Where the dock sits in the free space of the screen: 0 = left/top, 1 = right/bottom. */
  dockX: number;
  dockY: number;
  theme: Theme;
  startWithWindows: boolean;
  showControls: boolean;
  controls: ControlsConfig;
}

export interface Entry {
  name: string;
  path: string;
  isDir: boolean;
  modified: number;
  size: number;
  ext: string;
}

export interface MonitorBrightness {
  id: string;
  name: string;
  min: number;
  max: number;
  current: number;
  kind: 'ddc' | 'internal';
}

export interface Volume {
  available: boolean;
  level: number;
  muted: boolean;
}

export interface Battery {
  present: boolean;
  percent: number;
  charging: boolean;
  onAc: boolean;
}

export interface Anchor {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where the dock goes when its edge is picked in Settings: the middle of that edge. */
export function defaultPosition(edge: Edge): { posX: number; posY: number } {
  switch (edge) {
    case 'top': return { posX: 0.5, posY: 0 };
    case 'left': return { posX: 0, posY: 0.5 };
    case 'right': return { posX: 1, posY: 0.5 };
    default: return { posX: 0.5, posY: 1 };
  }
}

export const STACK_COLORS = [
  '#5b8cff',
  '#8b6bff',
  '#e463c8',
  '#ff6b6b',
  '#ff9a3c',
  '#f5c542',
  '#4cc38a',
  '#2fb8c6',
  '#7a8599',
  '#c9a27a',
];

export const DEFAULT_CONTROLS: ControlsConfig = {
  clock: true,
  brightness: true,
  volume: true,
  display: true,
  battery: true,
  shortcuts: true,
  wifi: true,
  bluetooth: true,
  taskbar: true,
  power: true,
};

export const DEFAULT_SETTINGS: Settings = {
  stacks: [],
  edge: 'bottom',
  iconSize: 56,
  magnify: true,
  magnification: 1.6,
  autoHide: false,
  smartHide: false,
  dockX: 0.5,
  dockY: 1,
  theme: 'night',
  startWithWindows: false,
  showControls: true,
  controls: { ...DEFAULT_CONTROLS },
};
