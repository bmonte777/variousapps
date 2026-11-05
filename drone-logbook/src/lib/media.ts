import exifr from 'exifr';
import { data, loadTrack } from './data.svelte';
import { putBlob } from './db';
import { haversine } from './geo';
import type { Flight, Media, MediaSource, Track } from './models';
import { uid } from './models';
import type { PickedFile } from './platform';
import { queueBlobUpload } from './sync.svelte';

export const PHOTO_EXT = ['.jpg', '.jpeg', '.dng', '.arw', '.heic', '.insp', '.png', '.tif', '.tiff'];
export const VIDEO_EXT = ['.mp4', '.mov', '.insv', '.lrf'];
export const SRT_EXT = ['.srt'];
export const MEDIA_EXT = [...PHOTO_EXT, ...VIDEO_EXT, ...SRT_EXT];

const ext = (n: string) => n.slice(n.lastIndexOf('.')).toLowerCase();
const base = (n: string) => n.replace(/\.[^.]+$/, '').toUpperCase();

interface Candidate {
  file?: PickedFile;
  name: string;
  size: number;
  type: 'photo' | 'video';
  naiveMs?: number; // local clock time read as if it were UTC
  zoneMin?: number; // offset written by the camera (minutes east of UTC)
  utcMs?: number; // a time that is already UTC (MP4 header)
  rawTime?: string;
  lat?: number;
  lng?: number;
  altM?: number;
  durationS?: number;
  srt?: { naiveMs: number; lat: number; lng: number }[];
  thumbFrom?: PickedFile; // LRF proxy for a video
  w?: number;
  h?: number;
}

export function guessSource(name: string): MediaSource {
  const n = name.toUpperCase();
  if (/^DJI_/.test(n)) return 'drone';
  if (/\.(INSV|INSP)$/.test(n) || /^(VID|IMG|LRV)_\d{8}_\d{6}/.test(n)) return 'x5';
  if (/^(DSC|_DSC)\d+/.test(n) || /\.ARW$/.test(n) || /^C\d{4}\.MP4$/.test(n)) return 'a7rv';
  return 'other';
}

// ---------------- EXIF ----------------
function parseExifTime(s: unknown): number | undefined {
  if (s instanceof Date) return Date.UTC(s.getFullYear(), s.getMonth(), s.getDate(), s.getHours(), s.getMinutes(), s.getSeconds());
  const m = /^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?/.exec(String(s || ''));
  if (!m) return undefined;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6], m[7] ? Math.round(Number('0.' + m[7]) * 1000) : 0);
}
function parseZone(s: unknown): number | undefined {
  const m = /^([+-])(\d{2}):?(\d{2})$/.exec(String(s || '').trim());
  if (!m) return undefined;
  return (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +m[3]);
}

async function readPhoto(f: PickedFile): Promise<Candidate> {
  const c: Candidate = { file: f, name: f.name, size: f.size, type: 'photo' };
  const head = await f.slice(0, Math.min(f.size || 4e6, 4 * 1024 * 1024));
  try {
    const tags = await exifr.parse(head, { tiff: true, exif: true, gps: true, xmp: true, reviveValues: false, translateValues: false, mergeOutput: true });
    if (tags) {
      c.naiveMs = parseExifTime(tags.DateTimeOriginal ?? tags.CreateDate ?? tags.DateTime);
      const sub = Number(tags.SubSecTimeOriginal);
      if (c.naiveMs && isFinite(sub) && tags.SubSecTimeOriginal) c.naiveMs += Math.round(Number('0.' + String(tags.SubSecTimeOriginal)) * 1000);
      c.zoneMin = parseZone(tags.OffsetTimeOriginal ?? tags.OffsetTime);
      c.rawTime = String(tags.DateTimeOriginal ?? tags.CreateDate ?? '');
      c.w = Number(tags.ExifImageWidth || tags.ImageWidth) || undefined;
      c.h = Number(tags.ExifImageHeight || tags.ImageHeight) || undefined;
      const rel = Number(tags.RelativeAltitude);
      if (isFinite(rel)) c.altM = rel;
    }
    const gps = await exifr.gps(head).catch(() => null);
    if (gps && isFinite(gps.latitude) && Math.abs(gps.latitude) > 0.0001) {
      c.lat = gps.latitude;
      c.lng = gps.longitude;
    }
  } catch {
    /* no EXIF */
  }
  if (!c.naiveMs) c.utcMs = f.lastModified;
  return c;
}

// ---------------- MP4 / MOV header ----------------
async function readMp4Time(f: PickedFile): Promise<{ utcMs?: number; durationS?: number }> {
  try {
    let pos = 0;
    const size = f.size;
    for (let guard = 0; guard < 64 && pos < size; guard++) {
      const h = await f.slice(pos, pos + 16);
      if (h.length < 8) break;
      const dv = new DataView(h.buffer, h.byteOffset, h.byteLength);
      let boxSize = dv.getUint32(0);
      const type = String.fromCharCode(h[4], h[5], h[6], h[7]);
      let headLen = 8;
      if (boxSize === 1 && h.length >= 16) {
        boxSize = Number(dv.getBigUint64(8));
        headLen = 16;
      } else if (boxSize === 0) boxSize = size - pos;
      if (type === 'moov') {
        const moov = await f.slice(pos + headLen, pos + Math.min(boxSize, 8 * 1024 * 1024));
        const i = findBox(moov, 'mvhd');
        if (i < 0) return {};
        const mv = new DataView(moov.buffer, moov.byteOffset + i + 8);
        const ver = mv.getUint8(0);
        let created: number;
        let timescale: number;
        let duration: number;
        if (ver === 1) {
          created = Number(mv.getBigUint64(4));
          timescale = mv.getUint32(20);
          duration = Number(mv.getBigUint64(24));
        } else {
          created = mv.getUint32(4);
          timescale = mv.getUint32(12);
          duration = mv.getUint32(16);
        }
        const utcMs = created > 0 ? (created - 2082844800) * 1000 : undefined;
        return { utcMs: utcMs && utcMs > 946684800000 ? utcMs : undefined, durationS: timescale ? duration / timescale : undefined };
      }
      if (boxSize < 8) break;
      pos += boxSize;
    }
  } catch {
    /* unreadable */
  }
  return {};
}

function findBox(buf: Uint8Array, type: string): number {
  const a = type.charCodeAt(0);
  for (let i = 4; i < buf.length - 4; i++) {
    if (buf[i] === a && buf[i + 1] === type.charCodeAt(1) && buf[i + 2] === type.charCodeAt(2) && buf[i + 3] === type.charCodeAt(3)) return i - 4;
  }
  return -1;
}

// ---------------- DJI .SRT telemetry ----------------
export function parseSrt(text: string): { naiveMs: number; lat: number; lng: number; alt?: number }[] {
  const out: { naiveMs: number; lat: number; lng: number; alt?: number }[] = [];
  const blocks = text.replace(/\r/g, '').split(/\n\s*\n/);
  for (const b of blocks) {
    const tm = /(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})(?:[.,](\d+))?/.exec(b);
    const la = /latitude\s*[:=]\s*(-?\d+(?:\.\d+)?)/i.exec(b) || /GPS\s*\(\s*(-?\d+\.\d+),\s*(-?\d+\.\d+)/i.exec(b);
    const lo = /longitude\s*[:=]\s*(-?\d+(?:\.\d+)?)/i.exec(b);
    if (!tm) continue;
    const naiveMs = Date.UTC(+tm[1], +tm[2] - 1, +tm[3], +tm[4], +tm[5], +tm[6], tm[7] ? Math.round(Number('0.' + tm[7]) * 1000) : 0);
    let lat = NaN;
    let lng = NaN;
    if (la && lo) {
      lat = parseFloat(la[1]);
      lng = parseFloat(lo[1]);
    } else if (la && la[2]) {
      // older DJI: GPS(lng, lat, alt)
      lng = parseFloat(la[1]);
      lat = parseFloat(la[2]);
    }
    const alt = /rel_alt\s*:\s*(-?\d+(?:\.\d+)?)/i.exec(b);
    if (isFinite(lat) && isFinite(lng) && Math.abs(lat) > 0.0001) out.push({ naiveMs, lat, lng, alt: alt ? parseFloat(alt[1]) : undefined });
    else out.push({ naiveMs, lat: NaN, lng: NaN });
  }
  return out;
}

// ---------------- thumbnails ----------------
async function thumbFromImage(blob: Blob, max = 480): Promise<Blob | null> {
  try {
    const bmp = await createImageBitmap(blob);
    const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const cv = document.createElement('canvas');
    cv.width = Math.round(bmp.width * s);
    cv.height = Math.round(bmp.height * s);
    cv.getContext('2d')!.drawImage(bmp, 0, 0, cv.width, cv.height);
    bmp.close();
    return await new Promise((r) => cv.toBlob((b) => r(b), 'image/jpeg', 0.78));
  } catch {
    return null;
  }
}

async function photoThumb(f: PickedFile): Promise<Blob | null> {
  const e = ext(f.name);
  if (['.jpg', '.jpeg', '.png', '.insp'].includes(e) && f.size < 80 * 1024 * 1024) {
    const t = await thumbFromImage(new Blob([(await f.bytes()) as BlobPart]));
    if (t) return t;
  }
  // RAW and HEIC: use the preview JPEG inside the file
  try {
    const head = await f.slice(0, Math.min(f.size, 8 * 1024 * 1024));
    const th = await exifr.thumbnail(head);
    if (th) return await thumbFromImage(new Blob([th as BlobPart], { type: 'image/jpeg' }));
  } catch {
    /* none */
  }
  return null;
}

async function videoThumb(f: PickedFile): Promise<Blob | null> {
  const url = await f.blobUrl();
  if (!url) return null;
  try {
    const v = document.createElement('video');
    v.muted = true;
    v.preload = 'metadata';
    v.src = url;
    await new Promise<void>((res, rej) => {
      const to = setTimeout(() => rej(new Error('timeout')), 8000);
      v.onloadeddata = () => {
        clearTimeout(to);
        res();
      };
      v.onerror = () => {
        clearTimeout(to);
        rej(new Error('cannot decode'));
      };
    });
    v.currentTime = Math.min(1, (v.duration || 2) / 3);
    await new Promise<void>((res) => {
      const to = setTimeout(res, 4000);
      v.onseeked = () => {
        clearTimeout(to);
        res();
      };
    });
    const s = Math.min(1, 480 / Math.max(v.videoWidth, v.videoHeight));
    const cv = document.createElement('canvas');
    cv.width = Math.round(v.videoWidth * s);
    cv.height = Math.round(v.videoHeight * s);
    if (!cv.width) return null;
    cv.getContext('2d')!.drawImage(v, 0, 0, cv.width, cv.height);
    return await new Promise((r) => cv.toBlob((b) => r(b), 'image/jpeg', 0.75));
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ---------------- reading a batch ----------------
async function readCandidates(files: PickedFile[]): Promise<Candidate[]> {
  const out: Candidate[] = [];
  const srts = new Map<string, PickedFile>();
  const lrfs = new Map<string, PickedFile>();
  const videos: PickedFile[] = [];
  for (const f of files) {
    const e = ext(f.name);
    if (SRT_EXT.includes(e)) srts.set(base(f.name), f);
    else if (e === '.lrf') lrfs.set(base(f.name), f);
    else if (VIDEO_EXT.includes(e)) videos.push(f);
    else if (PHOTO_EXT.includes(e)) out.push(await readPhoto(f));
  }
  const usedSrt = new Set<string>();
  const usedLrf = new Set<string>();
  const pairSrt = (b: string) => srts.get(b) || srts.get(b.replace(/_D$/, '')) || [...srts.entries()].find(([k]) => k.startsWith(b.slice(0, 22)))?.[1];
  for (const v of videos) {
    const b = base(v.name);
    const c: Candidate = { file: v, name: v.name, size: v.size, type: 'video' };
    const mp4 = await readMp4Time(v);
    c.durationS = mp4.durationS;
    const srt = pairSrt(b);
    if (srt) {
      usedSrt.add(base(srt.name));
      applySrt(c, parseSrt(new TextDecoder().decode(await srt.bytes())));
    }
    if (!c.naiveMs) c.utcMs = mp4.utcMs ?? v.lastModified;
    const lrf = lrfs.get(b);
    if (lrf) {
      c.thumbFrom = lrf;
      usedLrf.add(b);
    }
    out.push(c);
  }
  // SRT or LRF without the big video: still log the clip.
  for (const [b, srt] of srts) {
    if (usedSrt.has(b)) continue;
    const c: Candidate = { name: srt.name.replace(/\.srt$/i, '.MP4'), size: 0, type: 'video' };
    applySrt(c, parseSrt(new TextDecoder().decode(await srt.bytes())));
    if (lrfs.has(b)) {
      c.thumbFrom = lrfs.get(b);
      usedLrf.add(b);
    }
    if (c.naiveMs) out.push(c);
  }
  for (const [b, lrf] of lrfs) {
    if (usedLrf.has(b)) continue;
    const mp4 = await readMp4Time(lrf);
    out.push({ file: lrf, thumbFrom: lrf, name: lrf.name.replace(/\.lrf$/i, '.MP4'), size: lrf.size, type: 'video', utcMs: mp4.utcMs ?? lrf.lastModified, durationS: mp4.durationS });
  }
  return out;
}

function applySrt(c: Candidate, pts: { naiveMs: number; lat: number; lng: number; alt?: number }[]) {
  if (!pts.length) return;
  c.naiveMs = pts[0].naiveMs;
  c.rawTime = new Date(pts[0].naiveMs).toISOString().replace('T', ' ').slice(0, 19);
  const geo = pts.filter((p) => isFinite(p.lat));
  if (geo.length) {
    c.lat = geo[0].lat;
    c.lng = geo[0].lng;
    c.altM = geo[0].alt;
    const step = Math.max(1, Math.floor(geo.length / 60));
    c.srt = geo.filter((_, i) => i % step === 0).map((p) => ({ naiveMs: p.naiveMs, lat: p.lat, lng: p.lng }));
  }
  if (!c.durationS && pts.length > 1) c.durationS = (pts[pts.length - 1].naiveMs - pts[0].naiveMs) / 1000;
}

// ---------------- clock offset ----------------
/** Device time-zone offset (minutes east of UTC) at a given moment. */
function localZoneAt(ms: number) {
  return -new Date(ms).getTimezoneOffset();
}

function utcOf(c: Candidate, offsetMin: number): number {
  if (c.zoneMin != null && c.naiveMs != null) return c.naiveMs - c.zoneMin * 60000;
  if (c.naiveMs != null) return c.naiveMs - offsetMin * 60000;
  return c.utcMs ?? 0;
}

function posAt(tr: Track, tSec: number): { lat: number; lng: number; i: number } | null {
  const n = tr.t.length;
  if (!n || tSec < tr.t[0] - 2 || tSec > tr.t[n - 1] + 2) return null;
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (tr.t[m] <= tSec) lo = m;
    else hi = m;
  }
  const i = Math.abs(tr.t[lo] - tSec) <= Math.abs(tr.t[hi] - tSec) ? lo : hi;
  return { lat: tr.lat[i], lng: tr.lng[i], i };
}

/** Use GPS-tagged drone media to find the camera clock's offset from UTC (15-min steps). */
function estimateOffset(cands: Candidate[], f: Flight, tr: Track): number | null {
  const geo = cands.filter((c) => c.naiveMs != null && c.zoneMin == null && c.lat != null);
  if (!geo.length) return null;
  let best: number | null = null;
  let bestScore = Infinity;
  for (let off = -14 * 60; off <= 14 * 60; off += 15) {
    const ds: number[] = [];
    for (const c of geo) {
      const p = posAt(tr, (c.naiveMs! - off * 60000 - f.startTime) / 1000);
      if (p) ds.push(haversine(p.lat, p.lng, c.lat!, c.lng!));
    }
    if (ds.length < Math.ceil(geo.length * 0.6)) continue;
    ds.sort((a, b) => a - b);
    const med = ds[Math.floor(ds.length / 2)];
    if (med < bestScore) {
      bestScore = med;
      best = off;
    }
  }
  return best != null && bestScore < 120 ? best : null;
}

// ---------------- public: add media ----------------
export interface MediaResult {
  added: number;
  skipped: number;
  outside: number;
  offsetMin: number | null;
}

/** Add media to one flight (photos/videos from the drone or the other cameras). */
export async function addMediaToFlight(f: Flight, files: PickedFile[], source: MediaSource | 'auto', onProgress?: (msg: string) => void): Promise<MediaResult> {
  const tr = await loadTrack(f);
  onProgress?.('Reading files…');
  const cands = await readCandidates(files);
  const res: MediaResult = { added: 0, skipped: 0, outside: 0, offsetMin: null };
  let offset = f.mediaOffsetMin ?? localZoneAt(f.startTime);
  const droneCands = cands.filter((c) => (source === 'auto' ? guessSource(c.name) : source) === 'drone');
  if (tr && droneCands.length) {
    const est = estimateOffset(droneCands, f, tr);
    if (est != null) {
      offset = est;
      res.offsetMin = est;
    }
  }
  const existing = new Set(data.mediaFor(f.id).map((m) => m.fileName.toUpperCase() + '|' + m.size));
  const windowStart = f.startTime - 3 * 3600000;
  const windowEnd = f.startTime + f.durationS * 1000 + 3 * 3600000;
  const items: Media[] = [];
  let i = 0;
  for (const c of cands) {
    i++;
    onProgress?.(`Matching ${i} of ${cands.length}…`);
    if (existing.has(c.name.toUpperCase() + '|' + c.size)) {
      res.skipped++;
      continue;
    }
    const src = source === 'auto' ? guessSource(c.name) : source;
    const takenAt = utcOf(c, offset);
    if (!takenAt || takenAt < windowStart || takenAt > windowEnd) {
      res.outside++;
      continue;
    }
    const m: Media = {
      id: uid('me_'),
      kind: 'media',
      createdAt: 0,
      updatedAt: 0,
      flightId: f.id,
      source: src,
      type: c.type,
      fileName: c.name,
      size: c.size,
      takenAt,
      rawTime: c.rawTime,
      hasZone: c.zoneMin != null,
      lat: c.lat,
      lng: c.lng,
      altM: c.altM,
      durationS: c.durationS ? Math.round(c.durationS) : undefined,
      w: c.w,
      h: c.h,
    };
    if (c.srt) m.srt = c.srt.map((p) => ({ t: Math.round((p.naiveMs - offset * 60000 - f.startTime) / 100) / 10, lat: p.lat, lng: p.lng }));
    placeOnTrack(m, f, tr);
    const tf = c.thumbFrom || c.file;
    if (tf) {
      const thumb = c.type === 'photo' ? await photoThumb(tf) : await videoThumb(tf);
      if (thumb) {
        m.thumbPath = `thumbs/${m.id}.jpg`;
        await putBlob(m.thumbPath, thumb);
        await queueBlobUpload(m.thumbPath);
      }
    }
    items.push(m);
    res.added++;
  }
  const toSave: (Media | Flight)[] = [...items];
  if (res.offsetMin != null && f.mediaOffsetMin !== res.offsetMin) toSave.push({ ...f, mediaOffsetMin: res.offsetMin });
  if (toSave.length) await data.saveMany(toSave);
  return res;
}

/** Media picked from the Import screen: each file goes to the flight it was shot on (±30 min). */
export async function matchMediaToAllFlights(files: PickedFile[], onProgress?: (msg: string) => void): Promise<{ added: number; unmatched: number }> {
  onProgress?.('Reading files…');
  const flights = data.flights;
  let added = 0;
  let unmatched = 0;
  const groups = new Map<string, PickedFile[]>();
  // quick time read per file to group them
  for (const f of files) {
    const e = ext(f.name);
    let utc = 0;
    if (PHOTO_EXT.includes(e)) {
      const c = await readPhoto(f);
      utc = c.naiveMs != null ? (c.zoneMin != null ? c.naiveMs - c.zoneMin * 60000 : c.naiveMs - localZoneAt(c.naiveMs) * 60000) : c.utcMs || 0;
    } else if (e === '.srt') {
      const p = parseSrt(new TextDecoder().decode(await f.bytes()));
      utc = p[0] ? p[0].naiveMs - localZoneAt(p[0].naiveMs) * 60000 : 0;
    } else {
      utc = (await readMp4Time(f)).utcMs || f.lastModified;
    }
    const fl = flights.find((x) => utc >= x.startTime - 30 * 60000 && utc <= x.startTime + x.durationS * 1000 + 30 * 60000);
    if (!fl) {
      unmatched++;
      continue;
    }
    const g = groups.get(fl.id) || [];
    g.push(f);
    groups.set(fl.id, g);
  }
  for (const [fid, list] of groups) {
    const fl = data.get<Flight>(fid);
    if (!fl) continue;
    const r = await addMediaToFlight(fl, list, 'auto', onProgress);
    added += r.added;
    unmatched += r.outside;
  }
  return { added, unmatched };
}

function placeOnTrack(m: Media, f: Flight, tr: Track | null) {
  if (!tr) return;
  const t = (m.takenAt - f.startTime) / 1000;
  const p = posAt(tr, t);
  if (p) {
    m.trackT = tr.t[p.i];
    if (m.lat == null) {
      m.lat = p.lat;
      m.lng = p.lng;
    }
  } else if (m.lat != null && m.source === 'drone') {
    // time is off but we have GPS: snap to the nearest point
    let bi = -1;
    let bd = Infinity;
    for (let i = 0; i < tr.t.length; i += 2) {
      const d = haversine(tr.lat[i], tr.lng[i], m.lat, m.lng!);
      if (d < bd) {
        bd = d;
        bi = i;
      }
    }
    if (bi >= 0 && bd < 60) m.trackT = tr.t[bi];
  }
}

/** Shift every item of one camera on a flight by N minutes (camera clock was wrong). */
export async function shiftSource(f: Flight, source: MediaSource, minutes: number) {
  const tr = await loadTrack(f);
  const list = data.mediaFor(f.id).filter((m) => m.source === source);
  const out = list.map((m) => {
    const n: Media = { ...m, takenAt: m.takenAt + minutes * 60000, trackT: undefined };
    if (n.srt) n.srt = n.srt.map((p) => ({ ...p, t: p.t + minutes * 60 }));
    if (m.source !== 'drone' || !m.lat) {
      n.lat = m.source === 'drone' ? m.lat : undefined;
      n.lng = m.source === 'drone' ? m.lng : undefined;
    }
    placeOnTrack(n, f, tr);
    return n;
  });
  await data.saveMany(out);
}
