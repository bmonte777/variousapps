/**
 * Area and corridor planning — for sites that are not one building: villages, ruins fields,
 * coastline, bridges, walls. Heights follow the terrain when a TerrainGrid is given.
 */
import { CAMERA_NOTES, MAVIC4PRO } from './drone';
import { bearing, centroid } from './geo';
import { areaPattern, corridor, type AreaPattern } from './patterns2';
import { testSquare } from './patterns';
import { batteryBudget, splitMission } from './split';
import { clearanceWarnings } from './clearance';
import { aglWarnings, type TerrainGrid } from './terrain';
import { DEFAULT_OPTIONS } from './autoplan';
import type { LatLon, Mission, Obstacle, Plan, PlanOptions, TakeOff, Warning, Waypoint, XY } from './types';

export interface AreaInput {
  origin: LatLon;
  name: string;
  /** Area polygon (area mode) or the centre line (corridor mode), local metres. */
  shape: XY[];
  /** Ground height used when no terrain grid is given. */
  ground: number;
  takeoff: TakeOff;
  obstacles: Obstacle[];
  terrain?: TerrainGrid | null;
  options?: Omit<Partial<PlanOptions>, 'cinematic'>;
  sunny?: boolean;
}

export interface AreaOptions { pattern: AreaPattern; agl: number; overlapFront: number; overlapSide: number; obliquePitch: number; direction?: number | null }
export interface CorridorOptions { width: number; agl: number; oblique: boolean; obliquePitch: number; overlapFront: number; overlapSide: number }

export const DEFAULT_AREA: AreaOptions = { pattern: 'crosshatch', agl: 60, overlapFront: 0.8, overlapSide: 0.7, obliquePitch: -45, direction: null };
export const DEFAULT_CORRIDOR: CorridorOptions = { width: 40, agl: 60, oblique: true, obliquePitch: -45, overlapFront: 0.8, overlapSide: 0.7 };

function finish(inp: AreaInput, opt: PlanOptions, mission: Mission, extraWarnings: Warning[]): Plan {
  const { takeoff } = inp;
  const warnings: Warning[] = [...extraWarnings];
  const budget = batteryBudget(opt.batteryMinutes, opt.tempC, opt.windKmh);
  if (budget.reason) warnings.push({ level: 'info', message: budget.reason });
  const missions: Mission[] = [];
  if (opt.test) {
    const C = centroid(inp.shape);
    const sq = testSquare(takeoff.pos, C, 30, 8);
    missions.push({ id: 'T0', name: 'Loading test — 4 waypoints over the take-off point', kind: 'photo', speed: 3, finish: 'noAction', camera: 'wide', wps: sq, cameraNote: CAMERA_NOTES.test, fileName: 'T0_Loading-test_4wp.kmz' });
  }
  const capped = mission.wps.map((w) => ({ ...w, h: Math.min(opt.maxHeight, w.h + (opt.extraHeight[mission.id] ?? 0)) }));
  if (mission.wps.some((w) => w.h > opt.maxHeight)) warnings.push({ level: 'caution', message: `Some points were capped at the ${opt.maxHeight} m ceiling (the ground drops away from the take-off point).` });
  missions.push(...splitMission({ ...mission, wps: capped }, opt.maxWaypoints, budget.minutes, { takeoff: takeoff.pos, rthHeight: opt.rthHeight }));
  warnings.push(...clearanceWarnings(missions, inp.obstacles, takeoff, opt));
  if (inp.terrain) warnings.push(...aglWarnings(missions, inp.terrain, takeoff, opt.minAgl));
  const flights = missions.filter((m) => m.id !== 'T0').length;
  if (flights > 1) warnings.push({ level: 'info', message: `${flights} flights of up to ${budget.minutes} minutes each. Fly them in order; the light should stay the same.` });
  return {
    origin: inp.origin, centre: centroid(inp.shape), takeoff, heightOffset: 0, missions, warnings, options: opt, createdAt: new Date().toISOString(),
    subject: { name: inp.name, poly: inp.shape, ground: inp.ground, wallHeight: 0, topHeight: 0 },
  };
}

const heightFn = (inp: AreaInput) => (p: XY, agl: number) => agl + (inp.terrain ? inp.terrain.at(p) : inp.ground) - inp.takeoff.ground;

export function planArea(inp: AreaInput, a: Partial<AreaOptions> = {}): Plan {
  const ao = { ...DEFAULT_AREA, ...a };
  const opt: PlanOptions = { ...DEFAULT_OPTIONS, ...inp.options, cinematic: DEFAULT_OPTIONS.cinematic };
  const passes = areaPattern(ao.pattern, {
    poly: inp.shape, h: ao.agl, direction: ao.direction ?? undefined, overlapFront: ao.overlapFront, overlapSide: ao.overlapSide, hAt: heightFn(inp), cam: MAVIC4PRO.cameras.wide,
  }, ao.obliquePitch);
  const wps: Waypoint[] = passes.flat();
  const label = { grid: 'grid', crosshatch: 'crosshatch', oblique4: 'oblique, 4 directions', oblique5: 'oblique, 4 directions + straight down' }[ao.pattern];
  const m: Mission = {
    id: 'A', name: `Area ${label} at ${ao.agl} m above ground`, kind: 'photo', speed: 5, finish: 'goHome', camera: 'wide', wps,
    cameraNote: CAMERA_NOTES.splat(inp.sunny ?? true), fileName: `A_Area-${ao.pattern}_${wps.length}wp.kmz`,
  };
  return finish(inp, opt, m, [{ level: 'info', message: `${wps.length} photos over the area (${Math.round(ao.overlapFront * 100)} % front / ${Math.round(ao.overlapSide * 100)} % side overlap).${inp.terrain ? ' Heights follow the terrain.' : ''}` }]);
}

export function planCorridor(inp: AreaInput, c: Partial<CorridorOptions> = {}): Plan {
  const co = { ...DEFAULT_CORRIDOR, ...c };
  const opt: PlanOptions = { ...DEFAULT_OPTIONS, ...inp.options, cinematic: DEFAULT_OPTIONS.cinematic };
  if (inp.shape.length < 2) throw new Error('Draw the corridor line with at least two points.');
  const passes = corridor({ line: inp.shape, width: co.width, h: co.agl, pitch: co.oblique ? co.obliquePitch : -90, overlapFront: co.overlapFront, overlapSide: co.overlapSide, hAt: heightFn(inp) });
  const wps = passes.flat();
  const len = inp.shape.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - inp.shape[i].x, p.y - inp.shape[i].y), 0);
  const m: Mission = {
    id: 'K', name: `Corridor ${Math.round(len)} m, ${co.oblique ? 'oblique both sides' : 'straight down'}, ${co.agl} m above ground`, kind: 'photo', speed: 5, finish: 'goHome', camera: 'wide', wps,
    cameraNote: CAMERA_NOTES.splat(inp.sunny ?? true), fileName: `K_Corridor_${wps.length}wp.kmz`,
  };
  void bearing;
  return finish(inp, opt, m, [{ level: 'info', message: `${passes.length} passes along ${Math.round(len)} m, ${wps.length} photos.` }]);
}
