/**
 * Exposure advisor: the settings to dial into DJI Fly before a flight (mission files cannot
 * carry them), from the sun height, the sky, the camera and the kind of shot. Values are a
 * starting point; check the histogram on the first photo.
 */
import { CAMERA_MODES, type CameraMode, type PhotoFormat } from './camera';

export type Sky = 'clear' | 'hazy' | 'overcast';
export type ShotKind = 'splat' | 'map-stop' | 'map-fly' | 'video' | 'pano';

export interface ExposureInput {
  sunElevation: number;
  sky: Sky;
  kind: ShotKind;
  mode: CameraMode;
  /** For fly-through mapping: speed (m/s) and detail (mm/px) set the slowest safe shutter. */
  speed?: number;
  gsdMm?: number;
  fps?: 24 | 25 | 30 | 50 | 60;
  /** Filters owned: ND strengths (8, 16, 32, 64) and whether a CPL is available. */
  nds?: number[];
  cpl?: boolean;
}

export interface Exposure {
  mode: string;
  shutter: number;
  shutterLabel: string;
  aperture: number;
  iso: number;
  nd: number | null;
  cpl: 'no' | 'optional' | 'yes';
  whiteBalance: number;
  format: PhotoFormat;
  focus: string;
  sceneEv: number;
  notes: string[];
}

/** Daylight brightness (EV at ISO 100) from the sun height and sky. */
export function sceneEv(sunElevation: number, sky: Sky): number {
  const e = sunElevation;
  const base = e < -6 ? 3 : e < -2 ? 7 : e < 2 ? 10 : e < 6 ? 11.5 : e < 12 ? 12.7 : e < 20 ? 13.6 : e < 30 ? 14.3 : e < 45 ? 14.8 : 15.1;
  return base - (sky === 'hazy' ? 1 : sky === 'overcast' ? 2.5 : 0);
}

const SHUTTERS = [1 / 8000, 1 / 6400, 1 / 5000, 1 / 4000, 1 / 3200, 1 / 2500, 1 / 2000, 1 / 1600, 1 / 1250, 1 / 1000, 1 / 800, 1 / 640, 1 / 500, 1 / 400, 1 / 320, 1 / 250, 1 / 200, 1 / 160, 1 / 125, 1 / 100, 1 / 80, 1 / 60, 1 / 50, 1 / 40, 1 / 30, 1 / 25];
const ISOS = [100, 125, 160, 200, 250, 320, 400, 500, 640, 800, 1000, 1250, 1600, 3200, 6400];
/** Nearest standard shutter that is not slower than t. */
const fasterOrEqual = (t: number) => [...SHUTTERS].reverse().find((s) => s <= t * 1.06) ?? SHUTTERS[0];
const nearest = (arr: number[], v: number) => arr.reduce((a, b) => (Math.abs(Math.log(b / v)) < Math.abs(Math.log(a / v)) ? b : a));
export const fmtShutter = (t: number) => (t >= 0.5 ? `${t.toFixed(1)} s` : `1/${Math.round(1 / t)} s`);
const ndStops = (n: number) => Math.log2(n);

export function advise(inp: ExposureInput): Exposure {
  const cam = CAMERA_MODES[inp.mode];
  const ev = sceneEv(inp.sunElevation, inp.sky);
  const nds = (inp.nds ?? [8, 16, 32, 64]).slice().sort((a, b) => a - b);
  const notes: string[] = [];
  const wb = inp.sky === 'overcast' ? 6500 : inp.sunElevation < 6 ? 4300 : inp.sunElevation < 15 ? 4900 : inp.sky === 'hazy' ? 5800 : 5500;
  const tele = cam.camera !== 'wide';
  let aperture = tele ? cam.fMin : 4;

  if (inp.kind === 'video') {
    const fps = inp.fps ?? 25;
    const shutter = fasterOrEqual(1 / (2 * fps));
    // Stops of light to remove at ISO 100 with this shutter and aperture.
    let over = ev - Math.log2((aperture * aperture) / shutter);
    let nd: number | null = null;
    if (over > 1.3) {
      const pick = nds.find((n) => ndStops(n) >= over - 0.7) ?? nds[nds.length - 1];
      nd = pick ?? null;
      if (nd) over -= ndStops(nd);
      if (over > 0.7 && !tele) { const extra = Math.min(over, Math.log2((cam.fMax / aperture) ** 2)); aperture = Math.round(aperture * Math.sqrt(2 ** extra) * 10) / 10; over -= extra; }
    }
    const iso = nearest(ISOS, Math.max(100, 100 * 2 ** -Math.min(0, over)));
    if (over > 0.7) notes.push(`Still about ${over.toFixed(1)} stops too bright with your strongest ND — use a faster shutter for this clip, or wait for lower sun.`);
    if (over < -2) notes.push('Getting dark: ISO above 800 adds noise; consider 4K and a slower frame rate.');
    notes.push(`180° rule: shutter ${fmtShutter(shutter)} at ${fps} fps keeps motion natural.`);
    return {
      mode: `Video · ${fps} fps · D-Log M 10-bit`, shutter, shutterLabel: fmtShutter(shutter), aperture, iso, nd,
      cpl: inp.cpl ? 'optional' : 'no', whiteBalance: wb, format: 'jpg', focus: 'Auto focus is fine for moving shots; lock it for orbits.', sceneEv: ev,
      notes: [...notes, ...(inp.cpl ? ['A CPL deepens skies and cuts glare on water and glass, but its effect changes as the drone turns — skip it for orbits.'] : [])],
    };
  }

  // Photos: freeze motion first, then brightness.
  let slowest: number;
  if (inp.kind === 'map-fly' && inp.speed && inp.gsdMm) slowest = (0.5 * inp.gsdMm) / 1000 / inp.speed;
  else if (inp.kind === 'pano') slowest = tele ? 1 / 1000 : 1 / 500;
  else slowest = tele ? 1 / 1000 : 1 / 640;
  slowest = Math.min(slowest, 1 / 250);
  let shutter = fasterOrEqual(slowest);
  // At ISO 100, how fast could we go?
  const t100 = (aperture * aperture) / 2 ** ev;
  let iso = 100;
  if (t100 < shutter) shutter = fasterOrEqual(Math.max(t100, 1 / 4000));
  else iso = nearest(ISOS, 100 * (shutter > 0 ? t100 / shutter : 1));
  if (iso > 800 && !tele && aperture > 2.8) { aperture = 2.8; iso = nearest(ISOS, Math.max(100, iso / 2)); notes.push('Opened up to f/2.8 to keep ISO down.'); }
  if (iso > 1600) notes.push(`Very dark for a sharp ${inp.kind === 'map-fly' ? 'fly-through' : 'photo'} — use stop-and-shoot, or fly later in brighter light.`);
  const splat = inp.kind === 'splat';
  const format: PhotoFormat = splat || inp.kind.startsWith('map') ? 'jpg' : 'jpg+raw';
  if (splat) notes.push('Manual exposure (M), fixed white balance, no HDR or SmartPhoto: every photo must look the same for a clean splat.');
  if (inp.kind.startsWith('map')) notes.push('Manual exposure and fixed white balance keep the map even from line to line.');
  if (inp.kind === 'pano') notes.push('Shoot RAW + JPEG and keep exposure fixed across all rows; expose for the brightest part (sky) and lift shadows later.');
  if (inp.kind === 'map-fly') notes.push(`Shutter must be ${fmtShutter(slowest)} or faster to keep blur under half a pixel at ${inp.speed} m/s.`);
  return {
    mode: `${cam.label} · Manual (M)`, shutter, shutterLabel: fmtShutter(shutter), aperture, iso, nd: null,
    cpl: splat || inp.kind.startsWith('map') ? 'no' : inp.cpl ? 'optional' : 'no', whiteBalance: wb, format,
    focus: 'Manual focus at infinity (everything is more than 20 m away); turn off auto focus so it never hunts mid-flight.', sceneEv: ev,
    notes: [
      ...notes,
      ...(splat || inp.kind.startsWith('map') ? ['No ND and no CPL for photos: a fast shutter is wanted, and a CPL changes reflections from photo to photo as the drone turns.'] : []),
      ...(inp.kind === 'pano' && inp.cpl ? ['A CPL can help a one-direction panorama (deeper sky, less haze), but set it once and do not turn it between rows.'] : []),
    ],
  };
}

/** One-line summary for camera notes and the mission pack. */
export function exposureLine(e: Exposure): string {
  const fmt = e.mode.startsWith('Video') ? '' : `, ${e.format === 'jpg' ? 'JPEG' : 'JPEG + RAW'}`;
  return `${e.mode}: ${e.shutterLabel}, f/${e.aperture}, ISO ${e.iso}${e.nd ? `, ND${e.nd}` : ''}, white balance ${e.whiteBalance} K${fmt}. ${e.focus}`;
}
