/** App state: settings and projects (persisted locally, projects synced through a Gist). */
import type { DetailLevel, LatLon, Obstacle, PlanOptions, AreaOptions, CorridorOptions, PanoOptions } from './engine';

export interface Settings {
  maptilerKey: string;
  githubToken: string;
  gistId: string;
  /** Day, Night, or Auto (follows the system). */
  theme: 'day' | 'night' | 'auto';
  /** Named theme: tint of the panels and the accent colour. */
  palette: Palette;
  /** Flat map imagery on the Plan page. */
  basemap: Basemap;
  /** Place and road names over the imagery. */
  labels: boolean;
  /** Google Maps key (3D view). */
  googleKey: string;
  /** Free DGT account for the LiDAR survey (cdd.dgterritorio.gov.pt). Kept on this PC only. */
  dgtUser: string;
  dgtPassword: string;
  lidarRes: '2m' | '50cm';
  /** Use LiDAR automatically when planning (when the account is set). */
  lidarAuto: boolean;
  presets: { name: string; options: ProjectOptions }[];
  /** Filters owned (exposure advisor). */
  nds: number[];
  cpl: boolean;
  /** Video frame rate for the exposure advice. */
  fps: 24 | 25 | 30 | 50 | 60;
  defaults: Pick<PlanOptions, 'detail' | 'minClearance' | 'minLateral' | 'maxHeight' | 'rthHeight' | 'batteryMinutes' | 'mergeSplat' | 'minAgl'>;
}

export type Basemap = 'esri' | 'dgt' | 'maptiler' | 'osm';

export type Palette = 'graphite' | 'ortho' | 'splat' | 'alentejo' | 'atlantico';
export const PALETTES: { id: Palette; label: string; note: string }[] = [
  { id: 'graphite', label: 'Graphite', note: 'neutral grey, blue accent' },
  { id: 'ortho', label: 'Ortho', note: 'cool survey grey, cyan accent' },
  { id: 'splat', label: 'Splat', note: 'point-cloud violet' },
  { id: 'alentejo', label: 'Alentejo', note: 'warm stone, ochre accent' },
  { id: 'atlantico', label: 'Atlântico', note: 'deep sea grey, teal accent' },
];

export interface ProjectSubject {
  name: string;
  osmId?: string;
  polyLL: LatLon[];
  ground: number | null;
  wallHeight: number;
  topHeight: number;
  courtyard: { centre: LatLon; radius: number } | null;
  tallParts: { name: string; polyLL: LatLon[]; height: number }[];
  /** Heights were measured from LiDAR (later edits by hand are kept). */
  lidar?: boolean;
}

export type ProjectOptions = Omit<Partial<PlanOptions>, 'cinematic'> & { cinematic?: Partial<PlanOptions['cinematic']> };

export interface UserObstacle { id: string; name: string; kind: Obstacle['kind']; polyLL: LatLon[]; height: number }

export type ProjectKind = 'subject' | 'area' | 'corridor' | 'pano';

export interface Project {
  id: string;
  title: string;
  kind?: ProjectKind;
  /** Area polygon or corridor centre line. */
  shapeLL?: LatLon[];
  /** Shapes kept per kind, so switching Area ↔ Corridor does not lose a drawing. */
  shapes?: Partial<Record<ProjectKind, LatLon[]>>;
  area?: Partial<AreaOptions>;
  corridor?: Partial<CorridorOptions>;
  pano?: Partial<PanoOptions>;
  /** Subject type preset chosen (castle, church…). */
  presetId?: string;
  /** Planned start, local "HH:MM" (sun, exposure and wind window). */
  startTime?: string;
  /** Direction the wind comes from at height (forecast), degrees. */
  windDir?: number | null;
  /** Forecast-based battery conditions (null = not set). */
  tempC?: number | null;
  windKmh?: number | null;
  createdAt: string;
  updatedAt: string;
  query: string;
  origin: LatLon | null;
  subject: ProjectSubject | null;
  takeoff: { pos: LatLon; ground: number | null; name?: string } | null;
  overrides: Record<string, { height?: number; removed?: boolean }>;
  userObstacles: UserObstacle[];
  options: ProjectOptions;
  date: string;
  sunny: boolean;
  notes: string;
  deleted?: boolean;
}

const SKEY = 'mm4-settings', PKEY = 'mm4-projects';
const read = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? { ...d, ...JSON.parse(v) } : d; } catch { return d; } };

const DEFAULT_SETTINGS: Settings = {
  maptilerKey: '', githubToken: '', gistId: '', theme: 'day', palette: 'graphite', presets: [],
  basemap: 'esri', labels: true, googleKey: '', dgtUser: '', dgtPassword: '', lidarRes: '2m', lidarAuto: true,
  nds: [8, 16, 32, 64], cpl: true, fps: 25,
  defaults: { detail: 'high' as DetailLevel, minClearance: 10, minLateral: 10, maxHeight: 120, rthHeight: 60, batteryMinutes: 26, mergeSplat: true, minAgl: 10 },
};

const loaded = read(SKEY, DEFAULT_SETTINGS);
export const settings = $state<Settings>({ ...loaded, presets: loaded.presets ?? [], defaults: { ...DEFAULT_SETTINGS.defaults, ...loaded.defaults } });
export function saveSettings() { localStorage.setItem(SKEY, JSON.stringify(settings)); }

function loadProjects(): Project[] {
  try { return JSON.parse(localStorage.getItem(PKEY) || '[]'); } catch { return []; }
}
export const store = $state<{ projects: Project[]; currentId: string | null }>({ projects: loadProjects(), currentId: null });

export function persistProjects() { localStorage.setItem(PKEY, JSON.stringify(store.projects)); }

export const current = () => store.projects.find((p) => p.id === store.currentId) ?? null;
export const visibleProjects = () => store.projects.filter((p) => !p.deleted).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

export function newProject(title = 'New subject'): Project {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const p: Project = {
    id: crypto.randomUUID(), title, createdAt: now, updatedAt: now, query: '', origin: null, subject: null, takeoff: null,
    overrides: {}, userObstacles: [], options: {}, date: today, sunny: true, notes: '',
  };
  store.projects.push(p);
  store.currentId = p.id;
  persistProjects();
  return p;
}

export function touch(p: Project) { p.updatedAt = new Date().toISOString(); persistProjects(); }

export function removeProject(p: Project) { p.deleted = true; touch(p); if (store.currentId === p.id) store.currentId = null; }
