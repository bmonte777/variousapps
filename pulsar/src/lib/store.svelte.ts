// Settings and favourites, kept on the device (localStorage).
import { randomSeed } from './engine/rng';
import { DEFAULT_MACROS, type Macros } from './engine/synth';
import { LAYERS, type Layer, type StyleId } from './engine/styles';
import type { RecFormat } from './engine/recorder';

export type ThemeId = 'outrun' | 'modular' | 'console' | 'phosphor' | 'aurora';
export type Mode = 'day' | 'night' | 'auto';

export interface Settings {
  theme: ThemeId;
  mode: Mode;
  style: StyleId;
  seed: number;
  macros: Macros;
  layers: Record<Layer, boolean>;
  auto: boolean;
  format: RecFormat;
}

export interface Favourite {
  id: string;
  name: string;
  style: StyleId;
  seed: number;
  macros: Macros;
  layers: Record<Layer, boolean>;
  auto: boolean;
  savedAt: number;
}

const KEY = 'pulsar.settings.v1';
const FAV_KEY = 'pulsar.favourites.v1';

const allOn = () => Object.fromEntries(LAYERS.map((l) => [l, true])) as Record<Layer, boolean>;

function defaults(): Settings {
  return {
    theme: 'outrun',
    mode: 'night',
    style: 'synthwave',
    seed: randomSeed(),
    macros: { ...DEFAULT_MACROS },
    layers: allOn(),
    auto: true,
    format: 'mp3',
  };
}

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* storage full or blocked: keep going */
  }
}

function load(): Settings {
  const d = defaults();
  const s = read<Partial<Settings>>(KEY);
  if (!s) return d;
  return {
    ...d,
    ...s,
    macros: { ...d.macros, ...(s.macros ?? {}) },
    layers: { ...d.layers, ...(s.layers ?? {}) },
  };
}

export const settings: Settings = $state(load());
export const favourites: { list: Favourite[] } = $state({ list: read<Favourite[]>(FAV_KEY) ?? [] });

let timer: ReturnType<typeof setTimeout> | undefined;
export function saveSettings() {
  clearTimeout(timer);
  timer = setTimeout(() => write(KEY, $state.snapshot(settings)), 250);
}

export function saveFavourites() {
  write(FAV_KEY, $state.snapshot(favourites.list));
}

export function addFavourite(f: Omit<Favourite, 'id' | 'savedAt'>): Favourite {
  const fav: Favourite = { ...f, id: `${Date.now().toString(36)}-${f.seed.toString(36)}`, savedAt: Date.now() };
  favourites.list = [fav, ...favourites.list];
  saveFavourites();
  return fav;
}

export function removeFavourite(id: string) {
  favourites.list = favourites.list.filter((f) => f.id !== id);
  saveFavourites();
}

export function renameFavourite(id: string, name: string) {
  favourites.list = favourites.list.map((f) => (f.id === id ? { ...f, name: name.trim() || f.name } : f));
  saveFavourites();
}

export function isFavourite(style: StyleId, seed: number) {
  return favourites.list.some((f) => f.style === style && f.seed === seed);
}

/** Apply ?theme=…&mode=… (used by the screenshot script). */
export function applyQueryOverrides() {
  if (typeof location === 'undefined') return;
  const q = new URLSearchParams(location.search);
  const t = q.get('theme') as ThemeId | null;
  const m = q.get('mode') as Mode | null;
  const st = q.get('style') as StyleId | null;
  const seed = q.get('seed');
  if (t) settings.theme = t;
  if (m) settings.mode = m;
  if (st) settings.style = st;
  if (seed) settings.seed = Number(seed) >>> 0;
}

applyQueryOverrides();
