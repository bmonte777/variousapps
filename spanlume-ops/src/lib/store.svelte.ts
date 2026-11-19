// Reactive app data, mirrored to IndexedDB. Every change is saved at once, so the app works offline.
import { all, del, delBlob, put, putBlob, type StoreName } from './db';
import type { Battery, ChecklistRun, Finding, Flight, Job, JobStatus, Permission, Photo, QueueItem, Reading, ReportMeta } from './models';
import { todayISO, uid } from './models';
import { settings } from './settings.svelte';

export const data = $state({
  ready: false,
  jobs: [] as Job[],
  permissions: [] as Permission[],
  runs: [] as ChecklistRun[],
  flights: [] as Flight[],
  batteries: [] as Battery[],
  readings: [] as Reading[],
  photos: [] as Photo[],
  findings: [] as Finding[],
  reports: [] as ReportMeta[],
  queue: [] as QueueItem[],
});

type Keyed = { id: string } | { jobId: string };
type ListName = Exclude<StoreName, never>;

export async function loadAll() {
  const [jobs, permissions, runs, flights, batteries, readings, photos, findings, reports, queue] = await Promise.all([
    all<Job>('jobs'),
    all<Permission>('permissions'),
    all<ChecklistRun>('runs'),
    all<Flight>('flights'),
    all<Battery>('batteries'),
    all<Reading>('readings'),
    all<Photo>('photos'),
    all<Finding>('findings'),
    all<ReportMeta>('reports'),
    all<QueueItem>('queue'),
  ]);
  Object.assign(data, { jobs, permissions, runs, flights, batteries, readings, photos, findings, reports, queue });
  if (!data.batteries.length) {
    for (let i = 1; i <= 4; i++)
      await save('batteries', { id: `TB-0${i}`, serial: '', cycleBase: 0, inService: todayISO(), retired: false, notes: '' } satisfies Battery);
  }
  data.ready = true;
}

function keyOf(v: Keyed): string {
  return 'id' in v ? v.id : v.jobId;
}

/** Insert or replace a record in state and in IndexedDB. */
export async function save<T extends Keyed>(store: ListName, value: T): Promise<T> {
  const list = data[store as keyof typeof data] as unknown as T[];
  const k = keyOf(value);
  const i = list.findIndex((x) => keyOf(x) === k);
  if (i >= 0) list[i] = value;
  else list.push(value);
  await put(store, value);
  return value;
}

export async function remove(store: ListName, key: string) {
  const list = data[store as keyof typeof data] as unknown as Keyed[];
  const i = list.findIndex((x) => keyOf(x) === key);
  if (i >= 0) list.splice(i, 1);
  await del(store, key);
}

// ---------- jobs ----------
export function newJob(partial: Partial<Job> = {}): Job {
  return {
    id: uid('j'),
    client: '',
    site: '',
    address: '',
    country: 'PT',
    urban: false,
    municipality: '',
    service: 'T1',
    date: todayISO(),
    time: '09:00',
    status: 'scheduled',
    reportLang: 'pt',
    notes: '',
    night: false,
    sts02: false,
    version: 1,
    updatedAt: Date.now(),
    dirty: true,
    ...partial,
  };
}

export async function saveJob(job: Job) {
  job.updatedAt = Date.now();
  return save('jobs', job);
}

export async function setStatus(job: Job, status: JobStatus) {
  job.status = status;
  job.dirty = true;
  await saveJob(job);
  await enqueue({ kind: 'status', jobId: job.id, payload: { status } });
}

export async function deleteJob(job: Job) {
  for (const s of ['runs', 'flights', 'readings', 'findings'] as const) {
    for (const r of (data[s] as { id: string; jobId: string }[]).filter((x) => x.jobId === job.id)) await remove(s, r.id);
  }
  for (const p of data.photos.filter((x) => x.jobId === job.id)) await removePhoto(p);
  for (const p of data.permissions.filter((x) => x.jobId === job.id)) await remove('permissions', p.id);
  await remove('reports', job.id);
  await remove('jobs', job.id);
}

export const byJob = <T extends { jobId?: string }>(list: T[], jobId: string) => list.filter((x) => x.jobId === jobId);

// ---------- batteries ----------
export function cycles(b: Battery): number {
  return b.cycleBase + data.flights.filter((f) => f.battery === b.id).length;
}

export function lastCharge(b: Battery): number | undefined {
  const f = data.flights.filter((x) => x.battery === b.id).sort((a, z) => z.takeoff - a.takeoff)[0];
  return f?.endPct;
}

export function airframeMinutes(): number {
  const flown = data.flights.reduce((s, f) => s + (f.landing && f.takeoff ? (f.landing - f.takeoff) / 60000 : 0), 0);
  return settings.airframeBaseMin + flown;
}

// ---------- photos ----------
export async function addPhoto(jobId: string, blob: Blob, caption = '', lat?: number, lng?: number): Promise<Photo> {
  const p: Photo = { id: uid('p'), jobId, at: Date.now(), caption, lat, lng, mime: blob.type || 'image/jpeg' };
  await putBlob(p.id, blob);
  return save('photos', p);
}

export async function removePhoto(p: Photo) {
  await delBlob(p.id);
  await remove('photos', p.id);
}

// ---------- report meta ----------
export function reportFor(jobId: string): ReportMeta {
  const r = data.reports.find((x) => x.jobId === jobId);
  if (r) return r;
  const fresh: ReportMeta = {
    jobId,
    summary: '',
    scope: '',
    method: '',
    thermographer: settings.thermographer,
    equipment: 'DJI Matrice 5T · 1280×1024 radiometric thermal (8–14 µm, NETD ≤ 50 mK) · 50 MP wide / 70 mm / 252 mm · RTK',
    calibration: '',
    orthoUrl: '',
    orthoNote: '',
    conformity: 'condition',
  };
  data.reports.push(fresh);
  return data.reports[data.reports.length - 1];
}

// ---------- sync queue ----------
export async function enqueue(item: Omit<QueueItem, 'id' | 'createdAt' | 'tries'>) {
  // keep only the newest status change per job
  if (item.kind === 'status') {
    for (const q of data.queue.filter((x) => x.kind === 'status' && x.jobId === item.jobId)) await remove('queue', q.id);
  }
  await save('queue', { ...item, id: uid('q'), createdAt: Date.now(), tries: 0 });
}
