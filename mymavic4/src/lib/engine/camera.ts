/**
 * Camera modes of the Mavic 4 Pro: resolution, the fastest dependable photo interval and the file
 * size for each, plus the sums that follow — image detail (cm per pixel), the height or distance for
 * a wanted detail, the blur limit on speed, fly-through speed and storage per flight.
 *
 * Intervals and sizes are planning values (100 MP / 25 MP from DJI's and MavicMapper's published
 * figures; the teles are conservative estimates).
 */
import { MAVIC4PRO, type CameraSpec } from './drone';
import type { CameraId, Mission } from './types';

export type CameraMode = 'wide100' | 'wide25' | 'medium48' | 'tele50';
export type PhotoFormat = 'jpg' | 'jpg+raw' | 'raw';

export interface CameraModeSpec {
  id: CameraMode;
  label: string;
  camera: CameraId;
  mp: number;
  widthPx: number;
  heightPx: number;
  /** Seconds between photos the camera can keep up with. */
  intervalJpg: number;
  intervalRaw: number;
  /** Typical file sizes, MB. */
  mbJpg: number;
  mbRaw: number;
  /** Aperture range (the teles are fixed). */
  fMin: number;
  fMax: number;
}

export const CAMERA_MODES: Record<CameraMode, CameraModeSpec> = {
  wide100: { id: 'wide100', label: 'Hasselblad 28 mm · 100 MP', camera: 'wide', mp: 100, widthPx: 11520, heightPx: 8640, intervalJpg: 2.5, intervalRaw: 5, mbJpg: 32, mbRaw: 190, fMin: 2, fMax: 11 },
  wide25: { id: 'wide25', label: 'Hasselblad 28 mm · 25 MP', camera: 'wide', mp: 25, widthPx: 5760, heightPx: 4320, intervalJpg: 0.7, intervalRaw: 2, mbJpg: 10, mbRaw: 50, fMin: 2, fMax: 11 },
  medium48: { id: 'medium48', label: 'Medium tele 70 mm · 48 MP', camera: 'medium', mp: 48, widthPx: 8064, heightPx: 6048, intervalJpg: 2, intervalRaw: 3, mbJpg: 20, mbRaw: 95, fMin: 2.8, fMax: 2.8 },
  tele50: { id: 'tele50', label: 'Tele 168 mm · 50 MP', camera: 'tele', mp: 50, widthPx: 8192, heightPx: 6144, intervalJpg: 2, intervalRaw: 3, mbJpg: 20, mbRaw: 100, fMin: 2.8, fMax: 2.8 },
};

export const FORMAT_LABEL: Record<PhotoFormat, string> = { jpg: 'JPEG', 'jpg+raw': 'JPEG + RAW', raw: 'RAW (DNG)' };

/** Optics of the lens with the pixel count of the chosen mode. */
export function camFor(mode: CameraMode): CameraSpec {
  const m = CAMERA_MODES[mode];
  return { ...MAVIC4PRO.cameras[m.camera], widthPx: m.widthPx, recommendedMP: m.mp, minInterval: m.intervalJpg };
}

/** Default mode for a lens. */
export const modeForCamera = (c: CameraId): CameraMode => (c === 'medium' ? 'medium48' : c === 'tele' ? 'tele50' : 'wide25');

export function interval(mode: CameraMode, format: PhotoFormat): number {
  const m = CAMERA_MODES[mode];
  return format === 'jpg' ? m.intervalJpg : m.intervalRaw;
}
export function fileMB(mode: CameraMode, format: PhotoFormat): number {
  const m = CAMERA_MODES[mode];
  return format === 'jpg' ? m.mbJpg : format === 'raw' ? m.mbRaw : m.mbJpg + m.mbRaw;
}

const rad = (d: number) => (d * Math.PI) / 180;

/** Image detail at a slant distance, mm per pixel (centre of the frame). */
export function gsdAt(mode: CameraMode, distanceM: number): number {
  const c = camFor(mode);
  return ((2 * distanceM * Math.tan(rad(c.hfov / 2))) / c.widthPx) * 1000;
}
/** Slant distance that gives a wanted detail (mm per pixel). */
export function distanceForGsd(mode: CameraMode, gsdMm: number): number {
  const c = camFor(mode);
  return ((gsdMm / 1000) * c.widthPx) / (2 * Math.tan(rad(c.hfov / 2)));
}
/** Height above ground for a wanted detail with the gimbal at `pitch` (−90 = straight down). */
export function heightForGsd(mode: CameraMode, gsdMm: number, pitch = -90): number {
  return distanceForGsd(mode, gsdMm) * Math.sin(rad(Math.max(20, Math.abs(pitch))));
}

/** Fastest speed that keeps motion blur under `maxBlurPx` pixels at a shutter speed (seconds). */
export function blurSpeed(gsdMm: number, shutterS: number, maxBlurPx = 0.5): number {
  return ((gsdMm / 1000) * maxBlurPx) / shutterS;
}

export interface FlyThrough {
  /** Speed to fly, m/s (0 when fly-through is not possible). */
  speed: number;
  /** What limits it. */
  limit: 'interval' | 'blur' | 'drone';
  ok: boolean;
  reason: string;
}

/**
 * Speed for timed shots while flying: the camera must manage one photo per spacing, the shutter
 * must freeze the motion, and DJI Fly will not fly a waypoint mission slower than 1 m/s.
 */
export function flyThroughSpeed(spacingM: number, mode: CameraMode, format: PhotoFormat, gsdMm: number, shutterS: number): FlyThrough {
  const byInterval = (0.9 * spacingM) / interval(mode, format);
  const byBlur = blurSpeed(gsdMm, shutterS);
  const v = Math.min(byInterval, byBlur, 12);
  const limit = v === byInterval ? 'interval' : v === byBlur ? 'blur' : 'drone';
  if (v < 1) {
    return { speed: 0, limit, ok: false, reason: limit === 'interval' ? `Photos ${spacingM.toFixed(1)} m apart need more than ${interval(mode, format)} s each — too slow for fly-through (DJI Fly flies at least 1 m/s). Use stop-and-shoot, 25 MP or JPEG only.` : `At this detail the shutter would need to be faster than 1/${Math.round(1 / shutterS)} s to fly through without blur. Use stop-and-shoot.` };
  }
  return { speed: Math.round(v * 10) / 10, limit, ok: true, reason: `Fly-through at ${v.toFixed(1)} m/s (limited by ${limit === 'interval' ? `the ${interval(mode, format)} s photo interval` : limit === 'blur' ? 'motion blur at the planned shutter' : 'a 12 m/s mapping cap'}).` };
}

export interface MissionStats {
  photos: number;
  storageMB: number;
  /** Typical detail of the photos, mm per pixel. */
  gsdMm: number | null;
  /** Shortest distance between consecutive photo points. */
  minSpacing: number;
}

/** Count photos (panorama stops hold several) and storage for a mission. */
export function missionStats(m: Mission, format: PhotoFormat, distanceFor?: (i: number) => number | null): MissionStats {
  if (m.kind !== 'photo') return { photos: 0, storageMB: 0, gsdMm: null, minSpacing: 0 };
  const mode = m.cameraMode ?? modeForCamera(m.camera);
  let photos = 0, minSpacing = Infinity;
  const gs: number[] = [];
  m.wps.forEach((w, i) => {
    if (w.act !== 'photo') return;
    photos += w.shots?.length ?? 1;
    if (i > 0) minSpacing = Math.min(minSpacing, Math.hypot(w.x - m.wps[i - 1].x, w.y - m.wps[i - 1].y, w.h - m.wps[i - 1].h));
    const d = distanceFor?.(i);
    if (d != null && d > 0) gs.push(gsdAt(mode, d));
  });
  gs.sort((a, b) => a - b);
  return { photos, storageMB: Math.round(photos * fileMB(mode, format)), gsdMm: gs.length ? Math.round(gs[Math.floor(gs.length / 2)] * 10) / 10 : null, minSpacing: Number.isFinite(minSpacing) ? minSpacing : 0 };
}

export const fmtGsd = (mm: number) => (mm >= 10 ? `${(mm / 10).toFixed(1)} cm/px` : `${mm.toFixed(1)} mm/px`);
export const fmtMB = (mb: number) => (mb >= 1000 ? `${(mb / 1000).toFixed(1)} GB` : `${Math.round(mb)} MB`);
