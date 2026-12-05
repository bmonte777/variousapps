/** Shared data types for the MyMavic4 planning engine. Everything is plain JSON so projects sync through a Gist. */

export interface LatLon { lat: number; lon: number }
/** Metres east (x) and north (y) of the project's local origin. */
export interface XY { x: number; y: number }

export type CameraId = 'wide' | 'medium' | 'tele';
export type WaypointAction = 'photo' | 'video' | 'none';

export interface Waypoint {
  x: number;
  y: number;
  /** Height above the TAKE-OFF point (what DJI Fly executes), metres. */
  h: number;
  /** Gimbal pitch, degrees (negative = down). */
  pitch: number;
  /** Aircraft heading, degrees, -180..180, 0 = north. */
  head: number;
  /** Ring / segment label, e.g. "R1", "Cap", "C1". */
  tag: string;
  act: WaypointAction;
  /** Several photos at this stop, one per gimbal pitch (panoramas). */
  shots?: number[];
}

export type MissionKind = 'photo' | 'video';
export type FinishAction = 'goHome' | 'noAction' | 'autoLand' | 'gotoFirstWaypoint';

export interface Mission {
  id: string;
  name: string;
  kind: MissionKind;
  /** m/s between waypoints. */
  speed: number;
  finish: FinishAction;
  camera: CameraId;
  wps: Waypoint[];
  /** Plain-language camera settings to set in DJI Fly (KMZ files cannot store them). */
  cameraNote: string;
  fileName: string;
  /** Resolution / lens mode (default from `camera`). */
  cameraMode?: import('./camera').CameraMode;
  /** Photo missions: stop at each photo (default) or take timed photos while flying straight lines. */
  capture?: 'stop' | 'flythrough';
}

/** Something the drone must not hit: a building, tower, tree group or user-drawn zone. */
export interface Obstacle {
  id: string;
  name: string;
  kind: 'building' | 'church' | 'tower' | 'tree' | 'wall' | 'user' | 'subject';
  /** Footprint polygon (local metres). A single point for trees. */
  poly: XY[];
  /** Ground elevation under it, metres ASL. */
  ground: number;
  /** Height of its top above its own ground, metres. */
  height: number;
  /** True when the height came from a rule of thumb, not from data or the user. */
  estimated: boolean;
  /** Height measured from the DGT LiDAR survey. */
  lidar?: boolean;
  /** Extra lateral radius (trees: canopy). */
  radius?: number;
}

export interface Subject {
  name: string;
  /** Footprint polygon in local metres. */
  poly: XY[];
  /** Ground elevation at the subject base, metres ASL. */
  ground: number;
  /** Typical wall / eave height, metres above its base. */
  wallHeight: number;
  /** Tallest part (tower, spire), metres above its base. */
  topHeight: number;
  /** Optional courtyard / open centre to scan from above. */
  courtyard?: { centre: XY; radius: number } | null;
  /** Tall parts inside the footprint (keep, bell tower) used for clearance checks. */
  tallParts?: Obstacle[];
}

export interface TakeOff { pos: XY; ground: number; name?: string }

export type DetailLevel = 'quick' | 'standard' | 'high' | 'maximum';

export interface PlanOptions {
  detail: DetailLevel;
  splat: boolean;
  courtyardRing: boolean;
  teleDetail: boolean;
  cinematic: { orbit: boolean; reveal: boolean; topDown: boolean; pushIn?: boolean; pullOut?: boolean; truck?: boolean; crane?: boolean; arc?: boolean; revealBearing?: number | null };
  /** Outline edges (index i = from vertex i to i+1) to scan as façades. */
  facadeEdges: number[];
  /** Distance from the façade, metres (0 = automatic from the wall height). */
  facadeStandoff: number;
  /** Extra metres added to a mission (one-click fixes). */
  extraHeight: Record<string, number>;
  /** Lowest allowed height above the ground directly below the drone, metres. */
  minAgl: number;
  /** Forecast conditions for the battery budget (null = not known). */
  tempC: number | null;
  windKmh: number | null;
  test: boolean;
  /** Minimum clearance above any obstacle top, metres. */
  minClearance: number;
  /** Minimum horizontal distance from any obstacle side when below its top, metres. */
  minLateral: number;
  /** Height ceiling above take-off, metres. */
  maxHeight: number;
  /** Return-to-home height above take-off, metres. */
  rthHeight: number;
  /** Usable flight minutes per battery after keeping the reserve. */
  batteryMinutes: number;
  /** DJI Fly hard limit is 200 waypoints per mission. */
  maxWaypoints: number;
  /** Keep the whole splat capture in one KMZ when it fits one battery and the waypoint limit. */
  mergeSplat: boolean;
  photoSpeed: number;
  /** Main camera mode for photo missions. */
  cameraMode: import('./camera').CameraMode;
  photoFormat: import('./camera').PhotoFormat;
  /** Planned shutter for photo missions, seconds (blur checks; from the exposure advisor). */
  shutter: number;
  /** Subject: wanted detail on the walls, mm per pixel (null = from the safety distance). */
  targetGsdMm: number | null;
  /** Merge short flights into fewer batteries where they fit. */
  packFlights: boolean;
}

export interface Warning {
  level: 'info' | 'caution' | 'danger';
  mission?: string;
  wp?: number;
  message: string;
  fix?: string;
  /** One-click fix the app can apply. */
  action?: { kind: 'raise'; mission: string; by: number } | { kind: 'option'; key: keyof PlanOptions; value: number | boolean };
}

export type CineRecipe = 'orbit' | 'reveal' | 'topDown' | 'pushIn' | 'pullOut' | 'truck' | 'crane' | 'arc';

export interface Plan {
  origin: LatLon;
  subject: Subject;
  centre: XY;
  takeoff: TakeOff;
  /** Metres added to subject-relative heights to make them take-off-relative. */
  heightOffset: number;
  missions: Mission[];
  warnings: Warning[];
  options: PlanOptions;
  createdAt: string;
}
