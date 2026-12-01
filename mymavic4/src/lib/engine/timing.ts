/** Flight distance and duration estimates (take-off to landing). */
import { dist } from './geo';
import type { Mission, XY } from './types';

export interface TimingParams {
  takeoff: XY;
  rthHeight: number;
  climbRate?: number;
  descentRate?: number;
  transitSpeed?: number;
  rthSpeed?: number;
  /** Seconds lost braking and settling at each photo stop. */
  stopSettle?: number;
  /** Seconds for the 1 s hover plus writing the photo. */
  photoTime?: number;
}

export interface MissionTiming {
  /** Path length along the waypoints, metres (written into the KMZ). */
  distance: number;
  /** Whole-flight time estimate, seconds. */
  duration: number;
}

export function missionTiming(m: Mission, p: TimingParams): MissionTiming {
  const climb = p.climbRate ?? 4, descent = p.descentRate ?? 3, transit = p.transitSpeed ?? 8, rthV = p.rthSpeed ?? 10;
  const settle = p.stopSettle ?? 3, photo = p.photoTime ?? 2.5;
  const w = m.wps;
  if (!w.length) return { distance: 0, duration: 0 };
  let distance = 0;
  let t = w[0].h / climb + dist(p.takeoff, w[0]) / transit;
  for (let i = 1; i < w.length; i++) {
    const d = Math.hypot(w[i].x - w[i - 1].x, w[i].y - w[i - 1].y, w[i].h - w[i - 1].h);
    distance += d;
    t += d / m.speed;
    if (m.kind === 'photo') t += settle;
  }
  if (m.kind === 'photo') t += w.length * photo;
  const last = w[w.length - 1];
  t += Math.max(0, p.rthHeight - last.h) / climb + dist(p.takeoff, last) / rthV + p.rthHeight / descent;
  return { distance: Math.round(distance), duration: Math.round(t) };
}

export const fmtDuration = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
