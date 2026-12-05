/**
 * DJI Mavic 4 Pro profile. Optical figures are planning values (4/3 Hasselblad main camera,
 * 70 mm and 168 mm teles); the WPML identifiers are the ones DJI Fly writes for this aircraft
 * (namespace 1.0.2 on www.uav.com, droneEnumValue 68, no payloadInfo).
 */
import type { CameraId } from './types';

export interface CameraSpec {
  id: CameraId;
  label: string;
  /** 35 mm-equivalent focal length. */
  eqFocal: number;
  /** Horizontal / vertical field of view, degrees (4:3 frame). */
  hfov: number;
  vfov: number;
  /** Pixel width at the recommended capture resolution. */
  widthPx: number;
  recommendedMP: number;
  /** Fastest dependable interval between photos at that resolution, seconds. */
  minInterval: number;
}

const fov = (eq: number, side: number) => (2 * Math.atan(side / 2 / eq) * 180) / Math.PI;

export const MAVIC4PRO = {
  name: 'DJI Mavic 4 Pro',
  wpml: { ns: 'http://www.uav.com/wpmz/1.0.2', droneEnum: 68, droneSubEnum: 0 },
  maxWaypoints: 200,
  maxSpeed: 15,
  cameras: {
    wide: { id: 'wide', label: 'Hasselblad 28 mm', eqFocal: 28, hfov: fov(28, 34.6), vfov: fov(28, 25.96), widthPx: 5760, recommendedMP: 25, minInterval: 2 },
    medium: { id: 'medium', label: 'Medium tele 70 mm', eqFocal: 70, hfov: fov(70, 34.6), vfov: fov(70, 25.96), widthPx: 8064, recommendedMP: 48, minInterval: 2 },
    tele: { id: 'tele', label: 'Tele 168 mm', eqFocal: 168, hfov: fov(168, 34.6), vfov: fov(168, 25.96), widthPx: 8192, recommendedMP: 50, minInterval: 2 },
  } satisfies Record<CameraId, CameraSpec>,
} as const;

/** Ground sample distance (mm per pixel) at a slant distance for a camera. */
export function gsdMm(cam: CameraSpec, distanceM: number): number {
  const footprint = 2 * distanceM * Math.tan(((cam.hfov / 2) * Math.PI) / 180);
  return (footprint / cam.widthPx) * 1000;
}

export const CAMERA_NOTES = {
  splat: (sunny: boolean) =>
    `Hasselblad 28 mm, 25 MP, JPEG + RAW, 4:3. Manual exposure ${sunny ? 'ISO 100, f/4, about 1/1000 s' : 'ISO 100–200, f/4, about 1/500 s'}; white balance fixed ${sunny ? '5200 K' : '6000 K'}; manual focus at infinity; no HDR, Night or SmartPhoto. Change nothing until the splat flights are finished.`,
  tele: 'Medium tele 70 mm, 48 MP, JPEG + RAW. Same shutter, ISO and white balance as the splat flight (aperture fixed at f/2.8 — adjust shutter or ISO to match brightness).',
  video: 'Video 6K 25p (or 4K 50p), D-Log M 10-bit, shutter 1/50 s, ISO 100, white balance 5000 K. ND16 when the sun is high, ND8 as it drops, none in the last 20 minutes.',
  test: 'Any settings. This flight only checks that the file loads, the gimbal moves to −30/−45/−60/−90 and four photos are taken.',
};
