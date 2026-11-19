// Offline-first sync with spanlume-core: pull jobs and bookings, then push queued status changes and logs.
import type { Job } from './models';
import { isOnline } from './platform';
import { connected, settings } from './settings.svelte';
import { data, newJob, remove, save } from './store.svelte';
import { listJobs, mergeRemote, pushLog, pushStatus, WpError } from './wp';

export const sync = $state({
  running: false,
  lastAt: Number(localStorage.getItem('spanlume-ops-last-sync') || 0),
  lastError: '',
  pulled: 0,
});

export async function syncNow(): Promise<void> {
  if (sync.running || !connected() || !isOnline()) return;
  sync.running = true;
  sync.lastError = '';
  try {
    // 1. pull
    const remote = await listJobs();
    let n = 0;
    for (const r of remote) {
      const local = data.jobs.find((j) => j.remoteId === r.id);
      const merged = mergeRemote(local, r, (p) => newJob(p));
      if (!local || JSON.stringify(local) !== JSON.stringify(merged)) {
        await save('jobs', merged);
        n++;
      }
    }
    sync.pulled = n;
    // 2. push, oldest first
    const items = [...data.queue].sort((a, b) => a.createdAt - b.createdAt);
    for (const q of items) {
      const job = data.jobs.find((j) => j.id === q.jobId);
      if (!job) {
        await remove('queue', q.id);
        continue;
      }
      if (!job.remoteId) {
        // local-only job: nothing to push; keep the change locally
        await remove('queue', q.id);
        continue;
      }
      try {
        if (q.kind === 'status') {
          await pushStatus(job.remoteId, job.status);
          job.dirty = false;
          await save('jobs', job);
        } else if (q.kind === 'job') {
          await pushLog(job.remoteId, q.payload);
        }
        await remove('queue', q.id);
      } catch (e) {
        q.tries++;
        q.lastError = (e as Error).message;
        await save('queue', q);
        if (e instanceof WpError && (e.status === 401 || e.status === 403 || e.status === 404)) throw e;
      }
    }
    sync.lastAt = Date.now();
    localStorage.setItem('spanlume-ops-last-sync', String(sync.lastAt));
  } catch (e) {
    sync.lastError = (e as Error).message;
  } finally {
    sync.running = false;
  }
}

let timer: ReturnType<typeof setInterval> | null = null;

/** Sync on start, when the connection comes back, and every 5 minutes. */
export function startSync() {
  if (timer) return;
  void syncNow();
  window.addEventListener('online', () => void syncNow());
  timer = setInterval(() => void syncNow(), 5 * 60 * 1000);
}

export function pendingCount(): number {
  return data.queue.length;
}

/** A compact job-file record (flights, checklists, readings) for the website's job file index. */
export function jobLog(job: Job) {
  const flights = data.flights.filter((f) => f.jobId === job.id);
  const runs = data.runs.filter((r) => r.jobId === job.id);
  const readings = data.readings.filter((r) => r.jobId === job.id);
  return {
    app: 'spanlume-ops',
    at: new Date().toISOString(),
    rpic: settings.rpic,
    flights: flights.map((f) => ({ n: f.n, takeoff: new Date(f.takeoff).toISOString(), landing: f.landing ? new Date(f.landing).toISOString() : null, battery: f.battery, start: f.startPct, end: f.endPct, mission: f.mission, anomalies: f.anomalies, deviations: f.deviations })),
    checklists: runs.map((r) => ({ template: r.template, flight: r.flightNo ?? null, answered: Object.keys(r.answers).length, no: Object.values(r.answers).filter((a) => a.a === 'no').length, finished: r.finishedAt ? new Date(r.finishedAt).toISOString() : null })),
    readings: readings.map((r) => ({ at: new Date(r.at).toISOString(), irradiance: r.irradiance, wind: r.wind, cloud: r.cloud, ambient: r.ambient, humidity: r.humidity, emissivity: r.emissivity, reflected: r.reflected })),
  };
}
