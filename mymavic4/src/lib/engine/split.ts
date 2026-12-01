/** Battery-aware splitting, resume-from-waypoint files and the battery budget model. */
import { missionTiming, type TimingParams } from './timing';
import type { Mission, Waypoint } from './types';

/**
 * Usable minutes after the reserve, corrected for cold and wind.
 * Cold: −1.5 % per °C below 15 °C (LiPo capacity), floor 70 %.
 * Wind (at flight height): −1 % per km/h above 10 km/h, floor 60 %.
 */
export function batteryBudget(baseMinutes: number, tempC: number | null, windKmh: number | null): { minutes: number; reason: string } {
  const tf = tempC == null ? 1 : Math.max(0.7, Math.min(1, 1 - Math.max(0, 15 - tempC) * 0.015));
  const wf = windKmh == null ? 1 : Math.max(0.6, Math.min(1, 1 - Math.max(0, windKmh - 10) * 0.01));
  const minutes = Math.round(baseMinutes * tf * wf * 10) / 10;
  const parts = [];
  if (tf < 1) parts.push(`${tempC} °C (−${Math.round((1 - tf) * 100)} %)`);
  if (wf < 1) parts.push(`wind ${windKmh} km/h (−${Math.round((1 - wf) * 100)} %)`);
  return { minutes, reason: parts.length ? `Battery budget ${minutes} min instead of ${baseMinutes}: ${parts.join(', ')}.` : '' };
}

const fits = (m: Mission, wps: Waypoint[], maxWp: number, maxSec: number, tp: TimingParams) =>
  wps.length <= maxWp && missionTiming({ ...m, wps }, tp).duration <= maxSec;

/**
 * Split a mission into battery-sized flights. Prefers to cut between groups (rings, lines: the
 * `tag` changes); falls back to cutting inside a group when one group alone is too long.
 */
export function splitMission(m: Mission, maxWp: number, maxMinutes: number, tp: TimingParams): Mission[] {
  const maxSec = maxMinutes * 60;
  if (fits(m, m.wps, maxWp, maxSec, tp)) return [m];
  const groups: Waypoint[][] = [];
  for (const w of m.wps) {
    const g = groups[groups.length - 1];
    if (g && g[g.length - 1].tag === w.tag) g.push(w); else groups.push([w]);
  }
  const parts: Waypoint[][] = [];
  let cur: Waypoint[] = [];
  const flush = () => { if (cur.length) parts.push(cur); cur = []; };
  for (const g of groups) {
    if (fits(m, [...cur, ...g], maxWp, maxSec, tp)) { cur = [...cur, ...g]; continue; }
    flush();
    if (fits(m, g, maxWp, maxSec, tp)) { cur = [...g]; continue; }
    // One group is too long on its own: cut it point by point.
    for (const w of g) {
      if (cur.length >= 2 && !fits(m, [...cur, w], maxWp, maxSec, tp)) flush();
      cur.push(w);
    }
  }
  flush();
  // DJI Fly needs at least two points per mission.
  for (let i = parts.length - 1; i > 0; i--) if (parts[i].length < 2) { parts[i - 1].push(...parts[i]); parts.splice(i, 1); }
  return parts.map((wps, i) => ({
    ...m, id: `${m.id}${i + 1}`, wps,
    name: `${m.name} (${i + 1} of ${parts.length})`,
    fileName: m.fileName.replace(/^([^_]+)_/, `$1${i + 1}_`).replace(/_\d+wp\.kmz$/, `_${wps.length}wp.kmz`),
  }));
}

/** A new mission that starts at waypoint `fromIndex` (0-based) — for flights interrupted by battery or weather. */
export function resumeMission(m: Mission, fromIndex: number): Mission {
  if (fromIndex <= 0 || fromIndex >= m.wps.length) throw new Error(`Choose a waypoint between 2 and ${m.wps.length}.`);
  let wps = m.wps.slice(fromIndex);
  if (wps.length < 2) wps = m.wps.slice(Math.max(0, m.wps.length - 2));
  const from = m.wps.length - wps.length + 1;
  return {
    ...m, id: `${m.id}r${from}`, wps,
    name: `${m.name} — resume from point ${from}`,
    fileName: m.fileName.replace(/\.kmz$/, `_resume-from-${from}.kmz`),
  };
}

/**
 * Chained flights: merge consecutive short photo missions into one battery where they fit
 * (same camera mode and capture style; never the loading test or video). Returns the new list
 * and which ids were merged, so the caller can re-run the clearance check on the joined legs.
 */
export function packMissions(missions: Mission[], maxWp: number, maxMinutes: number, tp: TimingParams): { missions: Mission[]; merged: string[] } {
  const maxSec = maxMinutes * 60;
  const out: Mission[] = [];
  const merged: string[] = [];
  for (const m of missions) {
    const prev = out[out.length - 1];
    const can = prev && prev.kind === 'photo' && m.kind === 'photo' && prev.id !== 'T0' && m.id !== 'T0'
      && (prev.cameraMode ?? prev.camera) === (m.cameraMode ?? m.camera) && (prev.capture ?? 'stop') === (m.capture ?? 'stop');
    if (can) {
      const wps = [...prev.wps, ...m.wps];
      const joined: Mission = { ...prev, speed: Math.min(prev.speed, m.speed), wps };
      if (fits(joined, wps, maxWp, maxSec, tp)) {
        const id = `${prev.id}+${m.id}`;
        out[out.length - 1] = { ...joined, id, name: `${prev.name} + ${m.name}`, fileName: `${id.replace(/\+/g, '-')}_Chained_${wps.length}wp.kmz` };
        merged.push(id);
        continue;
      }
    }
    out.push(m);
  }
  return { missions: out, merged: merged.filter((id) => out.some((m) => m.id === id)) };
}
