// Import DJI Pilot 2 flight records (FlightRecord/*.txt on the RC Plus 3) into a job's flight log.
// Version 13+ records are encrypted: the keychains come from DJI's Open API with your DJI developer key.
import { fetchKeychains } from './dji';
import type { Flight, Job } from './models';
import { uid } from './models';
import type { PickedFile } from './platform';
import { settings } from './settings.svelte';
import { data, save } from './store.svelte';

export interface RecordSummary {
  version: number;
  takeoff: number;
  landing: number;
  startPct?: number;
  endPct?: number;
  lowCellV?: number;
  battTempC?: number;
  maxHeightM?: number;
  distanceM?: number;
  aircraftSn: string;
  batterySn: string;
  aircraftName: string;
  lat?: number;
  lng?: number;
}

let worker: Worker | null = null;
let seq = 0;
const waiting = new Map<number, { res: (v: unknown) => void; rej: (e: Error) => void }>();

function w(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./flightrec.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (ev: MessageEvent<{ id: number; ok: boolean; result?: unknown; error?: string }>) => {
    const p = waiting.get(ev.data.id);
    if (!p) return;
    waiting.delete(ev.data.id);
    if (ev.data.ok) p.res(ev.data.result);
    else p.rej(new Error(ev.data.error || 'Could not read the flight record'));
  };
  worker.onerror = (e) => {
    for (const p of waiting.values()) p.rej(new Error(e.message || 'Flight-record reader stopped'));
    waiting.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

function call<T>(msg: Record<string, unknown>): Promise<T> {
  const id = ++seq;
  return new Promise<T>((res, rej) => {
    waiting.set(id, { res: res as (v: unknown) => void, rej });
    const bytes = (msg.bytes as Uint8Array).slice();
    w().postMessage({ ...msg, id, bytes }, [bytes.buffer]);
  });
}

export async function readRecord(bytes: Uint8Array): Promise<RecordSummary> {
  const info = await call<{ version: number; request: unknown }>({ op: 'inspect', bytes });
  let keychains: unknown = null;
  if (info.version >= 13) keychains = await fetchKeychains(info.request, settings.djiKey);
  return call<RecordSummary>({ op: 'decode', bytes, keychains });
}

/** Match a battery serial to a pack (TB-01…); unknown serials are added as new packs. */
async function packFor(serial: string): Promise<string> {
  if (!serial) return data.batteries.find((b) => !b.retired)?.id || 'TB-01';
  const known = data.batteries.find((b) => b.serial && b.serial === serial);
  if (known) return known.id;
  const blank = data.batteries.find((b) => !b.serial && !b.retired);
  if (blank) {
    blank.serial = serial;
    await save('batteries', blank);
    return blank.id;
  }
  const id = `TB-${String(data.batteries.length + 1).padStart(2, '0')}`;
  await save('batteries', { id, serial, cycleBase: 0, inService: new Date().toISOString().slice(0, 10), retired: false, notes: 'Added from a flight record' });
  return id;
}

export interface ImportResult {
  added: number;
  skipped: number;
  errors: { file: string; message: string }[];
}

export async function importRecords(job: Job, files: PickedFile[], onProgress?: (done: number, total: number) => void): Promise<ImportResult> {
  const out: ImportResult = { added: 0, skipped: 0, errors: [] };
  let i = 0;
  for (const f of files) {
    onProgress?.(i++, files.length);
    try {
      if (data.flights.some((x) => x.jobId === job.id && x.file === f.name)) {
        out.skipped++;
        continue;
      }
      const s = await readRecord(await f.bytes());
      if (!s.takeoff) throw new Error('No take-off found in this record');
      const n = Math.max(0, ...data.flights.filter((x) => x.jobId === job.id).map((x) => x.n)) + 1;
      const flight: Flight = {
        id: uid('f'),
        jobId: job.id,
        n,
        takeoff: s.takeoff,
        landing: s.landing || undefined,
        battery: await packFor(s.batterySn),
        startPct: s.startPct,
        endPct: s.endPct,
        lowCellV: s.lowCellV,
        battTempC: s.battTempC,
        mission: '',
        maxHeightM: s.maxHeightM,
        distanceM: s.distanceM,
        source: 'import',
        file: f.name,
        aircraftSn: s.aircraftSn,
        anomalies: '',
        deviations: '',
      };
      await save('flights', flight);
      out.added++;
    } catch (e) {
      out.errors.push({ file: f.name, message: (e as Error).message });
    }
  }
  onProgress?.(files.length, files.length);
  // renumber this job's flights by take-off time
  const mine = data.flights.filter((x) => x.jobId === job.id).sort((a, b) => a.takeoff - b.takeoff);
  for (let k = 0; k < mine.length; k++) {
    if (mine[k].n !== k + 1) {
      mine[k].n = k + 1;
      await save('flights', mine[k]);
    }
  }
  return out;
}
