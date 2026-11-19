// Client for the Spanlume Ops bridge (a small add-on plugin next to spanlume-core, see /wordpress).
// Auth: WordPress Application Password over HTTPS (Basic header). Routes under /wp-json/spanlume-ops/v1.
import type { Country, Job, JobStatus, Lang } from './models';
import { http, httpUpload } from './platform';
import { settings } from './settings.svelte';

export interface RemoteJob {
  id: number;
  type: 'job' | 'booking';
  ref: string;
  client: string;
  site: string;
  address: string;
  country: Country;
  urban: boolean;
  municipality: string;
  service: string;
  date: string;
  time: string;
  status: JobStatus;
  lang: Lang;
  lat?: number;
  lng?: number;
  size?: string;
  notes: string;
  modified: string;
  files?: { name: string; label: string; url?: string }[];
}

export class WpError extends Error {
  constructor(
    message: string,
    public status = 0,
  ) {
    super(message);
  }
}

function base(): string {
  const u = settings.siteUrl.trim().replace(/\/+$/, '');
  if (!/^https:\/\//i.test(u)) throw new WpError('The site address must start with https://');
  return `${u}/wp-json/spanlume-ops/v1`;
}

function auth(): Record<string, string> {
  const token = btoa(unescape(encodeURIComponent(`${settings.wpUser.trim()}:${settings.appPassword.replace(/\s+/g, '')}`)));
  return { Authorization: `Basic ${token}`, Accept: 'application/json' };
}

async function call<T>(path: string, method: 'GET' | 'POST' = 'GET', body?: unknown): Promise<T> {
  const res = await http(base() + path, {
    method,
    headers: { ...auth(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    timeoutMs: 45000,
  });
  if (res.status === 401 || res.status === 403) throw new WpError('WordPress refused the sign-in. Check the user name and the Application Password in Settings.', res.status);
  if (res.status === 404) throw new WpError('The Spanlume Ops bridge is not active on the site (route not found). Install and activate it from Plugins.', 404);
  if (!res.ok) {
    let msg = `WordPress answered ${res.status}`;
    try {
      msg = res.json<{ message?: string }>().message || msg;
    } catch {
      /* not JSON */
    }
    throw new WpError(msg, res.status);
  }
  return res.json<T>();
}

export interface Ping {
  ok: boolean;
  version: string;
  user: string;
  mapping: { job_type: string; booking_type: string; status: string };
  upload_max_mb: number;
}

export const ping = () => call<Ping>('/ping');

export const listJobs = (since?: string) => call<RemoteJob[]>(`/jobs${since ? `?modified_after=${encodeURIComponent(since)}` : ''}`);

export const pushStatus = (remoteId: number, status: JobStatus) => call<{ ok: boolean; status: JobStatus }>(`/jobs/${remoteId}/status`, 'POST', { status });

export const pushLink = (remoteId: number, url: string, label: string) => call<{ ok: boolean }>(`/jobs/${remoteId}/links`, 'POST', { url, label });

export const pushLog = (remoteId: number, log: unknown) => call<{ ok: boolean }>(`/jobs/${remoteId}/log`, 'POST', log);

export async function uploadFile(remoteId: number, name: string, bytes: Uint8Array, mime: string, label: string): Promise<{ ok: boolean; file: string }> {
  const url = `${base()}/jobs/${remoteId}/files?name=${encodeURIComponent(name)}&label=${encodeURIComponent(label)}`;
  const res = await httpUpload(url, bytes, { ...auth(), 'Content-Type': mime || 'application/octet-stream', 'Content-Disposition': `attachment; filename="${name}"` });
  if (!res.ok) {
    let msg = `Upload of ${name} failed (${res.status})`;
    try {
      msg = res.json<{ message?: string }>().message || msg;
    } catch {
      /* not JSON */
    }
    throw new WpError(msg, res.status);
  }
  return res.json();
}

/** Copy the remote fields onto a local job (local field edits that are not yet pushed are kept). */
export function mergeRemote(local: Job | undefined, r: RemoteJob, make: (p: Partial<Job>) => Job): Job {
  const fields: Partial<Job> = {
    remoteId: r.id,
    bookingRef: r.ref,
    client: r.client,
    site: r.site,
    address: r.address,
    country: r.country === 'ES' ? 'ES' : 'PT',
    urban: !!r.urban,
    municipality: r.municipality,
    service: (r.service || 'T1').toUpperCase(),
    date: r.date,
    time: r.time || '09:00',
    reportLang: r.lang || (r.country === 'ES' ? 'es' : 'pt'),
    lat: r.lat,
    lng: r.lng,
    size: r.size,
  };
  if (!local) return make({ ...fields, status: r.status || 'scheduled', notes: r.notes || '', dirty: false });
  const merged: Job = { ...local, ...fields };
  // the status set in the app wins until it has been pushed
  if (!local.dirty) merged.status = r.status || local.status;
  if (!local.notes && r.notes) merged.notes = r.notes;
  return merged;
}
