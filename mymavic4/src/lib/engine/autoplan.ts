/**
 * Subject → missions. Sizes the splat rings from the real footprint and heights, raises any ring
 * that would pass too close to a mapped obstacle, corrects for the take-off ground height, adds
 * the optional detail ring, cinematic shots and the loading test, then splits by battery and by
 * DJI Fly's 200-waypoint limit.
 *
 * Geometry model: ring k sits at distance D_k from an aim point (half the wall height above the
 * subject centre) and elevation angle e_k:  radius = D cos e,  height = aimH + D sin e.
 * With the Alter do Chão castle (≈25 m radius, 12 m walls) this reproduces the hand-made plan.
 */
import { CAMERA_NOTES, MAVIC4PRO } from './drone';
import { bearing, centroid, dist, LocalFrame, norm360, polar, radiusFrom } from './geo';
import { cap, radial, ring, rise, testSquare } from './patterns';
import { clearanceWarnings, maxTopNearPath, maxTopNearRing } from './clearance';
import { distanceForGsd, missionStats, fmtGsd, fmtMB, CAMERA_MODES, FORMAT_LABEL } from './camera';
import { missionTiming } from './timing';
import { batteryBudget, splitMission } from './split';
import { facadeScan, pushIn, pullOut, truck, crane, arc, type RecipeCtx } from './patterns2';
import { aglWarnings, type TerrainGrid } from './terrain';
import type { LatLon, Mission, Obstacle, Plan, PlanOptions, Subject, TakeOff, Warning, Waypoint, XY } from './types';

export const DEFAULT_OPTIONS: PlanOptions = {
  detail: 'high',
  splat: true,
  courtyardRing: true,
  teleDetail: true,
  cinematic: { orbit: true, reveal: true, topDown: true, pushIn: false, pullOut: false, truck: false, crane: false, arc: false, revealBearing: null },
  facadeEdges: [],
  facadeStandoff: 0,
  extraHeight: {},
  minAgl: 10,
  tempC: null,
  windKmh: null,
  test: true,
  minClearance: 10,
  minLateral: 10,
  maxHeight: 120,
  rthHeight: 60,
  batteryMinutes: 26,
  maxWaypoints: MAVIC4PRO.maxWaypoints,
  mergeSplat: true,
  photoSpeed: 4,
  cameraMode: 'wide25', photoFormat: 'jpg', shutter: 1 / 1000, targetGsdMm: null, packFlights: false,
};

const PRESETS: Record<PlanOptions['detail'], { elev: number[]; counts: number[]; cap: number }> = {
  quick: { elev: [30, 55], counts: [24, 18], cap: 0 },
  standard: { elev: [25, 40, 60], counts: [36, 30, 24], cap: 4 },
  high: { elev: [25, 33, 49, 68], counts: [36, 36, 30, 24], cap: 6 },
  maximum: { elev: [15, 25, 33, 49, 68], counts: [36, 36, 36, 30, 24], cap: 6 },
};

export interface AutoPlanInput {
  origin: LatLon;
  subject: Subject;
  takeoff: TakeOff;
  /** Surroundings (the subject itself excluded; its tall parts come from subject.tallParts). */
  obstacles: Obstacle[];
  options?: Omit<Partial<PlanOptions>, 'cinematic'> & { cinematic?: Partial<PlanOptions['cinematic']> };
  /** Override the camera target (default: footprint centroid). */
  centre?: XY;
  /** Compass bearing from the subject that puts the golden-hour sun behind the camera. */
  sunBehindBearing?: number | null;
  sunny?: boolean;
  /** Ground heights around the site for the height-above-ground check. */
  terrain?: TerrainGrid | null;
}

const r1 = (v: number) => Math.round(v);
const deg = (r: number) => (r * 180) / Math.PI;
const rad = (d: number) => (d * Math.PI) / 180;

export function autoPlan(inp: AutoPlanInput): Plan {
  const opt: PlanOptions = { ...DEFAULT_OPTIONS, ...inp.options, cinematic: { ...DEFAULT_OPTIONS.cinematic, ...(inp.options?.cinematic ?? {}) } };
  const { subject, takeoff } = inp;
  const frame = new LocalFrame(inp.origin);
  const C = inp.centre ?? centroid(subject.poly);
  const Rs = Math.max(5, radiusFrom(C, subject.poly));
  const aimH = subject.wallHeight * 0.5;
  const offset = subject.ground - takeoff.ground; // add to subject-relative heights
  const all = [...inp.obstacles, ...(subject.tallParts ?? [])];
  const warnings: Warning[] = [];
  const start = norm360(bearing(C, takeoff.pos));
  const tk = (hs: number) => r1(hs + offset); // subject-relative → take-off-relative
  const ceilingHs = opt.maxHeight - offset;
  const budget = batteryBudget(opt.batteryMinutes, opt.tempC, opt.windKmh);
  if (budget.reason) warnings.push({ level: 'info', message: budget.reason });
  const tp = { takeoff: takeoff.pos, rthHeight: opt.rthHeight };
  const addSplit = (m: Mission) => missions.push(...splitMission(m, opt.maxWaypoints, budget.minutes, tp));

  /** Lowest subject-relative height that keeps minClearance over obstacles near a circle. */
  // Full clearance within minLateral; half clearance out to twice that (matches the caution rule).
  const reqRing = (c: XY, r: number) => {
    const near = maxTopNearRing(c, r, opt.minLateral, all, takeoff);
    const wide = maxTopNearRing(c, r, opt.minLateral * 2, all, takeoff);
    return Math.max(near.obstacle ? near.top - offset + opt.minClearance : -Infinity, wide.obstacle ? wide.top - offset + opt.minClearance / 2 : -Infinity);
  };
  const reqPath = (path: XY[]) => {
    const near = maxTopNearPath(path, opt.minLateral, all, takeoff);
    const wide = maxTopNearPath(path, opt.minLateral * 2, all, takeoff);
    return Math.max(Number.isFinite(near) ? near - offset + opt.minClearance : -Infinity, Number.isFinite(wide) ? wide - offset + opt.minClearance / 2 : -Infinity);
  };
  const pitchFor = (hs: number, r: number, bias: number) => -Math.min(90, r1(deg(Math.atan2(hs - aimH, Math.max(1, r))) + bias));
  const clampCeiling = (hs: number, label: string) => {
    if (hs > ceilingHs) {
      warnings.push({ level: 'caution', message: `${label} wanted ${tk(hs)} m but the ceiling is ${opt.maxHeight} m — capped.`, fix: 'Lower the detail level or raise the ceiling setting.' });
      return ceilingHs;
    }
    return hs;
  };

  const missions: Mission[] = [];
  const minRadius = Rs + opt.minLateral;

  // ---------------- Splat rings ----------------
  if (opt.splat) {
    const pre = PRESETS[opt.detail];
    let D0 = Math.max(30, Rs * 1.4 + 15);
    if (opt.targetGsdMm) {
      const want = distanceForGsd(opt.cameraMode, opt.targetGsdMm);
      // D is measured from the subject's middle; the walls are Rs closer.
      const D = want + Rs * 0.8;
      if (D < minRadius + 3) warnings.push({ level: 'caution', message: `${fmtGsd(opt.targetGsdMm)} would need the drone ${want.toFixed(0)} m from the walls — closer than the safe distance. Using the closest safe ring; pick the 70 mm mode for finer detail.` });
      D0 = Math.max(minRadius + 3, D);
    }
    const n = pre.elev.length;
    const groups: Waypoint[][] = [];
    let lastHs = 0;
    pre.elev.forEach((e, k) => {
      const D = D0 * (1 + (n > 1 ? (0.5 * k) / (n - 1) : 0));
      let r = D * Math.cos(rad(e));
      let hs = aimH + D * Math.sin(rad(e));
      if (hs < subject.topHeight + opt.minClearance) r = Math.max(r, minRadius);
      const req = reqRing(C, r);
      if (req > hs) {
        if (e <= 15) { warnings.push({ level: 'info', message: `Skipped the extra-low ring: nearby obstacles need ${tk(req)} m there.` }); return; }
        hs = req;
      }
      hs = clampCeiling(Math.max(hs, lastHs + 4), `Ring ${groups.length + 1}`);
      lastHs = hs;
      const eAct = deg(Math.atan2(hs - aimH, r));
      const fp = 2 * Math.hypot(r, hs - aimH) * Math.tan(rad(MAVIC4PRO.cameras.wide.hfov / 2));
      const count = Math.max(pre.counts[k], Math.ceil((2 * Math.PI * r) / (0.35 * fp)));
      groups.push(ring({ tag: `R${groups.length + 1}`, centre: C, radius: r, h: tk(hs), pitch: pitchFor(hs, r, eAct < 40 ? 6 : 1), count, start, clockwise: groups.length % 2 === 0 }));
    });
    if (pre.cap > 0 || opt.detail === 'quick') {
      let hs = Math.max(lastHs + 10, subject.topHeight + opt.minClearance + 10);
      const rc = Math.min(25, Math.max(8, 0.6 * Rs));
      hs = Math.max(hs, reqRing(C, rc));
      hs = clampCeiling(hs, 'Top cap');
      groups.push(pre.cap > 0 ? cap('Cap', C, rc, tk(hs), -75, pre.cap, start) : [{ x: C.x, y: C.y, h: tk(hs), pitch: -90, head: 0, tag: 'Cap', act: 'photo' }]);
    }
    if (opt.courtyardRing && subject.courtyard) {
      const cc = subject.courtyard.centre;
      const r = Math.min(10, Math.max(4, subject.courtyard.radius * 0.4));
      let hs = Math.max(subject.wallHeight + 28, reqRing(cc, r));
      hs = clampCeiling(hs, 'Courtyard ring');
      groups.push(ring({ tag: 'In', centre: cc, radius: r, h: tk(hs), pitch: -55, count: 12, start, clockwise: true, poi: cc }));
    }
    // One mission if it fits; otherwise split between ring groups.
    const mk = (id: string, wps: Waypoint[], name: string): Mission => ({
      id, name, kind: 'photo', speed: opt.photoSpeed, finish: 'goHome', camera: CAMERA_MODES[opt.cameraMode].camera, cameraMode: opt.cameraMode, wps,
      cameraNote: CAMERA_NOTES.splat(inp.sunny ?? true), fileName: `${id}_Splat-${name.replace(/[^A-Za-z0-9]+/g, '-')}_${wps.length}wp.kmz`,
    });
    const fits = (wps: Waypoint[]) =>
      wps.length <= opt.maxWaypoints && missionTiming(mk('x', wps, 'x'), tp).duration <= budget.minutes * 60;
    const allWps = groups.flat();
    if (opt.mergeSplat && fits(allWps)) {
      missions.push({ ...mk('S', allWps, 'all-rings'), name: 'Splat — all rings, top cap' + (opt.courtyardRing && subject.courtyard ? ' and courtyard' : '') });
    } else {
      let cur: Waypoint[] = [];
      const parts: Waypoint[][] = [];
      for (const g0 of groups) {
        if (cur.length && !fits([...cur, ...g0])) { parts.push(cur); cur = []; }
        cur = [...cur, ...g0];
      }
      if (cur.length) parts.push(cur);
      parts.forEach((p, i) => {
        const tags = [...new Set(p.map((w) => w.tag))].join('-');
        missions.push({ ...mk(`S${i + 1}`, p, tags), name: `Splat ${i + 1} of ${parts.length} — ${tags}` });
      });
    }
  }

  // ---------------- 70 mm detail ring ----------------
  if (opt.teleDetail) {
    const r = Math.max(minRadius + 10, Rs + 45);
    let hs = aimH + r * Math.tan(rad(32));
    hs = clampCeiling(Math.max(hs, reqRing(C, r)), 'Detail ring');
    const cam = MAVIC4PRO.cameras.medium;
    const D = Math.hypot(r, hs - aimH);
    const fp = 2 * D * Math.tan(rad(cam.hfov / 2));
    const count = Math.min(90, Math.max(24, Math.ceil((2 * Math.PI * r) / (0.18 * fp))));
    const wps = ring({ tag: 'R5', centre: C, radius: r, h: tk(hs), pitch: pitchFor(hs, r, 3), count, start, clockwise: true });
    addSplit({ id: 'D', name: 'Detail ring — 70 mm camera', kind: 'photo', speed: opt.photoSpeed, finish: 'goHome', camera: 'medium', wps, cameraNote: CAMERA_NOTES.tele, fileName: `D_Detail-70mm_${wps.length}wp.kmz` });
  }

  // ---------------- Façade scans ----------------
  if (opt.facadeEdges.length) {
    const n = subject.poly.length;
    const standoff = opt.facadeStandoff > 0 ? opt.facadeStandoff : Math.min(30, Math.max(12, subject.wallHeight * 0.8));
    const wps: Waypoint[] = [];
    for (const i of [...new Set(opt.facadeEdges)].filter((i) => i >= 0 && i < n)) {
      const a = subject.poly[i], b = subject.poly[(i + 1) % n];
      if (Math.hypot(b.x - a.x, b.y - a.y) < 4) continue;
      wps.push(...facadeScan({ a, b, inside: C, standoff, hLow: tk(Math.max(4, subject.wallHeight * 0.2)), hHigh: tk(subject.wallHeight + 2), tag: `F${i + 1}` }));
    }
    if (wps.length >= 2) addSplit({ id: 'F', name: `Façade scan — ${new Set(wps.map((w) => w.tag)).size} side(s), ${standoff.toFixed(0)} m out`, kind: 'photo', speed: 3, finish: 'goHome', camera: 'wide', wps, cameraNote: CAMERA_NOTES.splat(inp.sunny ?? true), fileName: `F_Facade_${wps.length}wp.kmz` });
  }

  // ---------------- Cinematic ----------------
  if (opt.cinematic.reveal) {
    const b = opt.cinematic.revealBearing ?? inp.sunBehindBearing ?? norm360(start + 45);
    const rs = [Rs + 115, Rs + 70, Rs + 30];
    const path = rs.map((r) => polar(C, r, b));
    const req = reqPath([...path, takeoff.pos]);
    let h0 = Math.max(20 - offset, req);
    let h1 = Math.max(h0 + 8, req);
    let h2 = Math.max(aimH + rs[2] * Math.tan(rad(30)), h1 + 8, reqRing(C, rs[2]));
    [h0, h1, h2] = [h0, h1, h2].map((h, i) => clampCeiling(h, `Reveal stop ${i + 1}`));
    const stops = [h0, h1, h2].map((hs, i) => ({ r: rs[i], h: tk(hs), pitch: pitchFor(hs, rs[i], 0) }));
    const wps = radial('C2', C, b, stops, 'video');
    missions.push({ id: 'C2', name: `Cinematic — rising reveal from ${compass(b)}`, kind: 'video', speed: 3, finish: 'goHome', camera: 'wide', wps, cameraNote: CAMERA_NOTES.video, fileName: 'C2_Rising-reveal_video.kmz' });
  }
  if (opt.cinematic.orbit) {
    const r = Rs + 40;
    let hs = aimH + r * Math.tan(rad(17));
    hs = clampCeiling(Math.max(hs, reqRing(C, r)), 'Orbit');
    const wps = ring({ tag: 'C1', centre: C, radius: r, h: tk(hs), pitch: pitchFor(hs, r, 3), count: 24, start, clockwise: false, close: true, act: 'video' });
    missions.push({ id: 'C1', name: 'Cinematic — golden-hour orbit', kind: 'video', speed: 3.5, finish: 'goHome', camera: 'wide', wps, cameraNote: CAMERA_NOTES.video, fileName: 'C1_Golden-orbit_video.kmz' });
  }
  if (opt.cinematic.topDown) {
    const at = subject.courtyard?.centre ?? C;
    let h0 = Math.max(subject.topHeight + 12, subject.wallHeight + 30, reqRing(at, 3));
    h0 = clampCeiling(h0, 'Top-down start');
    const h1 = Math.min(ceilingHs - 3, h0 + 55);
    const wps = rise('C3', at, tk(h0), tk(h1), 0, 90);
    missions.push({ id: 'C3', name: 'Cinematic — top-down rise and spin', kind: 'video', speed: 2, finish: 'goHome', camera: 'wide', wps, cameraNote: CAMERA_NOTES.video, fileName: 'C3_Topdown-spin_video.kmz' });
  }

  // ---------------- Cinematic recipes ----------------
  const ctx: RecipeCtx = {
    C, Rs, aimH, bearing: opt.cinematic.revealBearing ?? inp.sunBehindBearing ?? norm360(start + 45), toTk: tk, ceilingHs,
    minHs: (path) => reqPath([...path, takeoff.pos]),
  };
  const recipes: [keyof PlanOptions['cinematic'], string, string, (c: RecipeCtx) => Waypoint[]][] = [
    ['pushIn', 'C4', 'push-in', pushIn], ['pullOut', 'C5', 'pull-out', pullOut], ['truck', 'C6', 'truck (side slide)', truck], ['crane', 'C7', 'crane rise', crane], ['arc', 'C8', '90° arc', arc],
  ];
  for (const [key, id, label, fn] of recipes) {
    if (!opt.cinematic[key]) continue;
    const wps = fn(ctx);
    missions.push({ id, name: `Cinematic — ${label}`, kind: 'video', speed: key === 'crane' ? 2 : 3, finish: 'goHome', camera: 'wide', wps, cameraNote: CAMERA_NOTES.video, fileName: `${id}_${label.replace(/[^A-Za-z0-9]+/g, '-')}_video.kmz` });
  }

  // ---------------- Loading test ----------------
  if (opt.test) {
    const away = bearing(C, takeoff.pos);
    const shiftP = polar({ x: 0, y: 0 }, 6, away);
    const sq = testSquare(takeoff.pos, C, 30, 8, shiftP);
    const req = reqPath([...sq, sq[0]]) + offset; // already take-off relative after adding offset back
    const h = Math.max(30, Number.isFinite(req) ? Math.ceil(req) : 30);
    missions.unshift({ id: 'T0', name: 'Loading test — 4 waypoints over the take-off point', kind: 'photo', speed: 3, finish: 'noAction', camera: 'wide', wps: sq.map((w) => ({ ...w, h })), cameraNote: CAMERA_NOTES.test, fileName: 'T0_Loading-test_4wp.kmz' });
  }

  // ---------------- One-click raises, then checks ----------------
  for (const m of missions) {
    const extra = opt.extraHeight[m.id] ?? opt.extraHeight[m.id.replace(/\d+$/, '')] ?? 0;
    if (extra) m.wps = m.wps.map((w) => ({ ...w, h: Math.min(opt.maxHeight, w.h + extra) }));
  }
  warnings.push(...clearanceWarnings(missions, all, takeoff, opt));
  if (inp.terrain) warnings.push(...aglWarnings(missions, inp.terrain, takeoff, opt.minAgl));
  const est = all.filter((o) => o.estimated).length;
  if (est) warnings.push({ level: 'info', message: `${est} of ${all.length} obstacle heights are estimates (no height in the map data). Enter real heights for tall ones you can see on site.` });
  if (Math.abs(offset) >= 2) warnings.push({ level: 'info', message: `Take-off ground is ${Math.abs(offset).toFixed(0)} m ${offset > 0 ? 'below' : 'above'} the subject base, so all heights are shifted by ${offset > 0 ? '+' : ''}${offset.toFixed(0)} m.` });

  // Detail and storage per photo flight.
  const wallDist = (w: Waypoint) => Math.hypot(Math.max(1, dist(w, C) - Rs), w.h - tk(aimH));
  let totalMB = 0;
  for (const m of missions) {
    if (m.kind !== 'photo' || m.id === 'T0') continue;
    const st = missionStats(m, opt.photoFormat, (i) => wallDist(m.wps[i]));
    totalMB += st.storageMB;
    if (st.gsdMm) warnings.push({ level: 'info', mission: m.id, message: `${m.id}: ${st.photos} photos, detail on the walls about ${fmtGsd(st.gsdMm)}, ≈ ${fmtMB(st.storageMB)}.` });
  }
  if (totalMB) warnings.push({ level: 'info', message: `All photo flights ≈ ${fmtMB(totalMB)} (${FORMAT_LABEL[opt.photoFormat]}, ${CAMERA_MODES[opt.cameraMode].label}). Start with an empty card.` });

  void frame;
  return { origin: inp.origin, subject, centre: C, takeoff, heightOffset: offset, missions, warnings, options: opt, createdAt: new Date().toISOString() };
}

export function compass(b: number): string {
  const names = ['the north', 'the north-east', 'the east', 'the south-east', 'the south', 'the south-west', 'the west', 'the north-west'];
  return names[Math.round(norm360(b) / 45) % 8];
}
