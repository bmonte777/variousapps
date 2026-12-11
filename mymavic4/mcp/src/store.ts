/**
 * Projects: the app's own list (shared file), plans made here (inbox the app imports), and the
 * working state of each project in this session (last plan, obstacles, coverage).
 */
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Plan, Obstacle, Mission, LatLon, UploadRecord } from '../../src/lib/engine';
import type { Project, ProjectKind } from './shims/state';
import type { CoverageState } from '../../src/lib/planner';
import { paths, readJson, writeJsonAtomic } from './config';

export interface Work {
  plan: Plan | null;
  obstacles: Obstacle[];
  coverage: CoverageState | null;
  /** Gap-fill and other extra flights added after planning. */
  notes: string[];
  takeoffAuto: boolean;
  /** Where the forecast and conditions came from. */
  conditions: string;
}

const memory = new Map<string, Project>();
const work = new Map<string, Work>();

export function workFor(id: string): Work {
  if (!work.has(id)) work.set(id, { plan: null, obstacles: [], coverage: null, notes: [], takeoffAuto: false, conditions: '' });
  return work.get(id)!;
}

function appProjects(): Project[] {
  const v = readJson<Project[] | { projects: Project[] }>(paths.appProjects, []);
  return Array.isArray(v) ? v : v.projects ?? [];
}
function inboxProjects(): Project[] {
  try {
    return fs.readdirSync(paths.inbox).filter((f) => f.endsWith('.json')).map((f) => readJson<Project | null>(path.join(paths.inbox, f), null)).filter((p): p is Project => !!p && !!p.id);
  } catch { return []; }
}

/** Every project: the app's, the ones waiting in the inbox and the ones made in this session (newest edit wins). */
export function allProjects(): Project[] {
  const byId = new Map<string, Project>();
  for (const p of [...appProjects(), ...inboxProjects(), ...memory.values()]) {
    const prev = byId.get(p.id);
    if (!prev || p.updatedAt > prev.updatedAt) byId.set(p.id, p);
  }
  return [...byId.values()].filter((p) => !p.deleted).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** By id, or by (part of) the title. */
export function findProject(ref: string): Project | null {
  const all = allProjects();
  const r = ref.trim().toLowerCase();
  const p = all.find((x) => x.id === ref) ?? all.find((x) => x.title.toLowerCase() === r) ?? all.find((x) => x.title.toLowerCase().includes(r));
  if (!p) return null;
  const mem = memory.get(p.id);
  if (mem && mem.updatedAt >= p.updatedAt) return mem;
  // Changed in the app since: take that version and forget the old plan.
  const copy: Project = structuredClone(p);
  memory.set(copy.id, copy);
  if (mem) work.delete(copy.id);
  return copy;
}

/** Save the project for the app: it imports the inbox file on its next look (start, focus, every few seconds). */
export function saveProject(p: Project): string {
  p.updatedAt = new Date().toISOString();
  memory.set(p.id, p);
  const file = path.join(paths.inbox, `${p.id}.json`);
  writeJsonAtomic(file, p);
  return file;
}

const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function newProject(title: string, origin: LatLon, kind: ProjectKind): Project {
  const now = new Date().toISOString();
  const p: Project = {
    id: randomUUID(), title, kind, createdAt: now, updatedAt: now, query: '', origin, subject: null, takeoff: null,
    overrides: {}, userObstacles: [], options: {}, date: todayLocal(), sunny: true, notes: 'Planned with Claude',
  };
  memory.set(p.id, p);
  return p;
}

export function uploadRecords(): UploadRecord[] {
  return readJson<UploadRecord[]>(paths.uploads, []);
}
export function addUploadRecords(r: UploadRecord[]) {
  writeJsonAtomic(paths.uploads, [...uploadRecords(), ...r]);
}

export function missionsOf(w: Work): Mission[] {
  return w.plan?.missions ?? [];
}
