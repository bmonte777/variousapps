import { describe, it, expect } from 'vitest';
import {
  LocalFrame, gsdAt, distanceForGsd, heightForGsd, flyThroughSpeed, missionStats, camFor, interval,
  planArea, planCorridor, planPano, panoRows, linePano, spotPano, DEFAULT_PANO, buildWpml, missionTiming,
  areaPattern, spiralPass, inside, parseKml, kmlText, SUBJECT_PRESETS, packMissions, flightVerdict, meanBearing,
  bestStart, hotspotLimit, shadowLength, advise, sceneEv, laplacianVariance, softPhotos, webodmPresets, processingText, jobType,
  matchPhotos, reflyMission, MAVIC4PRO, type HourRow, type Mission, type XY,
} from '../src/lib/engine';

const origin = { lat: 39.199025, lon: -7.65836 };
const frame = new LocalFrame(origin);
const square = (s: number): XY[] => [{ x: -s, y: -s }, { x: s, y: -s }, { x: s, y: s }, { x: -s, y: s }];
const base = { origin, name: 'Test', ground: 300, takeoff: { pos: { x: -150, y: -150 }, ground: 300 }, obstacles: [] };

describe('camera sums', () => {
  it('detail, distance and height are consistent', () => {
    const g = gsdAt('wide25', 100);
    expect(g).toBeGreaterThan(20); expect(g).toBeLessThan(40); // ~2.8 cm/px at 100 m with 25 MP
    expect(distanceForGsd('wide25', g)).toBeCloseTo(100, 3);
    expect(gsdAt('wide100', 100)).toBeCloseTo(g / 2, 3);
    expect(heightForGsd('wide25', g, -90)).toBeCloseTo(100, 3);
    expect(heightForGsd('wide25', g, -30)).toBeCloseTo(50, 3);
    expect(camFor('tele50').hfov).toBeLessThan(15);
    expect(interval('wide100', 'jpg+raw')).toBe(5);
  });
  it('fly-through speed is capped by the interval and by blur, and refuses below 1 m/s', () => {
    const f = flyThroughSpeed(10, 'wide25', 'jpg', 25, 1 / 1000);
    expect(f.ok).toBe(true); expect(f.speed).toBeLessThanOrEqual(12);
    const slow = flyThroughSpeed(3, 'wide100', 'jpg+raw', 15, 1 / 1000);
    expect(slow.ok).toBe(false);
    const blur = flyThroughSpeed(30, 'wide25', 'jpg', 5, 1 / 500);
    expect(blur.limit).toBe('blur');
  });
});

describe('area and corridor capture', () => {
  it('target detail sets the height, and fly-through writes passing turns without hovers', () => {
    const plan = planArea({ ...base, shape: square(80) }, { pattern: 'grid', targetGsdMm: 25, capture: 'flythrough' });
    const a = plan.missions.find((m) => m.id.startsWith('A'))!;
    expect(a.capture).toBe('flythrough');
    expect(a.speed).toBeGreaterThan(1);
    expect(a.name).toContain(`at ${Math.round(heightForGsd('wide25', 25, -90))} m`);
    const xml = buildWpml(a, frame, missionTiming(a, { takeoff: base.takeoff.pos, rthHeight: 60 })).waylines;
    expect(xml).toContain('toPointAndPassWithContinuityCurvature');
    const hovers = (xml.match(/<wpml:actionActuatorFunc>hover</g) ?? []).length;
    expect(hovers).toBe(0);
    expect(plan.warnings.some((w) => /Detail about/.test(w.message))).toBe(true);
    const stop = planArea({ ...base, shape: square(80) }, { pattern: 'grid', targetGsdMm: 25, capture: 'stop' }).missions.find((m) => m.id.startsWith('A'))!;
    expect(missionTiming(stop, { takeoff: base.takeoff.pos, rthHeight: 60 }).duration).toBeGreaterThan(missionTiming(a, { takeoff: base.takeoff.pos, rthHeight: 60 }).duration * 1.5);
  });
  it('turns grid lines along the wind when it is windy', () => {
    const plan = planArea({ ...base, shape: square(80), options: { windKmh: 25 } }, { pattern: 'grid', windFrom: 0, windAware: true });
    const a = plan.missions.find((m) => m.id.startsWith('A'))!;
    const w = a.wps;
    expect(Math.abs(w[1].x - w[0].x)).toBeLessThan(1); // lines run north–south
    expect(plan.warnings.some((x) => /with the wind/.test(x.message))).toBe(true);
  });
  it('spirals stay inside the area and spiral 3D adds four angled passes', () => {
    const poly = square(70);
    const sp = spiralPass({ poly, h: 60, overlapFront: 0.8, overlapSide: 0.7 });
    expect(sp.length).toBeGreaterThan(30);
    const fp = 30; // slack: points may sit up to half a line spacing outside
    expect(sp.every((p) => inside(p, square(70 + fp)))).toBe(true);
    const s3 = areaPattern('spiral3d', { poly, h: 60 }, -45);
    expect(s3.length).toBe(5);
    expect(s3[1][0].pitch).toBe(-45);
  });
  it('corridor accepts the camera mode and capture style', () => {
    const plan = planCorridor({ ...base, shape: [{ x: -100, y: 0 }, { x: 100, y: 0 }], options: { cameraMode: 'wide100' } }, { capture: 'flythrough' });
    const k = plan.missions.find((m) => m.id.startsWith('K'))!;
    expect(k.cameraMode).toBe('wide100');
  });
});

describe('super-resolution panoramas', () => {
  it('rows cover the vertical field with overlap', () => {
    const rows = panoRows('medium48', 10, -30, 0.3);
    const v = camFor('medium48').vfov;
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(rows[0]).toBeCloseTo(10 - v / 2, 0);
    expect(rows[rows.length - 1]).toBeCloseTo(-30 + v / 2, 0);
  });
  it('a line panorama faces one way with several shots per stop', () => {
    const r = linePano({ x: 0, y: 0 }, { x: 200, y: 0 }, { ...DEFAULT_PANO, sceneDistance: 1000 }, (_p, agl) => agl);
    expect(new Set(r.wps.map((w) => Math.round(w.head))).size).toBe(1);
    expect(Math.abs(Math.round(r.wps[0].head))).toBe(180); // right of an eastward line = south
    expect(r.wps.every((w) => (w.shots?.length ?? 0) === r.rows.length)).toBe(true);
    expect(r.photos).toBe(r.wps.length * r.rows.length);
  });
  it('a 360° spot panorama spreads columns all round on a small circle', () => {
    const r = spotPano({ x: 0, y: 0 }, { ...DEFAULT_PANO, kind: 'spot', span: 360, mode: 'medium48' }, (_p, agl) => agl);
    expect(r.columns).toBeGreaterThanOrEqual(10);
    const radii = r.wps.map((w) => Math.hypot(w.x, w.y));
    expect(Math.max(...radii)).toBeLessThanOrEqual(6.01);
    for (let i = 1; i < r.wps.length; i++) expect(Math.hypot(r.wps[i].x - r.wps[i - 1].x, r.wps[i].y - r.wps[i - 1].y)).toBeGreaterThan(0.4);
  });
  it('writes every row as gimbal → hover → photo and counts all photos', () => {
    const plan = planPano({ ...base, shape: [{ x: 0, y: 0 }, { x: 120, y: 0 }], options: { test: false } }, { kind: 'line', sceneDistance: 600 });
    const p = plan.missions[0];
    const xml = buildWpml(p, frame, missionTiming(p, { takeoff: base.takeoff.pos, rthHeight: 60 })).waylines;
    const photos = (xml.match(/<wpml:actionActuatorFunc>takePhoto</g) ?? []).length;
    expect(photos).toBe(p.wps.reduce((a, w) => a + (w.shots?.length ?? 0), 0));
    expect(missionStats(p, 'jpg').photos).toBe(photos);
    // gap check: a missing row comes back as a re-fly with only that row
    const fr = new LocalFrame(origin);
    const w0 = p.wps[0];
    const ll = fr.toLL(w0);
    const shots = (w0.shots ?? []).slice(1).map((pitch, i) => ({ name: `p${i}`, lat: ll.lat, lon: ll.lon, relAlt: w0.h, pitch, yaw: w0.head }));
    const g = matchPhotos({ ...p, wps: [w0, p.wps[1]] }, shots, fr);
    expect(g.missing[0].wp.shots).toEqual([w0.shots![0]]);
    expect(reflyMission(p, g)).not.toBeNull();
  });
});

describe('KML import', () => {
  it('reads polygons, lines and points (and KMZ bytes)', () => {
    const xml = `<?xml version="1.0"?><kml><Document><Placemark><name>Site</name><Polygon><outerBoundaryIs><LinearRing><coordinates>-7.66,39.19,0 -7.65,39.19,0 -7.65,39.2,0 -7.66,39.19,0</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>
      <Placemark><name>Deck</name><LineString><coordinates>-9.17,38.69 -9.18,38.70</coordinates></LineString></Placemark><Placemark><Point><coordinates>-9.1,38.7</coordinates></Point></Placemark></Document></kml>`;
    const k = parseKml(xml);
    expect(k.polygons[0].pts.length).toBe(3);
    expect(k.polygons[0].name).toBe('Site');
    expect(k.lines[0].pts[1]).toEqual({ lat: 38.7, lon: -9.18 });
    expect(k.points.length).toBe(1);
    expect(kmlText(new TextEncoder().encode(xml))).toContain('<kml>');
  });
});

describe('presets, packing, weather, sun, exposure, sharpness, processing', () => {
  it('has the subject types and each is consistent', () => {
    expect(SUBJECT_PRESETS.length).toBeGreaterThanOrEqual(10);
    for (const p of SUBJECT_PRESETS) {
      if (p.kind === 'area') expect(p.area).toBeTruthy();
      if (p.kind === 'corridor') expect(p.corridor).toBeTruthy();
    }
  });
  it('packs short photo flights together when they fit', () => {
    const mk = (id: string, n: number): Mission => ({ id, name: id, kind: 'photo', speed: 4, finish: 'goHome', camera: 'wide', cameraNote: '', fileName: `${id}.kmz`, wps: Array.from({ length: n }, (_, i) => ({ x: i * 5, y: 0, h: 40, pitch: -45, head: 0, tag: id, act: 'photo' as const })) });
    const r = packMissions([mk('T0', 4), mk('F', 20), mk('D', 20), { ...mk('C1', 10), kind: 'video' }], 200, 26, { takeoff: { x: 0, y: 0 }, rthHeight: 60 });
    expect(r.missions.map((m) => m.id)).toEqual(['T0', 'F+D', 'C1']);
    expect(r.merged).toEqual(['F+D']);
  });
  it('calls Good / Marginal / No-go and averages wind direction across north', () => {
    const row = (w: number, g: number, rain = 0, t = 15, d = 350): HourRow => ({ time: '2026-12-02T12:00', cloud: 0, wind: w, gust: g, wind80: w, rainProb: rain, rain: 0, temp: t, dir80: d });
    expect(flightVerdict([row(10, 15)])!.verdict).toBe('good');
    expect(flightVerdict([row(28, 30)])!.verdict).toBe('marginal');
    expect(flightVerdict([row(40, 50)])!.verdict).toBe('nogo');
    expect(flightVerdict([row(10, 15, 60)])!.verdict).toBe('nogo');
    expect(meanBearing([350, 10])).toBe(0);
  });
  it('suggests start times and computes shadows and the hot-spot limit', () => {
    const lim = hotspotLimit(MAVIC4PRO.cameras.wide.hfov, MAVIC4PRO.cameras.wide.vfov);
    expect(lim).toBeGreaterThan(40); expect(lim).toBeLessThan(55);
    expect(shadowLength(10, 45)).toBeCloseTo(10, 5);
    const summer = new Date('2026-06-21T12:00:00Z');
    const s = bestStart(summer, origin.lat, origin.lon, 'map', true, 30, lim);
    expect(s.reason).toMatch(/morning window|noon/);
    const v = bestStart(summer, origin.lat, origin.lon, 'video', true, 20);
    expect(v.time.getUTCHours()).toBeGreaterThanOrEqual(17);
  });
  it('advises fast shutters for photos and ND filters for video in bright sun', () => {
    expect(sceneEv(50, 'clear')).toBeGreaterThan(sceneEv(50, 'overcast'));
    const p = advise({ sunElevation: 50, sky: 'clear', kind: 'splat', mode: 'wide25' });
    expect(p.iso).toBe(100); expect(p.shutter).toBeLessThanOrEqual(1 / 640); expect(p.cpl).toBe('no');
    const v = advise({ sunElevation: 50, sky: 'clear', kind: 'video', mode: 'wide25', fps: 25 });
    expect(v.nd).not.toBeNull(); expect(v.shutterLabel).toBe('1/50 s');
    const fly = advise({ sunElevation: 40, sky: 'clear', kind: 'map-fly', mode: 'wide25', speed: 8, gsdMm: 20 });
    expect(fly.shutter).toBeLessThanOrEqual((0.5 * 20) / 1000 / 8 * 1.07);
  });
  it('finds the soft photo in a set', () => {
    const sharp = new Float32Array(64 * 64).map((_, i) => ((i % 2) ^ (Math.floor(i / 64) % 2) ? 255 : 0));
    const soft = new Float32Array(64 * 64).fill(128);
    expect(laplacianVariance(sharp, 64, 64)).toBeGreaterThan(laplacianVariance(soft, 64, 64));
    const scores = [100, 110, 95, 105, 30, 102].map((s, i) => ({ name: `IMG_${i}`, score: s }));
    expect(softPhotos(scores)).toEqual(['IMG_4']);
  });
  it('writes WebODM presets and processing notes by job type', () => {
    const area = planArea({ ...base, shape: square(80) }, { pattern: 'oblique5' });
    expect(jobType(area)).toBe('map');
    const pr = webodmPresets(area);
    expect(pr.map((p) => p.name)).toEqual(['MyMavic4 map — fast', 'MyMavic4 map — balanced', 'MyMavic4 map — high']);
    expect(pr[0].options.find((o) => o.name === 'fast-orthophoto')?.value).toBe(true);
    expect(processingText(area, 'Test')).toContain('WEBODM');
    const pano = planPano({ ...base, shape: [{ x: 0, y: 0 }] }, { kind: 'spot' });
    expect(webodmPresets(pano)).toEqual([]);
    expect(processingText(pano, 'P')).toContain('PANORAMA');
  });
});
