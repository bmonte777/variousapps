/**
 * Area and corridor planning — for sites that are not one building: villages, ruins fields,
 * coastline, bridges, walls. Heights follow the terrain when a TerrainGrid is given.
 */
import { CAMERA_NOTES } from './drone';
import { camFor, heightForGsd, gsdAt, flyThroughSpeed, missionStats, fmtGsd, fmtMB, type CameraMode } from './camera';
import { bearing, centroid } from './geo';
import { areaPattern, corridor, type AreaPattern } from './patterns2';
import { linePano, spotPano, DEFAULT_PANO, type PanoOptions } from './pano';
import { CAMERA_MODES } from './camera';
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

export interface CaptureOptions {
  /** Stop at every photo, or timed photos while flying straight lines. */
  capture: 'stop' | 'flythrough';
  /** Wanted detail, mm per pixel; when set it decides the height above ground. */
  targetGsdMm: number | null;
  /** Turn the lines to fly into / with the wind when it is stronger than 12 km/h. */
  windAware: boolean;
  /** Direction the wind comes FROM, degrees (forecast). */
  windFrom?: number | null;
}
export interface AreaOptions extends CaptureOptions { pattern: AreaPattern; agl: number; overlapFront: number; overlapSide: number; obliquePitch: number; direction?: number | null }
export interface CorridorOptions extends CaptureOptions { width: number; agl: number; oblique: boolean; obliquePitch: number; overlapFront: number; overlapSide: number }

const CAPTURE: CaptureOptions = { capture: 'stop', targetGsdMm: null, windAware: true, windFrom: null };
export const DEFAULT_AREA: AreaOptions = { ...CAPTURE, pattern: 'crosshatch', agl: 60, overlapFront: 0.8, overlapSide: 0.7, obliquePitch: -45, direction: null };
export const DEFAULT_CORRIDOR: CorridorOptions = { ...CAPTURE, width: 40, agl: 60, oblique: true, obliquePitch: -45, overlapFront: 0.8, overlapSide: 0.7 };

/** Main pitch of a pattern (for the detail / height sums). */
const mainPitch = (p: AreaPattern, oblique: number) => (p === 'crosshatch' ? -60 : p === 'oblique4' ? oblique : -90);

/** Camera mode, target detail → height, fly-through speed, and readouts for an area/corridor mission. */
function applyCapture(m: Mission, co: CaptureOptions, opt: PlanOptions, pitch: number, agl: number, notes: Warning[]): Mission {
  const mode: CameraMode = opt.cameraMode;
  const slant = agl / Math.sin(((Math.max(20, Math.abs(pitch))) * Math.PI) / 180);
  const gsd = gsdAt(mode, slant);
  const out: Mission = { ...m, cameraMode: mode };
  // Typical photo spacing along a pass.
  const gaps: number[] = [];
  for (let i = 1; i < m.wps.length; i++) if (m.wps[i].tag === m.wps[i - 1].tag) gaps.push(Math.hypot(m.wps[i].x - m.wps[i - 1].x, m.wps[i].y - m.wps[i - 1].y));
  gaps.sort((a, b) => a - b);
  const spacing = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 10;
  if (co.capture === 'flythrough') {
    const f = flyThroughSpeed(spacing, mode, opt.photoFormat, gsd, opt.shutter);
    if (f.ok) { out.capture = 'flythrough'; out.speed = f.speed; notes.push({ level: 'info', message: f.reason }); }
    else notes.push({ level: 'caution', message: f.reason });
  }
  const st = missionStats(out, opt.photoFormat);
  notes.push({ level: 'info', message: `Detail about ${fmtGsd(gsd)} · photos every ${spacing.toFixed(1)} m · ${st.photos} photos ≈ ${fmtMB(st.storageMB)} on the card.` });
  return out;
}

function lineDirection(co: CaptureOptions, opt: PlanOptions, fallback: number | undefined, notes: Warning[]): number | undefined {
  if (co.windAware && co.windFrom != null && (opt.windKmh ?? 0) >= 12) {
    notes.push({ level: 'info', message: `Lines turned to run with the wind (from ${Math.round(co.windFrom)}°), so the drone flies straight into it or with it — no crabbing.` });
    return co.windFrom;
  }
  return fallback;
}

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
  const notes: Warning[] = [];
  const pitch = mainPitch(ao.pattern, ao.obliquePitch);
  let agl = ao.agl;
  if (ao.targetGsdMm) {
    agl = Math.round(heightForGsd(opt.cameraMode, ao.targetGsdMm, pitch));
    if (agl < opt.minAgl + 10) notes.push({ level: 'caution', message: `${fmtGsd(ao.targetGsdMm)} needs only ${agl} m above ground — raised to ${opt.minAgl + 10} m. Use a tele mode for finer detail.` });
    agl = Math.min(120, Math.max(opt.minAgl + 10, agl));
  }
  const direction = lineDirection(ao, opt, ao.direction ?? undefined, notes);
  const passes = areaPattern(ao.pattern, {
    poly: inp.shape, h: agl, direction, overlapFront: ao.overlapFront, overlapSide: ao.overlapSide, hAt: heightFn(inp), cam: camFor(opt.cameraMode),
  }, ao.obliquePitch);
  const wps: Waypoint[] = passes.flat();
  const label = { grid: 'grid', crosshatch: 'crosshatch', oblique4: 'oblique, 4 directions', oblique5: 'oblique, 4 directions + straight down', spiral: 'spiral', spiral3d: 'spiral 3D (straight down + 4 angled spirals)' }[ao.pattern];
  let m: Mission = {
    id: 'A', name: `Area ${label} at ${agl} m above ground`, kind: 'photo', speed: 5, finish: 'goHome', camera: camFor(opt.cameraMode).id, wps,
    cameraNote: CAMERA_NOTES.splat(inp.sunny ?? true), fileName: `A_Area-${ao.pattern}_${wps.length}wp.kmz`,
  };
  m = applyCapture(m, ao, opt, pitch, agl, notes);
  return finish(inp, opt, m, [{ level: 'info', message: `${wps.length} photo points over the area (${Math.round(ao.overlapFront * 100)} % front / ${Math.round(ao.overlapSide * 100)} % side overlap).${inp.terrain ? ' Heights follow the terrain.' : ''}` }, ...notes]);
}

export function planCorridor(inp: AreaInput, c: Partial<CorridorOptions> = {}): Plan {
  const co = { ...DEFAULT_CORRIDOR, ...c };
  const opt: PlanOptions = { ...DEFAULT_OPTIONS, ...inp.options, cinematic: DEFAULT_OPTIONS.cinematic };
  if (inp.shape.length < 2) throw new Error('Draw the corridor line with at least two points.');
  const notes: Warning[] = [];
  const pitch = co.oblique ? co.obliquePitch : -90;
  let agl = co.agl;
  if (co.targetGsdMm) agl = Math.min(120, Math.max(opt.minAgl + 10, Math.round(heightForGsd(opt.cameraMode, co.targetGsdMm, pitch))));
  const passes = corridor({ line: inp.shape, width: co.width, h: agl, pitch, overlapFront: co.overlapFront, overlapSide: co.overlapSide, hAt: heightFn(inp), cam: camFor(opt.cameraMode) });
  const wps = passes.flat();
  const len = inp.shape.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - inp.shape[i].x, p.y - inp.shape[i].y), 0);
  let m: Mission = {
    id: 'K', name: `Corridor ${Math.round(len)} m, ${co.oblique ? 'oblique both sides' : 'straight down'}, ${agl} m above ground`, kind: 'photo', speed: 5, finish: 'goHome', camera: camFor(opt.cameraMode).id, wps,
    cameraNote: CAMERA_NOTES.splat(inp.sunny ?? true), fileName: `K_Corridor_${wps.length}wp.kmz`,
  };
  void bearing;
  m = applyCapture(m, co, opt, pitch, agl, notes);
  return finish(inp, opt, m, [{ level: 'info', message: `${passes.length} passes along ${Math.round(len)} m, ${wps.length} photo points.` }, ...notes]);
}

/** Super-resolution panorama (mission P): a line you draw (2 points) or one spot (1 point). */
export function planPano(inp: AreaInput, po: Partial<PanoOptions> = {}): Plan {
  const o = { ...DEFAULT_PANO, ...po };
  const opt: PlanOptions = { ...DEFAULT_OPTIONS, ...inp.options, cinematic: DEFAULT_OPTIONS.cinematic };
  if (!inp.shape.length) throw new Error('Click the panorama point (spot) or draw its line (two points).');
  const kind = o.kind === 'line' && inp.shape.length >= 2 ? 'line' : 'spot';
  const r = kind === 'line' ? linePano(inp.shape[0], inp.shape[inp.shape.length - 1], o, heightFn(inp)) : spotPano(inp.shape[0], o, heightFn(inp));
  const cm = CAMERA_MODES[o.mode];
  const mp = Math.round((r.widthPx * r.heightPx) / 1e6);
  const m: Mission = {
    id: 'P', name: `Panorama — ${kind === 'line' ? 'line' : 'spot'}, ${cm.label}, ${r.columns}×${r.rows.length}`, kind: 'photo', speed: 3, finish: 'goHome',
    camera: cm.camera, cameraMode: o.mode, wps: r.wps,
    cameraNote: `${cm.label}, RAW + JPEG, manual exposure fixed for all photos.`, fileName: `P_Panorama-${kind}_${r.photos}photos.kmz`,
  };
  const notes: Warning[] = r.notes.map((n) => ({ level: 'info' as const, message: n }));
  notes.push({ level: 'info', message: `Finished picture about ${(r.widthPx / 1000).toFixed(0)}k × ${(r.heightPx / 1000).toFixed(0)}k pixels (${mp >= 1000 ? `${(mp / 1000).toFixed(1)} gigapixels` : `${mp} MP`}). Rows at ${r.rows.join('°, ')}°.` });
  return finish(inp, opt, m, notes);
}
