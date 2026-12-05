/** Waypoint pattern builders. All heights passed in here are already relative to the take-off point. */
import { bearing, polar } from './geo';
import type { Waypoint, WaypointAction, XY } from './types';

export interface RingSpec {
  tag: string;
  centre: XY;
  radius: number;
  h: number;
  pitch: number;
  count: number;
  /** Compass bearing of the first point. */
  start: number;
  clockwise: boolean;
  /** Point the camera faces (default: centre). */
  poi?: XY;
  /** Repeat the first point at the end (closed video orbit). */
  close?: boolean;
  act?: WaypointAction;
}

export function ring(s: RingSpec): Waypoint[] {
  const poi = s.poi ?? s.centre;
  const out: Waypoint[] = [];
  const n = s.count + (s.close ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const b = s.start + (360 / s.count) * i * (s.clockwise ? 1 : -1);
    const p = polar(s.centre, s.radius, b);
    out.push({ x: p.x, y: p.y, h: s.h, pitch: s.pitch, head: bearing(p, poi), tag: s.tag, act: s.act ?? 'photo' });
  }
  return out;
}

/** Overhead cap: a small ring looking steeply in, plus one straight-down shot over the centre. */
export function cap(tag: string, centre: XY, radius: number, h: number, pitch: number, count: number, start: number): Waypoint[] {
  return [
    ...ring({ tag, centre, radius, h, pitch, count, start, clockwise: true }),
    { x: centre.x, y: centre.y, h, pitch: -90, head: 0, tag, act: 'photo' },
  ];
}

/** Straight radial line of points (used for reveal shots). Each point faces the target. */
export function radial(tag: string, target: XY, b: number, stops: { r: number; h: number; pitch: number }[], act: WaypointAction): Waypoint[] {
  return stops.map((s) => {
    const p = polar(target, s.r, b);
    return { x: p.x, y: p.y, h: s.h, pitch: s.pitch, head: bearing(p, target), tag, act };
  });
}

/** Four-point square used to prove the loading process and actions on the controller. */
export function testSquare(around: XY, faceTo: XY, h: number, half = 8, shift: XY = { x: 0, y: 0 }): Waypoint[] {
  const pts: [number, number, number][] = [
    [-half, half, -30],
    [half, half, -45],
    [half, -half, -60],
    [-half, -half, -90],
  ];
  return pts.map(([dx, dy, pitch]) => {
    const p = { x: around.x + shift.x + dx, y: around.y + shift.y + dy };
    return { x: p.x, y: p.y, h, pitch, head: bearing(p, faceTo), tag: 'T', act: 'photo' as const };
  });
}

/** Vertical rise over a point with a slow heading change (top-down reveal). */
export function rise(tag: string, at: XY, h0: number, h1: number, head0: number, head1: number): Waypoint[] {
  return [
    { x: at.x, y: at.y, h: h0, pitch: -90, head: head0, tag, act: 'video' },
    { x: at.x + 3, y: at.y, h: h1, pitch: -90, head: head1, tag, act: 'video' },
  ];
}
