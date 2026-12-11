// Makes DJI Fly-style placeholder KMZ files (2 waypoints) for the simulated controller.
import { buildWpml, packKmz, LocalFrame, missionTiming, type Mission } from '../../src/lib/engine';
export function placeholder(i: number): Uint8Array {
  const origin = { lat: 38.7 + i * 0.001, lon: -9.1 };
  const fr = new LocalFrame(origin);
  const m: Mission = { id: `P${i}`, name: 'placeholder', kind: 'photo', speed: 5, finish: 'goHome', camera: 'wide', cameraNote: '', fileName: 'x.kmz',
    wps: [{ x: 0, y: 0, h: 30, pitch: -45, head: 0, tag: 'a', act: 'none' }, { x: 20, y: 0, h: 30, pitch: -45, head: 0, tag: 'a', act: 'none' }] };
  return packKmz(buildWpml(m, fr, missionTiming(m, { takeoff: { x: 0, y: 0 }, rthHeight: 60 })));
}
