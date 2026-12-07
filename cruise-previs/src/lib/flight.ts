// Flight engine — an exact port of the interpolation and stick maths in tools/generate_shots.py.
// Every number the simulator shows comes from src/data/ships/<ship>.json through these functions, so the
// simulation and the storyboard cannot disagree. scripts/test-consistency.ts checks this port
// against the stick means the Python generator wrote into the JSON.

export interface FlightKey {
  t: number; x: number; y: number; z: number; yaw: number; gimbal: number; stop?: boolean; phase: string;
}
export interface ShipKey { t: number; x: number; y: number; heading: number; stop?: boolean; name: string }
export interface Camera {
  lens: 'wide' | 'medium' | 'tele'; lens_label: string; recording: boolean; stills: boolean;
  resolution: string; fps: number | null; shutter: string; shutter_angle_deg?: number; iso: number;
  aperture: string; nd: string; white_balance: string; color_profile: string; scene_ev100: number;
  sun_elevation_deg: number; sun_azimuth_deg: number; stills_note?: string;
}
export interface StickSeg {
  t_from: number; t_to: number;
  mean: Record<'throttle' | 'yaw' | 'pitch' | 'roll', number>;
  peak: Record<'throttle' | 'yaw' | 'pitch' | 'roll', number>;
  left_stick: string; right_stick: string;
}
export interface Phase {
  id: string; type: string; name: string; t_start: number; t_end: number; duration_s: number;
  clock_start: string; clock_end: string; purpose: string; flight_mode: string;
  altitude_range_m: [number, number]; speed_range_ms: [number, number]; gimbal_range_deg: [number, number];
  distance_to_ship_m: [number, number]; distance_to_home_m: [number, number]; min_hull_clearance_m: number;
  ship: { activity: string; speed_ms: number; speed_kn: number; heading: number };
  camera: Camera | null; focus_exposure: string; sticks: StickSeg[]; stick_peak: number;
  safety: string[]; abort: string[]; abort_action: string;
  [k: string]: unknown;
}
export interface Flight {
  id: string; name: string; battery: string; nd_filter: string; t_takeoff: number; t_landed: number;
  airborne_s: number; keyframes: FlightKey[]; phases: Phase[];
}
export interface ShotsData {
  meta: { title: string; version: string; generated: string; conventions: Record<string, unknown>; assumptions: string[]; [k: string]: unknown };
  aircraft: {
    model: string; controller: string;
    flight_mode_limits: { N: { v_h_max: number; v_up: number; v_down: number; yaw_rate_max: number } };
    attitude_model: { max_tilt_deg: number; drag_tilt_at_vmax_deg: number; [k: string]: unknown };
    lenses: Record<'wide' | 'medium' | 'tele', { label: string; hfov_deg: number; vfov_deg: number }>;
    dimensions_m: { length: number; width: number; height: number };
    [k: string]: unknown;
  };
  environment: {
    sun: { t: number; clock: string; elevation_deg: number; azimuth_deg: number }[];
    sunrise_local: string; wind: { assumed_ms: number; direction_from_deg: number; note: string }; water_level_z: number;
  };
  geo: {
    landmarks: Record<string, { lat: number; lon: number; x: number; y: number }>;
    bridge: { deck_height_m: number; note: string; south: { x: number; y: number }; north: { x: number; y: number } };
    note: string;
  };
  ship: {
    id: string; type: 'cruise' | 'lng_moss' | 'lng_membrane'; hero_x_m: number; hero_z_m: number; hero_name: string;
    tank_top_m?: number; tanks?: number; tank_fwd_m?: number; tank_aft_m?: number;
    name: string; length_m: number; beam_m: number; draft_m: number; hull_deck_m: number;
    superstructure_top_m: number; funnel_top_m: number; superstructure_fwd_m: number; superstructure_aft_m: number;
    funnel_x_m: number; bridge_x_m: number; note: string; keyframes: ShipKey[];
    /** File name (without .glb) of a modelled ship in src/assets/ships; absent = procedural stand-in. */
    model?: string;
    t_bridge: number; t_stopped: number; t_berthed: number;
  };
  flights: Flight[];
  standard_abort: string[];
  standard_abort_action: string;
  validation: { min_hull_clearance_rule_m: number; issues: string[] };
}

export const DEG = Math.PI / 180;
export const G = 9.80665;
export const PAD_Z = 2;

// --------------------------------------------------------------------------- Hermite (matches Python)
type Keyed = { t: number; stop?: boolean } & Record<string, unknown>;

export function tangents(keys: Keyed[], field: string): number[] {
  const n = keys.length;
  const m: number[] = [];
  for (let i = 0; i < n; i++) {
    if (i === 0 || i === n - 1 || keys[i].stop) { m.push(0); continue; }
    const p0 = keys[i - 1], p1 = keys[i + 1];
    m.push(((p1[field] as number) - (p0[field] as number)) / (p1.t - p0.t));
  }
  return m;
}

/** Acceleration at each key: second divided difference; zero at ends and at stop keys. */
export function accels(keys: Keyed[], field: string): number[] {
  const n = keys.length;
  const a: number[] = [];
  for (let i = 0; i < n; i++) {
    if (i === 0 || i === n - 1 || keys[i].stop) { a.push(0); continue; }
    const h0 = keys[i].t - keys[i - 1].t, h1 = keys[i + 1].t - keys[i].t;
    const d0 = ((keys[i][field] as number) - (keys[i - 1][field] as number)) / h0;
    const d1 = ((keys[i + 1][field] as number) - (keys[i][field] as number)) / h1;
    a.push(2 * (d1 - d0) / (h0 + h1));
  }
  return a;
}

/** Value, first and second derivative of the quintic Hermite (C2) at time t. */
export function hermite(keys: Keyed[], field: string, t: number, tans: number[], accs: number[]): [number, number, number] {
  const n = keys.length;
  if (t <= keys[0].t) return [keys[0][field] as number, 0, 0];
  if (t >= keys[n - 1].t) return [keys[n - 1][field] as number, 0, 0];
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (keys[mid].t <= t) lo = mid; else hi = mid; }
  const a = keys[lo], b = keys[lo + 1];
  const h = b.t - a.t;
  const s = (t - a.t) / h;
  const p0 = a[field] as number, p1 = b[field] as number;
  const v0 = tans[lo] * h, v1 = tans[lo + 1] * h;
  const a0 = accs[lo] * h * h, a1 = accs[lo + 1] * h * h;
  const s2 = s * s, s3 = s2 * s, s4 = s3 * s, s5 = s4 * s;
  const val = (1 - 10 * s3 + 15 * s4 - 6 * s5) * p0 + (s - 6 * s3 + 8 * s4 - 3 * s5) * v0 + (0.5 * s2 - 1.5 * s3 + 1.5 * s4 - 0.5 * s5) * a0
    + (10 * s3 - 15 * s4 + 6 * s5) * p1 + (-4 * s3 + 7 * s4 - 3 * s5) * v1 + (0.5 * s3 - s4 + 0.5 * s5) * a1;
  const der = ((-30 * s2 + 60 * s3 - 30 * s4) * p0 + (1 - 18 * s2 + 32 * s3 - 15 * s4) * v0 + (s - 4.5 * s2 + 6 * s3 - 2.5 * s4) * a0
    + (30 * s2 - 60 * s3 + 30 * s4) * p1 + (-12 * s2 + 28 * s3 - 15 * s4) * v1 + (1.5 * s2 - 4 * s3 + 2.5 * s4) * a1) / h;
  const acc = ((-60 * s + 180 * s2 - 120 * s3) * p0 + (-36 * s + 96 * s2 - 60 * s3) * v0 + (1 - 9 * s + 18 * s2 - 10 * s3) * a0
    + (60 * s - 180 * s2 + 120 * s3) * p1 + (-24 * s + 84 * s2 - 60 * s3) * v1 + (3 * s - 12 * s2 + 10 * s3) * a1) / (h * h);
  return [val, der, acc];
}

export class Track<K extends Keyed> {
  keys: K[];
  tans: Record<string, number[]> = {};
  accs: Record<string, number[]> = {};
  constructor(keys: K[], fields: string[]) {
    this.keys = keys;
    for (const f of fields) { this.tans[f] = tangents(keys, f); this.accs[f] = accels(keys, f); }
  }
  at(t: number, f: string): [number, number, number] { return hermite(this.keys, f, t, this.tans[f], this.accs[f]); }
  get t0() { return this.keys[0].t; }
  get t1() { return this.keys[this.keys.length - 1].t; }
}

export const mod360 = (a: number) => ((a % 360) + 360) % 360;
export const bearing = (dx: number, dy: number) => mod360(Math.atan2(dx, dy) / DEG);

// --------------------------------------------------------------------------- sticks (matches Python)
export interface Sticks { throttle: number; yaw: number; pitch: number; roll: number; v_fwd: number; v_right: number }

export function sticksFrom(
  vx: number, vy: number, vz: number, yawDeg: number, yawRate: number,
  lim: { v_h_max: number; v_up: number; v_down: number; yaw_rate_max: number },
): Sticks {
  const yr = yawDeg * DEG;
  const v_fwd = vx * Math.sin(yr) + vy * Math.cos(yr);
  const v_right = vx * Math.cos(yr) - vy * Math.sin(yr);
  const thr = vz / (vz >= 0 ? lim.v_up : lim.v_down);
  return { throttle: thr, yaw: yawRate / lim.yaw_rate_max, pitch: v_fwd / lim.v_h_max, roll: v_right / lim.v_h_max, v_fwd, v_right };
}

// --------------------------------------------------------------------------- the model
export interface DroneState extends Sticks {
  t: number; flight: Flight | null; phase: Phase | null; airborne: boolean;
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  heading: number; yawRate: number; gimbal: number; speed: number;
  tiltFwd: number; tiltRight: number; // degrees, + = nose down / right side down
  distShip: number; hullClearance: number; distHome: number; relFwd: number; relRight: number;
}
export interface ShipState { x: number; y: number; heading: number; speed: number; vx: number; vy: number }

export class Model {
  data: ShotsData;
  ship: Track<ShipKey & Keyed>;
  flights: { flight: Flight; track: Track<FlightKey & Keyed> }[];
  t0: number; t1: number;
  lim: ShotsData['aircraft']['flight_mode_limits']['N'];
  phases: (Phase & { flightId: string })[];

  constructor(data: ShotsData) {
    this.data = data;
    this.lim = data.aircraft.flight_mode_limits.N;
    this.ship = new Track(data.ship.keyframes as (ShipKey & Keyed)[], ['x', 'y', 'heading']);
    this.flights = data.flights.map((flight) => ({
      flight,
      track: new Track(flight.keyframes as (FlightKey & Keyed)[], ['x', 'y', 'z', 'yaw', 'gimbal']),
    }));
    this.t0 = Math.min(...this.flights.map((f) => f.track.t0));
    this.t1 = Math.max(...this.flights.map((f) => f.track.t1));
    this.phases = data.flights.flatMap((f) => f.phases.map((p) => ({ ...p, flightId: f.id })));
  }

  shipState(t: number): ShipState {
    const [x, vx] = this.ship.at(t, 'x');
    const [y, vy] = this.ship.at(t, 'y');
    const [h] = this.ship.at(t, 'heading');
    return { x, y, heading: mod360(h), speed: Math.hypot(vx, vy), vx, vy };
  }

  worldToShip(t: number, x: number, y: number, s = this.shipState(t)): [number, number] {
    const hr = s.heading * DEG;
    const dx = x - s.x, dy = y - s.y;
    return [dx * Math.sin(hr) + dy * Math.cos(hr), dx * Math.cos(hr) - dy * Math.sin(hr)];
  }

  /** Horizontal distance to the hull rectangle; negative = over the ship. */
  hullClearance(t: number, x: number, y: number, s = this.shipState(t)): number {
    const [f, r] = this.worldToShip(t, x, y, s);
    const L2 = this.data.ship.length_m / 2, B2 = this.data.ship.beam_m / 2;
    const df = Math.abs(f) - L2, dr = Math.abs(r) - B2;
    if (df <= 0 && dr <= 0) return Math.max(df, dr);
    return Math.hypot(Math.max(df, 0), Math.max(dr, 0));
  }

  trackFor(t: number) {
    // The flight whose keyframe span contains t (flight B's first key is flight A's last).
    for (let i = this.flights.length - 1; i >= 0; i--) {
      const f = this.flights[i];
      if (t >= f.track.t0) return f;
    }
    return this.flights[0];
  }

  phaseAt(t: number) {
    let best: (Phase & { flightId: string }) | null = null;
    for (const p of this.phases) if (t >= p.t_start - 1e-6 && t <= p.t_end + 1e-6) best = p; // later phase wins at a boundary
    return best;
  }

  /** Kinematics only — position, velocity and sticks, as the Python sample() does. */
  kin(t: number, tr = this.trackFor(t).track) {
    const [x, vx, ax] = tr.at(t, 'x');
    const [y, vy, ay] = tr.at(t, 'y');
    const [z, vz] = tr.at(t, 'z');
    const [yaw, yr] = tr.at(t, 'yaw');
    const [g] = tr.at(t, 'gimbal');
    return { x, y, z, vx, vy, vz, ax, ay, yawAng: yaw, yr, g, ...sticksFrom(vx, vy, vz, yaw, yr, this.lim) };
  }

  /**
   * Attitude: tilt toward the acceleration (a = g·tan θ) plus the tilt needed against drag
   * (linear, drag_tilt_at_vmax at v_h_max — assumed), capped at the spec max tilt. The path is a
   * quintic (C2) curve, so the acceleration is continuous and is used directly, with no smoothing.
   */
  attitude(yawDeg: number, vx: number, vy: number, ax: number, ay: number): [number, number] {
    const yr = yawDeg * DEG;
    const a_f = ax * Math.sin(yr) + ay * Math.cos(yr);
    const a_r = ax * Math.cos(yr) - ay * Math.sin(yr);
    const v_f = vx * Math.sin(yr) + vy * Math.cos(yr);
    const v_r = vx * Math.cos(yr) - vy * Math.sin(yr);
    const am = this.data.aircraft.attitude_model;
    const k = am.drag_tilt_at_vmax_deg / this.lim.v_h_max;
    let tf = Math.atan(a_f / G) / DEG + k * v_f;
    let trr = Math.atan(a_r / G) / DEG + k * v_r;
    const mag = Math.hypot(tf, trr);
    if (mag > am.max_tilt_deg) { tf *= am.max_tilt_deg / mag; trr *= am.max_tilt_deg / mag; }
    return [tf, trr];
  }

  state(t: number): DroneState {
    const { flight, track } = this.trackFor(t);
    const k = this.kin(t, track);
    const [tiltFwd, tiltRight] = this.attitude(k.yawAng, k.vx, k.vy, k.ax, k.ay);
    const s = this.shipState(t);
    const [relFwd, relRight] = this.worldToShip(t, k.x, k.y, s);
    const home = this.data.geo.landmarks.takeoff_cacilhas;
    return {
      t, flight, phase: this.phaseAt(t), airborne: k.z > PAD_Z + 0.05,
      x: k.x, y: k.y, z: k.z, vx: k.vx, vy: k.vy, vz: k.vz,
      heading: mod360(k.yawAng), yawRate: k.yr, gimbal: k.g, speed: Math.hypot(k.vx, k.vy),
      throttle: k.throttle, yaw: k.yaw, pitch: k.pitch, roll: k.roll,
      v_fwd: k.v_fwd, v_right: k.v_right,
      tiltFwd, tiltRight,
      distShip: Math.hypot(k.x - s.x, k.y - s.y, k.z - this.data.ship.hull_deck_m / 2),
      hullClearance: this.hullClearance(t, k.x, k.y, s),
      distHome: Math.hypot(k.x - home.x, k.y - home.y),
      relFwd, relRight,
    };
  }

  /** Sun elevation/azimuth at t, linear between the 5-minute samples in the JSON. */
  sunAt(t: number): { el: number; az: number } {
    const S = this.data.environment.sun;
    if (t <= S[0].t) return { el: S[0].elevation_deg, az: S[0].azimuth_deg };
    for (let i = 0; i < S.length - 1; i++) {
      if (t <= S[i + 1].t) {
        const u = (t - S[i].t) / (S[i + 1].t - S[i].t);
        return {
          el: S[i].elevation_deg + u * (S[i + 1].elevation_deg - S[i].elevation_deg),
          az: S[i].azimuth_deg + u * (S[i + 1].azimuth_deg - S[i].azimuth_deg),
        };
      }
    }
    const L = S[S.length - 1];
    return { el: L.elevation_deg, az: L.azimuth_deg };
  }

  /** Path samples for drawing (every dt seconds) for one flight. */
  pathSamples(flightIdx: number, dt = 1) {
    const { track } = this.flights[flightIdx];
    const out: { t: number; x: number; y: number; z: number }[] = [];
    for (let t = track.t0; t <= track.t1; t += dt) {
      out.push({ t, x: track.at(t, 'x')[0], y: track.at(t, 'y')[0], z: track.at(t, 'z')[0] });
    }
    return out;
  }
}

// --------------------------------------------------------------------------- formatting
export const T0_LOCAL_S = 7 * 3600 + 20 * 60; // 07:20:00 WET
export function clock(t: number): string {
  let s = Math.round(T0_LOCAL_S + t);
  s = ((s % 86400) + 86400) % 86400;
  const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}
export function mmss(s: number): string {
  const neg = s < 0; s = Math.abs(Math.round(s));
  return `${neg ? '−' : ''}${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
export function compass(h: number): string {
  const n = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return n[Math.round(mod360(h) / 22.5) % 16];
}
