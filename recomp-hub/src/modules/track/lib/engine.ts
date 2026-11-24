// Where the GPS fixes come from.
//  - Android: the native Tracker plugin (TrackerService, a foreground service that keeps recording
//    with the screen off and writes every fix to a file).
//  - Browser (development and screenshots only): the page's own geolocation while it is open, or, with
//    ?trackdemo=1, a made-up walk along the Lisbon riverside so the screens can be checked.
// Recomp › Track is Android only; Windows does not show it.

import { registerPlugin } from '@capacitor/core';
import { isAndroid } from '../../../lib/platform';
import { parseFlat, type ActType, type Fix } from './geo';

export interface Access {
  location: boolean;
  precise: boolean;
  gps: boolean;
  notifications: boolean;
  batteryUnrestricted: boolean;
  canAsk: boolean;
}

export interface EngineStatus {
  active: boolean;
  finished: boolean;
  paused: boolean;
  type: ActType;
  startedAt: number;
  endedAt: number;
  pausedMs: number;
  pauseStart: number;
  gps: boolean;
}

export type Labels = Record<'walk' | 'ride' | 'paused' | 'pause' | 'resume' | 'waiting' | 'gpsOff' | 'channel', string>;

export interface Engine {
  access(): Promise<Access>;
  requestAccess(): Promise<Access>;
  openSettings(target: 'app' | 'gps'): Promise<void>;
  start(type: ActType, labels: Labels): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  stop(): Promise<void>;
  clear(): Promise<void>;
  status(): Promise<EngineStatus>;
  points(from: number): Promise<{ total: number; fixes: Fix[] }>;
}

// ------------------------------------------------------------------ Android
interface TrackerPlugin {
  access(): Promise<Access>;
  requestAccess(): Promise<Access>;
  openSettings(o: { target: string }): Promise<void>;
  start(o: { type: ActType; labels: Labels }): Promise<EngineStatus>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  stop(): Promise<void>;
  clear(): Promise<void>;
  status(): Promise<EngineStatus>;
  points(o: { from: number }): Promise<{ from: number; total: number; fixes: (number | null)[] }>;
}
export const Tracker = registerPlugin<TrackerPlugin>('Tracker');

const android: Engine = {
  access: () => Tracker.access(),
  requestAccess: () => Tracker.requestAccess(),
  openSettings: (target) => Tracker.openSettings({ target }),
  start: async (type, labels) => {
    await Tracker.start({ type, labels });
  },
  pause: () => Tracker.pause(),
  resume: () => Tracker.resume(),
  stop: () => Tracker.stop(),
  clear: () => Tracker.clear(),
  status: () => Tracker.status(),
  points: async (from) => {
    const r = await Tracker.points({ from });
    return { total: r.total, fixes: parseFlat(r.fixes) };
  },
};

// ------------------------------------------------------------------ browser
const KEY = 'recomphub.track.web';
interface WebState extends EngineStatus {
  fixes: Fix[];
}
function blank(): WebState {
  return { active: false, finished: false, paused: false, type: 'walk', startedAt: 0, endedAt: 0, pausedMs: 0, pauseStart: 0, gps: true, fixes: [] };
}
function webEngine(demo: boolean): Engine {
  let st: WebState = blank();
  try {
    st = { ...blank(), ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    /* fresh */
  }
  let watch: number | null = null;
  let sim: ReturnType<typeof setInterval> | null = null;
  const seg = () => (st.fixes.length ? st.fixes[st.fixes.length - 1].seg : 0);
  let segment = seg();
  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(st));
    } catch {
      /* ignore */
    }
  };
  const add = (f: Fix) => {
    if (!st.active || st.paused) return;
    st.fixes.push(f);
    save();
  };
  const run = () => {
    stopRun();
    if (!st.active || st.paused) return;
    if (demo) {
      sim = setInterval(() => {
        const last = st.fixes[st.fixes.length - 1];
        const t = last ? last.t + 2000 : Date.now();
        add({ ...demoPoint(st.fixes.length, st.type), t, seg: segment });
      }, 120);
    } else if (typeof navigator !== 'undefined' && navigator.geolocation) {
      watch = navigator.geolocation.watchPosition(
        (p) => add({ lat: p.coords.latitude, lon: p.coords.longitude, ele: p.coords.altitude, acc: p.coords.accuracy, t: p.timestamp, spd: p.coords.speed, seg: segment }),
        () => (st.gps = false),
        { enableHighAccuracy: true, maximumAge: 0 },
      );
    }
  };
  const stopRun = () => {
    if (watch != null) navigator.geolocation.clearWatch(watch);
    if (sim) clearInterval(sim);
    watch = null;
    sim = null;
  };
  if (st.active) run();
  const ok: Access = { location: true, precise: true, gps: true, notifications: true, batteryUnrestricted: true, canAsk: true };
  return {
    access: async () => ok,
    requestAccess: async () => ok,
    openSettings: async () => {},
    start: async (type) => {
      st = { ...blank(), active: true, type, startedAt: Date.now() };
      segment = 0;
      save();
      run();
    },
    pause: async () => {
      if (!st.active || st.paused) return;
      st.paused = true;
      st.pauseStart = Date.now();
      save();
      stopRun();
    },
    resume: async () => {
      if (!st.active || !st.paused) return;
      st.pausedMs += Date.now() - st.pauseStart;
      st.paused = false;
      st.pauseStart = 0;
      segment++;
      save();
      run();
    },
    stop: async () => {
      if (!st.active) return;
      const now = demo && st.fixes.length ? st.fixes[st.fixes.length - 1].t : Date.now();
      if (st.paused) st.pausedMs += now - st.pauseStart;
      Object.assign(st, { active: false, finished: true, paused: false, pauseStart: 0, endedAt: now });
      stopRun();
      save();
    },
    clear: async () => {
      st = blank();
      save();
    },
    status: async () => {
      const { fixes: _f, ...s } = st;
      void _f;
      // the demo runs its clock faster than the real one
      if (demo && st.active && st.fixes.length) return { ...s, startedAt: Date.now() - (st.fixes[st.fixes.length - 1].t - st.startedAt) };
      return s;
    },
    points: async (from) => ({ total: st.fixes.length, fixes: st.fixes.slice(from) }),
  };
}

/** A walk (or ride) along the Lisbon riverside, Belém → Cais do Sodré and back, for screenshots. */
const DEMO_PATH: [number, number][] = [
  [38.6916, -9.2160], [38.6935, -9.2098], [38.6957, -9.2036], [38.6969, -9.1985], [38.6982, -9.1925], [38.7003, -9.1860],
  [38.7019, -9.1806], [38.7037, -9.1760], [38.7053, -9.1705], [38.7062, -9.1650], [38.7065, -9.1590], [38.7069, -9.1530],
  [38.7068, -9.1470], [38.7062, -9.1420], [38.7072, -9.1385], [38.7082, -9.1370],
];
function demoPoint(i: number, type: ActType): Omit<Fix, 't' | 'seg'> {
  const perStep = type === 'ride' ? 9 : 2.9; // metres every 2 s… times the speed-up
  const along = i * perStep * (type === 'ride' ? 1 : 1);
  // walk the path by distance
  let left = along;
  for (let k = 1; k < DEMO_PATH.length; k++) {
    const [a1, o1] = DEMO_PATH[k - 1];
    const [a2, o2] = DEMO_PATH[k];
    const dy = (a2 - a1) * 111320;
    const dx = (o2 - o1) * 111320 * Math.cos((a1 * Math.PI) / 180);
    const len = Math.hypot(dx, dy);
    if (left <= len) {
      const t = left / len;
      const wob = Math.sin(i * 0.7) * 0.000015;
      return { lat: a1 + (a2 - a1) * t + wob, lon: o1 + (o2 - o1) * t - wob, ele: 8 + 22 * Math.sin(i / 90) ** 2 + Math.sin(i * 1.3), acc: 5 + (i % 4), spd: perStep / 2 };
    }
    left -= len;
  }
  const [la, lo] = DEMO_PATH[DEMO_PATH.length - 1];
  return { lat: la, lon: lo, ele: 10, acc: 6, spd: 0 };
}

let engine: Engine | null = null;
export function getEngine(): Engine {
  if (engine) return engine;
  const demo = typeof location !== 'undefined' && new URLSearchParams(location.search).has('trackdemo');
  engine = isAndroid ? android : webEngine(demo);
  return engine;
}
