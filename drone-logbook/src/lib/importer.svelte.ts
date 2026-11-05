import { data, storeTrack } from './data.svelte';
import { allPending, delPending, getKeychains, getMeta, putKeychains, putPending, setMeta, putBlob } from './db';
import type { DecodedSummary, DecodedTrack } from './decode';
import { DjiKeyError, fetchKeychains } from './dji';
import { encodeLine } from './geo';
import { placeName } from './geocode';
import type { Aircraft, Battery, CheckRun, Flight, Track } from './models';
import { uid } from './models';
import { isOnline, sha256Hex, type PickedFile } from './platform';
import { settings } from './settings.svelte';
import { assignSite } from './sites';
import { queueBlobUpload, scheduleSync } from './sync.svelte';
import { weatherAt } from './weather';

// ---------------- worker ----------------
let worker: Worker | null = null;
let seq = 0;
const waiting = new Map<number, { res: (v: unknown) => void; rej: (e: Error) => void }>();

function w(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./parser.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (ev: MessageEvent<{ id: number; ok: boolean; result?: unknown; error?: string }>) => {
    const p = waiting.get(ev.data.id);
    if (!p) return;
    waiting.delete(ev.data.id);
    if (ev.data.ok) p.res(ev.data.result);
    else p.rej(new Error(ev.data.error || 'Parser error'));
  };
  worker.onerror = (e) => {
    for (const p of waiting.values()) p.rej(new Error(e.message || 'Parser crashed'));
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
    // copy so the original stays usable on this side
    const bytes = (msg.bytes as Uint8Array).slice();
    w().postMessage({ ...msg, id, bytes }, [bytes.buffer]);
  });
}

// ---------------- state ----------------
export const importState = $state({
  running: false,
  total: 0,
  done: 0,
  added: 0,
  skipped: 0,
  noFlight: 0,
  waitingKey: 0,
  waitingNet: 0,
  errors: [] as { file: string; message: string }[],
  current: '',
  lastAdded: [] as string[],
  pending: 0,
});

export async function refreshPendingCount() {
  importState.pending = (await allPending()).length;
}

let ignored: Set<string> | null = null;
async function ignoredSet() {
  if (!ignored) ignored = new Set((await getMeta<string[]>('ignoredHashes')) || []);
  return ignored;
}
async function ignore(hash: string) {
  const s = await ignoredSet();
  s.add(hash);
  await setMeta('ignoredHashes', [...s]);
}

/** Import any number of flight records. Files already imported are skipped. */
export async function importLogs(files: PickedFile[]) {
  const logs = files.filter((f) => /\.txt$/i.test(f.name));
  if (!logs.length) return;
  importState.running = true;
  importState.total = logs.length;
  importState.done = 0;
  importState.added = 0;
  importState.skipped = 0;
  importState.noFlight = 0;
  importState.waitingKey = 0;
  importState.waitingNet = 0;
  importState.errors = [];
  importState.lastAdded = [];
  const ign = await ignoredSet();
  // oldest first so batteries and sites build up in order
  logs.sort((a, b) => a.name.localeCompare(b.name));
  for (const f of logs) {
    importState.current = f.name;
    try {
      const bytes = await f.bytes();
      const hash = await sha256Hex(bytes);
      const existing = data.byHash(hash);
      if ((existing && !existing.deleted) || ign.has(hash)) {
        importState.skipped++;
      } else {
        const r = await processLog(hash, f.name, bytes);
        if (r === 'added') importState.added++;
        else if (r === 'no-flight') importState.noFlight++;
        else if (r === 'needs-key') importState.waitingKey++;
        else if (r === 'offline') importState.waitingNet++;
      }
    } catch (e) {
      importState.errors.push({ file: f.name, message: (e as Error).message });
    }
    importState.done++;
  }
  importState.current = '';
  importState.running = false;
  await refreshPendingCount();
  enrichAll();
  scheduleSync(2000);
}

type Outcome = 'added' | 'no-flight' | 'needs-key' | 'offline';

async function processLog(hash: string, fileName: string, bytes: Uint8Array): Promise<Outcome> {
  const info = await call<{ version: number; request: unknown }>({ op: 'inspect', bytes });
  let keychains: unknown = null;
  if (info.version >= 13) {
    keychains = await getKeychains(hash);
    if (!keychains) {
      if (!settings.djiApiKey) {
        await putPending({ hash, fileName, bytes, addedAt: Date.now(), reason: 'needs-key', message: 'Encrypted log — add your DJI key in Settings', version: info.version });
        return 'needs-key';
      }
      if (!isOnline()) {
        await putPending({ hash, fileName, bytes, addedAt: Date.now(), reason: 'offline', message: 'Encrypted log — will decode when online', version: info.version });
        return 'offline';
      }
      try {
        keychains = await fetchKeychains(info.request, settings.djiApiKey);
      } catch (e) {
        const reason = e instanceof DjiKeyError ? 'needs-key' : isOnline() ? 'error' : 'offline';
        await putPending({ hash, fileName, bytes, addedAt: Date.now(), reason, message: (e as Error).message, version: info.version });
        if (reason === 'error') throw e;
        return reason === 'needs-key' ? 'needs-key' : 'offline';
      }
      await putKeychains(hash, keychains);
    }
  }
  const out = await call<{ summary: DecodedSummary; track: DecodedTrack }>({ op: 'decode', bytes, keychains });
  await delPending(hash);
  const s = out.summary;
  if (s.motorS < 3 && s.distanceM < 5) {
    // DJI writes a record for every power-on, even without take-off.
    await ignore(hash);
    return 'no-flight';
  }
  await addFlight(hash, fileName, s, out.track as Track, bytes, keychains);
  return 'added';
}

async function addFlight(hash: string, fileName: string, s: DecodedSummary, track: Track, bytes: Uint8Array, keychains: unknown) {
  const id = 'fl_' + hash.slice(0, 16);
  const trackPath = `tracks/${id}.json.gz`;
  await storeTrack(trackPath, track);
  await queueBlobUpload(trackPath);
  if (settings.uploadLogs) {
    const logPath = `logs/${hash.slice(0, 16)}_${fileName.replace(/[^\w.\-[\]]+/g, '_')}`;
    await putBlob(logPath, new Blob([bytes as BlobPart], { type: 'text/plain' }));
    await queueBlobUpload(logPath);
    if (keychains) {
      const kp = `keychains/${hash}.json`;
      await putBlob(kp, new Blob([JSON.stringify(keychains)], { type: 'application/json' }));
      await queueBlobUpload(kp);
    }
  }
  const flight: Flight = {
    id,
    kind: 'flight',
    createdAt: 0,
    updatedAt: 0,
    hash,
    fileName,
    logVersion: s.logVersion,
    startTime: s.startTime,
    durationS: s.durationS,
    motorS: s.motorS,
    distanceM: s.distanceM,
    maxHeightM: s.maxHeightM,
    maxAltitudeM: s.maxAltitudeM,
    maxDistHomeM: s.maxDistHomeM,
    maxSpeedMs: s.maxSpeedMs,
    maxClimbMs: s.maxClimbMs,
    takeoff: s.takeoff,
    landing: s.landing,
    place: s.logPlace || '',
    placeSource: s.logPlace ? 'log' : undefined,
    aircraftName: s.aircraftName,
    aircraftSn: s.aircraftSn,
    product: s.product,
    rcSn: s.rcSn,
    cameraSn: s.cameraSn,
    appVersion: s.appVersion,
    photoCount: s.photoCount,
    videoS: s.videoS,
    battery: s.battery,
    weather: null,
    tags: [],
    notes: '',
    rating: 0,
    trackPath,
    trackPoints: track.t.length,
    preview: encodeLine(s.preview),
    warnings: s.warnings,
  };
  // Pre-flight checklist ticked before this take-off (up to 3 h before) gets attached.
  const run = data.checkruns.find((r: CheckRun) => !r.flightId && r.startedAt <= s.startTime + 10 * 60000 && r.startedAt >= s.startTime - 3 * 3600000);
  const items: (Flight | CheckRun | Battery | Aircraft)[] = [];
  if (run) {
    flight.checkrunId = run.id;
    items.push({ ...run, flightId: id });
  }
  flight.siteId = assignSite(flight, items);
  // Fleet entries appear automatically from the serial numbers in the log.
  if (s.battery.sn && !data.batteryBySn(s.battery.sn) && !items.some((i) => i.kind === 'battery' && (i as Battery).sn === s.battery.sn)) {
    const n = data.batteries.length + 1;
    items.push({ id: uid('ba_'), kind: 'battery', createdAt: 0, updatedAt: 0, sn: s.battery.sn, name: `Pack ${String.fromCharCode(64 + Math.min(26, n))}`, notes: '' });
  }
  if (s.aircraftSn && !data.aircraftBySn(s.aircraftSn)) {
    items.push({ id: uid('ac_'), kind: 'aircraft', createdAt: 0, updatedAt: 0, sn: s.aircraftSn, name: s.aircraftName || 'Aircraft', model: s.product, notes: '' });
  }
  items.push(flight);
  await data.saveMany(items);
  importState.lastAdded.push(id);
}

// ---------------- retry encrypted logs that waited for a key or internet ----------------
let retrying = false;
export async function retryPending(): Promise<number> {
  if (retrying || !isOnline() || !settings.djiApiKey) return 0;
  retrying = true;
  let added = 0;
  try {
    for (const p of await allPending()) {
      try {
        const r = await processLog(p.hash, p.fileName, p.bytes);
        if (r === 'added') added++;
      } catch {
        /* keep it pending */
      }
    }
  } finally {
    retrying = false;
    await refreshPendingCount();
  }
  if (added) {
    enrichAll();
    scheduleSync(2000);
  }
  return added;
}

// ---------------- weather + place names (need internet once) ----------------
let enriching = false;
export async function enrichAll() {
  if (enriching || !isOnline()) return;
  enriching = true;
  try {
    const hourAgo = Date.now() - 3600000;
    for (const f of data.flights) {
      if (!isOnline()) break;
      const patch: Partial<Flight> = {};
      const ok = f.takeoff && Math.abs(f.takeoff.lat) > 0.001;
      if (ok && !f.weather && (!f.weatherTried || f.weatherTried < hourAgo)) {
        try {
          patch.weather = await weatherAt(f.takeoff.lat, f.takeoff.lng, f.startTime);
        } catch {
          patch.weatherTried = Date.now();
        }
      }
      if (ok && f.placeSource !== 'geocode' && f.placeSource !== 'manual' && (!f.geocodeTried || f.geocodeTried < hourAgo)) {
        try {
          const name = await placeName(f.takeoff.lat, f.takeoff.lng);
          if (name) {
            patch.place = name;
            patch.placeSource = 'geocode';
          }
          await sleep(1100); // Nominatim: at most one request per second
        } catch {
          patch.geocodeTried = Date.now();
        }
      }
      if (Object.keys(patch).length) {
        const cur = data.get<Flight>(f.id);
        if (cur) await data.save({ ...cur, ...patch });
        // give the new site a name from the first geocoded flight
        if (patch.place && cur?.siteId) {
          const site = data.sites.find((s) => s.id === cur.siteId);
          if (site && /^Site \d+$/.test(site.name)) await data.save({ ...site, name: patch.place.split(',')[0] });
        }
      }
    }
  } finally {
    enriching = false;
  }
}

export async function refetchWeather(f: Flight) {
  const w = await weatherAt(f.takeoff.lat, f.takeoff.lng, f.startTime);
  await data.save({ ...f, weather: w });
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
