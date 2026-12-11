/**
 * The planning run behind every plan_* tool: conditions → take-off → plan → best start →
 * one-click fixes → splat coverage and gap fill → save for the app. Uses the app's own planner.
 */
import * as planner from '../../src/lib/planner';
import { forecast } from '../../src/lib/services';
import {
  LocalFrame, SUBJECT_PRESETS, centroid, meanBearing, missionTiming, lightDay, rowsBetween, flightVerdict,
  type Plan, type Warning, type LatLon, type CineRecipe, type FlightVerdict,
} from '../../src/lib/engine';
import { settings } from './shims/state';
import type { Project } from './shims/state';
import { session } from './shims/session';
import { suggestTakeoff, type TakeoffPick } from './takeoff';
import { workFor, saveProject } from './store';

export type Say = (msg: string) => void;

export interface RunFlags {
  /** Choose the start time for the best light (splat: around solar noon). */
  bestStart: boolean;
  /** clear / overcast as given, or from the forecast cloud at the start. */
  sky: 'clear' | 'overcast' | 'forecast';
  /** Take temperature and wind from the forecast (unless given). */
  useForecast: boolean;
  /** Apply the planner's own one-click fixes to danger warnings (raise a flight), up to 3 rounds. */
  autoFix: boolean;
  coverage: boolean;
  fillGaps: boolean;
}

export interface RunResult {
  plan: Plan;
  takeoff: TakeoffPick | null;
  bestReason: string;
  fixes: string[];
  verdict: FlightVerdict | null;
  forecastNote: string;
  coverageBefore: { good: number; thin: number; none: number } | null;
  inboxFile: string;
}

export const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
export const frameOf = (p: Project) => new LocalFrame(p.origin!);

/** Base mission id for a fix (same rule as the app). */
export function baseId(id: string) {
  const noResume = id.replace(/r\d+$/, '').replace(/fix$/, '');
  return /^(D|F|A|K)\d+$/.test(noResume) ? noResume.replace(/\d+$/, '') : noResume;
}

export function applyFix(p: Project, w: Warning): string | null {
  if (!w.action) return null;
  if (w.action.kind === 'raise') {
    const id = baseId(w.action.mission);
    const eh = { ...(p.options.extraHeight ?? {}) };
    eh[id] = (eh[id] ?? 0) + Math.ceil(w.action.by);
    p.options.extraHeight = eh;
    return `raised ${id} by ${Math.ceil(w.action.by)} m`;
  }
  (p.options as Record<string, unknown>)[w.action.key] = w.action.value;
  return `set ${String(w.action.key)} to ${w.action.value}`;
}

/** Subject type preset (same as choosing it in the app's Type list). */
export function applyPreset(p: Project, id: string) {
  const pr = SUBJECT_PRESETS.find((x) => x.id === id);
  if (!pr) throw new Error(`Unknown type "${id}". Use one of: ${SUBJECT_PRESETS.map((x) => x.id).join(', ')}.`);
  p.presetId = id;
  const { cinematic, cameraMode, ...rest } = pr.options;
  p.options = { ...p.options, ...rest, ...(cameraMode ? { cameraMode } : {}), ...(cinematic ? { cinematic: { orbit: false, reveal: false, topDown: false, pushIn: false, pullOut: false, truck: false, crane: false, arc: false, ...cinematic } } : {}) };
  if (pr.facades) {
    const sides = planner.outlineSides(p);
    if (sides.length) p.options.facadeEdges = [...sides].sort((a, b) => b.length - a.length).slice(0, pr.facades).map((x) => x.i);
  }
  if (pr.area) p.area = { ...(p.area ?? {}), ...pr.area };
  if (pr.corridor) p.corridor = { ...(p.corridor ?? {}), ...pr.corridor };
}

export function setVideoShots(p: Project, shots: CineRecipe[] | 'none') {
  const all = { orbit: false, reveal: false, topDown: false, pushIn: false, pullOut: false, truck: false, crane: false, arc: false };
  p.options.cinematic = { ...all, ...(shots === 'none' ? {} : Object.fromEntries(shots.map((s) => [s, true]))) };
}

function shapeXY(p: Project) {
  const fr = frameOf(p);
  if ((p.kind ?? 'subject') === 'subject') return (p.subject?.polyLL ?? [p.origin!]).map((q) => fr.toXY(q));
  return (p.shapeLL ?? [p.origin!]).map((q) => fr.toXY(q));
}

async function conditionsFromForecast(p: Project, flags: RunFlags, given: { temp: boolean; wind: boolean }, say: Say): Promise<string> {
  if (!flags.useForecast && flags.sky !== 'forecast') return '';
  try {
    say('Loading the forecast…');
    const f = await forecast(p.origin!);
    session.hours = f.hours;
    session.forecast = f.days;
    const rows = f.hours.filter((h) => h.time.startsWith(p.date) && +h.time.slice(11, 13) >= 10 && +h.time.slice(11, 13) <= 18);
    if (!rows.length) return `The 14-day forecast does not reach ${p.date}; temperature and wind are not set, so batteries use the calm, warm-day time.`;
    if (!given.temp) p.tempC = Math.round(Math.min(...rows.map((r) => r.temp)));
    if (!given.wind) { p.windKmh = Math.round(Math.max(...rows.map((r) => r.wind80))); p.windDir = meanBearing(rows.map((r) => r.dir80).filter((d): d is number => d != null)); }
    if (flags.sky === 'forecast') {
      const mid = rows.filter((r) => +r.time.slice(11, 13) >= 11 && +r.time.slice(11, 13) <= 15);
      const cloud = (mid.length ? mid : rows).reduce((a, r) => a + r.cloud, 0) / (mid.length || rows.length);
      p.sunny = cloud < 60;
    }
    const day = f.days.find((d) => d.date === p.date);
    return `Forecast for ${p.date}: coldest ${p.tempC ?? '—'} °C, wind at 80 m up to ${p.windKmh ?? '—'} km/h${p.windDir != null ? ` from ${p.windDir}°` : ''}, ${p.sunny ? 'mostly clear' : 'mostly cloudy'}${day ? `; splat day verdict: ${day.splat.verdict} (${day.splat.reason})` : ''}.`;
  } catch (e) {
    return `Forecast not loaded (${(e as Error).message}); planned without wind and temperature.`;
  }
}

export async function runPlan(p: Project, flags: RunFlags, given: { temp: boolean; wind: boolean }, say: Say): Promise<RunResult> {
  const w = workFor(p.id);
  const kind = p.kind ?? 'subject';
  const forecastNote = await conditionsFromForecast(p, flags, given, say);

  // Take-off
  let pick: TakeoffPick | null = null;
  if (!p.takeoff) {
    say('Looking for open ground to take off from…');
    const { feats } = await planner.loadAreaSafe(p);
    const fr = frameOf(p);
    const shape = shapeXY(p);
    const c = centroid(shape);
    const lid = settings.lidarAuto ? (await planner.lidarFor(p, fr.toLL(c), 400)).model : null;
    pick = suggestTakeoff(fr, shape, feats, lid, { allowInside: kind === 'area' });
    p.takeoff = { pos: pick.pos, ground: null, name: pick.name };
    w.takeoffAuto = true;
  }

  say('Planning the flights…');
  let { plan, obstacles } = await planner.makePlan(p);
  const total = (pl: Plan) => pl.missions.reduce((a, m) => a + missionTiming(m, { takeoff: pl.takeoff.pos, rthHeight: pl.options.rthHeight }).duration, 0) / 60 + 4 * Math.max(0, pl.missions.length - 1);

  let bestReason = '';
  if (flags.bestStart) {
    const best = planner.suggestStart(p, total(plan));
    const t = hhmm(best.time);
    bestReason = best.reason;
    if (t !== p.startTime) { p.startTime = t; ({ plan, obstacles } = await planner.makePlan(p)); }
  }

  const fixes: string[] = [];
  if (flags.autoFix) {
    for (let round = 0; round < 3; round++) {
      const todo = plan.warnings.filter((x) => x.level === 'danger' && x.action);
      if (!todo.length) break;
      const done = new Set<string>();
      for (const x of todo) {
        const key = x.action!.kind === 'raise' ? baseId(x.action!.mission) : String(x.action!.key);
        if (done.has(key)) continue;
        done.add(key);
        const r = applyFix(p, x);
        if (r) fixes.push(r);
      }
      say(`Applying ${done.size} fix(es) and planning again…`);
      ({ plan, obstacles } = await planner.makePlan(p));
    }
  }

  let coverageBefore: RunResult['coverageBefore'] = null;
  w.coverage = null;
  if (kind === 'subject' && flags.coverage) {
    say('Checking splat coverage…');
    let st = await planner.runCoverage(p, plan, obstacles, [], undefined, say);
    coverageBefore = { good: st.result.good, thin: st.result.thin, none: st.result.none };
    if (flags.fillGaps && st.result.zones.length && st.result.good < 0.995) {
      const r = planner.fillGaps(plan, obstacles, st);
      if (r) {
        plan = { ...plan, missions: [...plan.missions.filter((m) => !/^G\d*$/.test(m.id)), ...r.missions], warnings: [...plan.warnings.filter((x) => !/^G\d*$/.test(x.mission ?? '')), ...r.warnings] };
        say('Checking coverage again with the gap-fill flight…');
        st = await planner.runCoverage(p, plan, obstacles, [], undefined, say);
      }
    }
    w.coverage = { ...st, planCreated: plan.createdAt };
  }

  let verdict: FlightVerdict | null = null;
  if (session.hours?.length) {
    const end = new Date(planner.startDate(p).getTime() + total(plan) * 60_000);
    verdict = flightVerdict(rowsBetween(session.hours, p.date, p.startTime ?? '11:00', hhmm(end)));
  }

  w.plan = plan;
  w.obstacles = obstacles;
  const inboxFile = saveProject(p);
  return { plan, takeoff: pick, bestReason, fixes, verdict, forecastNote, coverageBefore, inboxFile };
}

/** Sun times for the project's day (for summaries and the weather tool). */
export function sunDay(at: LatLon, date: string) {
  return lightDay(new Date(`${date}T12:00:00`), at.lat, at.lon);
}
