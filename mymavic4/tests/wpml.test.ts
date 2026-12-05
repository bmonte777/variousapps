import { describe, expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { LocalFrame, bearing, norm360, ring, cap, missionTiming, buildWpml, packKmz, parseKmz, validateKmz, headerFromKmz, type Mission } from '../src/lib/engine';
import { ALTER, fixture } from './helpers';

/** Rebuild the hand-made "S" mission exactly as the reference planner did. */
function referenceS(): { m: Mission; frame: LocalFrame; takeoff: { x: number; y: number } } {
  const frame = new LocalFrame(ALTER.origin);
  const T1 = frame.toXY(ALTER.takeoffLL);
  const C0 = { x: 2, y: 0 }, CC = { x: 6, y: 1 };
  const START = norm360(bearing(C0, T1));
  const H = 7;
  const wps = [
    ...ring({ tag: 'R1', centre: C0, radius: 45, h: 27 + H, pitch: -32, count: 36, start: START, clockwise: true }),
    ...ring({ tag: 'R2', centre: C0, radius: 55, h: 40 + H, pitch: -40, count: 36, start: START, clockwise: false }),
    ...ring({ tag: 'R3', centre: C0, radius: 45, h: 58 + H, pitch: -50, count: 30, start: START, clockwise: true }),
    ...ring({ tag: 'R4', centre: C0, radius: 28, h: 75 + H, pitch: -68, count: 24, start: START, clockwise: false }),
    ...cap('Cap', C0, 15, 85 + H, -75, 6, START),
    ...ring({ tag: 'In', centre: CC, radius: 6, h: 40 + H, pitch: -55, count: 12, start: START, clockwise: true, poi: CC }),
  ];
  const m: Mission = { id: 'S', name: 'Splat', kind: 'photo', speed: 4, finish: 'goHome', camera: 'wide', wps, cameraNote: '', fileName: 'S.kmz' };
  return { m, frame, takeoff: T1 };
}

describe('DJI Fly KMZ writer', () => {
  it('reproduces the Alter do Chão splat mission byte for byte (waylines.wpml)', () => {
    const { m, frame, takeoff } = referenceS();
    const timing = missionTiming(m, { takeoff, rthHeight: 67 });
    const ours = buildWpml(m, frame, timing);
    const ref = strFromU8(unzipSync(fixture('S_Splat-all-rings_145wp.kmz'))['wpmz/waylines.wpml']);
    expect(ours.waylines).toBe(ref);
  });

  it('packs an uncompressed KMZ that passes every structural check', () => {
    const { m, frame, takeoff } = referenceS();
    const kmz = packKmz(buildWpml(m, frame, missionTiming(m, { takeoff, rthHeight: 67 })));
    expect(Object.keys(unzipSync(kmz))).toEqual(['wpmz/template.kml', 'wpmz/waylines.wpml']);
    expect(validateKmz(kmz)).toEqual([]);
    const p = parseKmz(kmz);
    expect(p.waypoints).toHaveLength(145);
    expect(p.droneEnum).toBe('68');
    expect(p.ns).toBe('http://www.uav.com/wpmz/1.0.2');
    expect(p.waypoints[0].actions[0].funcs.map((f) => f.func)).toEqual(['gimbalRotate', 'hover', 'takePhoto']);
  });

  it('reads the drone header from an existing mission (placeholder copy)', () => {
    const h = headerFromKmz(fixture('T0_Loading-test_4wp.kmz'));
    expect(h.ns).toBe('http://www.uav.com/wpmz/1.0.2');
    expect(h.droneInfo).toContain('<wpml:droneEnumValue>68</wpml:droneEnumValue>');
  });

  it('writes a different drone header when one is copied from a placeholder', () => {
    const { m, frame, takeoff } = referenceS();
    const header = { ns: 'http://www.uav.com/wpmz/1.0.3', droneInfo: '<wpml:droneInfo><wpml:droneEnumValue>99</wpml:droneEnumValue><wpml:droneSubEnumValue>1</wpml:droneSubEnumValue></wpml:droneInfo>', payloadInfo: null };
    const f = buildWpml(m, frame, missionTiming(m, { takeoff, rthHeight: 67 }), header);
    expect(f.template).toContain('wpmz/1.0.3');
    expect(parseKmz(packKmz(f)).droneEnum).toBe('99');
  });

  it('flags the problems DJI Fly is known to choke on', () => {
    const bad = packKmz({ template: '<kml/>', waylines: '<kml xmlns:wpml="x"><wpml:executeHeightMode>WGS84</wpml:executeHeightMode><Placemark><wpml:index>0</wpml:index><wpml:actionGroup><wpml:actionGroupId>1</wpml:actionGroupId></wpml:actionGroup></Placemark><Placemark><wpml:index>1</wpml:index><wpml:actionGroup><wpml:actionGroupId>1</wpml:actionGroupId></wpml:actionGroup></Placemark></kml>' });
    const errs = validateKmz(bad);
    expect(errs.some((e) => e.includes('Duplicate actionGroupId'))).toBe(true);
    expect(errs.some((e) => e.includes('relativeToStartPoint'))).toBe(true);
  });

  it('refuses missions DJI Fly cannot load', () => {
    const { m, frame, takeoff } = referenceS();
    const big = { ...m, wps: [...m.wps, ...m.wps] };
    expect(() => buildWpml(big, frame, missionTiming(big, { takeoff, rthHeight: 67 }))).toThrow(/200/);
  });
});
