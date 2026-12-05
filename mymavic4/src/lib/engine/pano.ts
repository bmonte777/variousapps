/**
 * Super-resolution panoramas: many photos with a long lens (70 mm or 168 mm) stitched into one
 * huge image.
 *
 *  line — the drone slides sideways along a line you draw, facing the scene, and at each stop
 *         shoots up to 7 rows (one per gimbal angle). Every photo is taken looking the same way, so
 *         nothing depends on the drone turning on the spot; best for a skyline, a coastline, a
 *         harbour or a long façade seen from a distance. Stitch as a flat (planar) panorama.
 *  spot — from one point, columns all around (or across a chosen angle) and rows top to bottom.
 *         DJI Fly turns the drone between waypoints, so each column sits a step apart on a tiny
 *         circle; stitch as a cylindrical/spherical panorama. Nearby objects can show seams.
 */
import { camFor, CAMERA_MODES, type CameraMode } from './camera';
import { bearing, dist } from './geo';
import type { Waypoint, XY } from './types';

export type PanoKind = 'line' | 'spot';

export interface PanoOptions {
  kind: PanoKind;
  mode: CameraMode;
  /** Height above the ground below, metres. */
  agl: number;
  /** Direction the camera faces (degrees). null: line → square to the line on `side`; spot → `span` centred north. */
  look: number | null;
  side: 'left' | 'right';
  /** Distance to the main part of the scene, metres (sets the stop spacing on a line). */
  sceneDistance: number;
  /** Top and bottom edges of the picture, gimbal degrees (up is positive). */
  topPitch: number;
  bottomPitch: number;
  /** Spot: horizontal angle to cover (360 = all round). */
  span: number;
  /** Overlap between neighbouring photos (0.3 = 30 %). */
  overlap: number;
}

export const DEFAULT_PANO: PanoOptions = { kind: 'line', mode: 'medium48', agl: 60, look: null, side: 'right', sceneDistance: 800, topPitch: 8, bottomPitch: -22, span: 120, overlap: 0.3 };

/** Gimbal angles of the rows, top row first. */
export function panoRows(mode: CameraMode, top: number, bottom: number, overlap: number): number[] {
  const v = camFor(mode).vfov;
  const t = Math.min(30, Math.max(top, bottom)), b = Math.max(-90, Math.min(top, bottom));
  const span = t - b;
  if (span <= v) return [Math.round((t + b) / 2)];
  const n = Math.min(7, Math.ceil((span - v) / (v * (1 - overlap))) + 1);
  const first = t - v / 2, last = b + v / 2;
  return Array.from({ length: n }, (_, k) => Math.round((first + ((last - first) * k) / (n - 1)) * 10) / 10);
}

export interface PanoResult { wps: Waypoint[]; rows: number[]; columns: number; photos: number; notes: string[]; widthPx: number; heightPx: number }

const norm = (d: number) => ((d + 540) % 360) - 180;

/** Line panorama between a and b (local metres). `hAt` turns height above ground into height above take-off. */
export function linePano(a: XY, b: XY, o: PanoOptions, hAt: (p: XY, agl: number) => number): PanoResult {
  const cam = camFor(o.mode);
  const rows = panoRows(o.mode, o.topPitch, o.bottomPitch, o.overlap);
  const L = dist(a, b);
  const look = o.look ?? bearing(a, b) + (o.side === 'right' ? 90 : -90);
  const width = 2 * o.sceneDistance * Math.tan(((cam.hfov / 2) * Math.PI) / 180);
  const spacing = Math.max(0.6, width * (1 - o.overlap));
  const stops = Math.max(2, Math.ceil(L / spacing) + 1);
  const wps: Waypoint[] = [];
  for (let k = 0; k < stops; k++) {
    const f = stops === 1 ? 0 : k / (stops - 1);
    const p = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    wps.push({ x: p.x, y: p.y, h: Math.round(hAt(p, o.agl)), pitch: rows[0], head: norm(look), tag: 'P', act: 'photo', shots: rows });
  }
  const m = CAMERA_MODES[o.mode];
  const cols = stops;
  const notes = [
    `${stops} stops ${Math.min(spacing, L).toFixed(1)} m apart × ${rows.length} row(s) = ${stops * rows.length} photos, all facing ${Math.round(((look % 360) + 360) % 360)}°.`,
    `At ${o.sceneDistance} m the strip covers about ${Math.round(L + width)} m of the scene.`,
    'Stitch as a flat (planar) panorama. Things much closer than the scene distance will shift between stops.',
  ];
  return { wps, rows, columns: cols, photos: stops * rows.length, notes, widthPx: Math.round(m.widthPx * (1 + (cols - 1) * (1 - o.overlap))), heightPx: Math.round(m.heightPx * (1 + (rows.length - 1) * (1 - o.overlap))) };
}

/** Spot panorama around c. Columns sit on a tiny circle so DJI Fly accepts them as separate waypoints. */
export function spotPano(c: XY, o: PanoOptions, hAt: (p: XY, agl: number) => number): PanoResult {
  const cam = camFor(o.mode);
  const rows = panoRows(o.mode, o.topPitch, o.bottomPitch, o.overlap);
  const span = Math.min(360, Math.max(cam.hfov, o.span));
  const full = span >= 359;
  const step0 = cam.hfov * (1 - o.overlap);
  const cols = full ? Math.ceil(360 / step0) : Math.max(1, Math.ceil((span - cam.hfov) / step0) + 1);
  const centre = o.look ?? 0;
  const heads = Array.from({ length: cols }, (_, k) => (full ? centre + (k * 360) / cols : cols === 1 ? centre : centre - span / 2 + cam.hfov / 2 + ((span - cam.hfov) * k) / (cols - 1)));
  const step = cols > 1 ? Math.abs(heads[1] - heads[0]) : 10;
  const r = Math.min(6, Math.max(0.5, 0.6 / ((step * Math.PI) / 180)));
  const h = Math.round(hAt(c, o.agl));
  const wps: Waypoint[] = heads.map((hd) => ({
    x: c.x + r * Math.sin((hd * Math.PI) / 180), y: c.y + r * Math.cos((hd * Math.PI) / 180), h, pitch: rows[0], head: norm(hd), tag: 'P', act: 'photo' as const, shots: rows,
  }));
  if (wps.length === 1) wps.push({ ...wps[0], x: wps[0].x + 0.6, shots: undefined, act: 'none' as Waypoint['act'] });
  const m = CAMERA_MODES[o.mode];
  return {
    wps, rows, columns: cols, photos: cols * rows.length,
    notes: [
      `${cols} column(s) × ${rows.length} row(s) = ${cols * rows.length} photos, ${full ? 'all the way round' : `${Math.round(span)}° across`}.`,
      `Columns are ${(r * ((step * Math.PI) / 180)).toFixed(1)} m apart on a ${r.toFixed(1)} m circle (DJI Fly needs separate points to turn). Keep the nearest important detail beyond ${Math.round(r * 150)} m for seamless stitching.`,
      `Stitch as a ${full ? 'spherical/cylindrical 360°' : 'cylindrical'} panorama.`,
    ],
    widthPx: Math.round(m.widthPx * (1 + (cols - 1) * (1 - o.overlap))), heightPx: Math.round(m.heightPx * (1 + (rows.length - 1) * (1 - o.overlap))),
  };
}
