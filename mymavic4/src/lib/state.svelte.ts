/** App state: settings and projects (persisted locally, projects synced through a Gist). */
import type { DetailLevel, LatLon, Obstacle, PlanOptions, AreaOptions, CorridorOptions } from './engine';

export interface Settings {
  maptilerKey: string;
  githubToken: string;
  gistId: string;
  theme: 'day' | 'night';
  presets: { name: string; options: ProjectOptions }[];
  defaults: Pick<PlanOptions, 'detail' | 'minClearance' | 'minLateral' | 'maxHeight' | 'rthHeight' | 'batteryMinutes' | 'mergeSplat' | 'minAgl'>;
}

export interface ProjectSubject {
  name: string;
  osmId?: string;
  polyLL: LatLon[];
  ground: number | null;
  wallHeight: number;
  topHeight: number;
  courtyard: { centre: LatLon; radius: number } | null;
  tallParts: { name: string; polyLL: LatLon[]; height: number }[];
}

export type ProjectOptions = Omit<Partial<PlanOptions>, 'cinematic'> & { cinematic?: Partial<PlanOptions['cinematic']> };

export interface UserObstacle { id: string; name: string; kind: Obstacle['kind']; polyLL: LatLon[]; height: number }

export type ProjectKind = 'subject' | 'area' | 'corridor';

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
  maptilerKey: '', githubToken: '', gistId: '', theme: 'day', presets: [],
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
