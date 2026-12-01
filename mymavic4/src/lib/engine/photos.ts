/**
 * Post-flight gap check: compare the photos actually taken (GPS + relative altitude + gimbal from
 * DJI's XMP data) with the planned photo waypoints, and build a re-fly mission for the gaps.
 */
import { dist, type LocalFrame } from './geo';
import type { Mission, Waypoint } from './types';

export interface PhotoInfo {
  name: string;
  lat: number;
  lon: number;
  /** Height above take-off (DJI RelativeAltitude). */
  relAlt: number | null;
  pitch: number | null;
  yaw: number | null;
  time?: string;
}

/** Read DJI fields from an exifr result (`exifr.parse(file, { xmp: true, gps: true })`). */
export function photoFromExif(name: string, x: Record<string, unknown>): PhotoInfo | null {
  const num = (v: unknown) => (v == null || v === '' ? null : Number(String(v).replace('+', '')));
  const lat = num(x.latitude ?? x.GpsLatitude ?? x.GPSLatitude);
  const lon = num(x.longitude ?? x.GpsLongitude ?? x.GpsLongtitude ?? x.GPSLongitude);
  if (lat == null || lon == null || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return {
    name, lat, lon,
    relAlt: num(x.RelativeAltitude),
    pitch: num(x.GimbalPitchDegree),
    yaw: num(x.GimbalYawDegree ?? x.FlightYawDegree),
    time: (x.DateTimeOriginal as Date | undefined)?.toISOString?.(),
  };
}

export interface GapResult {
  mission: string;
  planned: number;
  matched: number;
  missing: { index: number; wp: Waypoint }[];
  unmatchedPhotos: string[];
}

const angDiff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/** Greedy nearest match within tolerances (default 5 m across, 5 m in height, 25° heading). */
export function matchPhotos(m: Mission, photos: PhotoInfo[], frame: LocalFrame, tol = { xy: 5, h: 5, yaw: 25 }): GapResult {
  const pts = photos.map((p) => ({ p, xy: frame.toXY(p), used: false }));
  const missing: GapResult['missing'] = [];
  let matched = 0;
  m.wps.forEach((w, index) => {
    if (w.act !== 'photo') return;
    let best: (typeof pts)[number] | null = null, bd = Infinity;
    for (const q of pts) {
      if (q.used) continue;
      const d = dist(q.xy, w);
      if (d > tol.xy) continue;
      if (q.p.relAlt != null && Math.abs(q.p.relAlt - w.h) > tol.h) continue;
      if (q.p.yaw != null && angDiff(q.p.yaw, w.head) > tol.yaw) continue;
      if (d < bd) { bd = d; best = q; }
    }
    if (best) { best.used = true; matched++; } else missing.push({ index, wp: w });
  });
  return { mission: m.id, planned: m.wps.filter((w) => w.act === 'photo').length, matched, missing, unmatchedPhotos: pts.filter((q) => !q.used).map((q) => q.p.name) };
}

/** Mission that flies only the missed photo points (keeps their order; at least two points). */
export function reflyMission(m: Mission, gaps: GapResult): Mission | null {
  if (!gaps.missing.length) return null;
  let wps = gaps.missing.map((g) => g.wp);
  if (wps.length === 1) {
    const i = gaps.missing[0].index;
    const nb = m.wps[i + 1] ?? m.wps[i - 1];
    wps = i + 1 < m.wps.length ? [wps[0], nb] : [nb, wps[0]];
  }
  return { ...m, id: `${m.id}fix`, wps, name: `${m.name} — re-fly ${gaps.missing.length} missed point(s)`, fileName: m.fileName.replace(/\.kmz$/, `_refly-${gaps.missing.length}.kmz`) };
}
