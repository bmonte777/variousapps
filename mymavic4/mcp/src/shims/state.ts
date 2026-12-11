/**
 * Stand-in for the app's src/lib/state.svelte.ts when its planner runs inside the MCP server:
 * plain objects instead of Svelte state, settings filled from the app's shared settings file.
 */
import type { Settings, Project } from '../../../src/lib/state.svelte';
import { loadAppSettings } from '../config';

export type { Settings, Project, ProjectSubject, ProjectOptions, ProjectKind, UserObstacle, Basemap } from '../../../src/lib/state.svelte';

const DEFAULTS: Settings = {
  maptilerKey: '', githubToken: '', gistId: '', theme: 'day', presets: [],
  basemap: 'esri', labels: true, googleKey: '', dgtUser: '', dgtPassword: '', lidarRes: '2m', lidarAuto: true,
  nds: [8, 16, 32, 64], cpl: true, fps: 25,
  defaults: { detail: 'high', minClearance: 10, minLateral: 10, maxHeight: 120, rthHeight: 60, batteryMinutes: 26, mergeSplat: true, minAgl: 10 },
};

export const settings: Settings = structuredClone(DEFAULTS);

/** Re-read the app's settings (called before each tool run, so changes in the app are picked up). */
export function refreshSettings(): { fromApp: boolean } {
  const { file, fromApp } = loadAppSettings();
  const next: Settings = {
    ...structuredClone(DEFAULTS),
    ...(file as Partial<Settings>),
    defaults: { ...DEFAULTS.defaults, ...((file.defaults ?? {}) as Partial<Settings['defaults']>) },
    presets: (file.presets ?? []) as Settings['presets'],
  };
  Object.assign(settings, next);
  return { fromApp };
}

export function saveSettings() { /* the app owns its settings */ }

export const store: { projects: Project[]; currentId: string | null } = { projects: [], currentId: null };
export function persistProjects() { /* projects are saved through the bridge (src/store.ts) */ }
export function touch(p: Project) { p.updatedAt = new Date().toISOString(); }
export const current = () => null;
export const visibleProjects = () => store.projects.filter((p) => !p.deleted);
