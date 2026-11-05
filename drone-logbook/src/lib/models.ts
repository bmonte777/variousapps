// Everything that syncs is a SyncItem. Each kind lives in its own file in the Gist.

export type Kind = 'flight' | 'battery' | 'aircraft' | 'gear' | 'reminder' | 'checklist' | 'checkrun' | 'media' | 'site' | 'tag';

export interface SyncItem {
  id: string;
  kind: Kind;
  createdAt: number;
  updatedAt: number;
  deleted?: boolean;
}

export interface Weather {
  hourUtc: string; // ISO hour the values belong to
  windKmh: number;
  gustKmh: number;
  windDir: number; // degrees, from
  tempC: number;
  cloudPct: number;
  precipMm?: number;
  source: 'archive' | 'forecast';
}

export interface FlightBattery {
  sn: string;
  startPct: number;
  endPct: number;
  startV: number;
  minV: number; // lowest pack voltage
  minCellV: number; // lowest single cell
  maxCellDev: number; // largest gap between cells (V) while flying
  cellNum: number;
  cellsEstimated: boolean;
  sagV: number; // rest voltage minus loaded voltage early in the flight
  irMilliOhm: number; // estimated internal resistance per cell
  cycles?: number; // discharge count reported by the pack
  tempMin: number;
  tempMax: number;
  fullCapacity?: number;
}

export interface Flight extends SyncItem {
  kind: 'flight';
  hash: string; // SHA-256 of the original log file (duplicate check)
  fileName: string;
  logVersion: number;
  startTime: number; // UTC ms
  durationS: number;
  motorS: number; // time with motors spinning
  distanceM: number; // distance flown (sum along track)
  maxHeightM: number; // above take-off
  maxAltitudeM: number; // above sea level
  maxDistHomeM: number;
  maxSpeedMs: number; // top horizontal speed
  maxClimbMs: number;
  takeoff: { lat: number; lng: number; altM: number };
  landing?: { lat: number; lng: number };
  place: string; // reverse-geocoded name
  placeSource?: 'geocode' | 'log' | 'manual';
  aircraftName: string;
  aircraftSn: string;
  product: string;
  rcSn: string;
  cameraSn: string;
  appVersion: string;
  photoCount: number;
  videoS: number;
  battery: FlightBattery;
  weather?: Weather | null;
  weatherTried?: number; // last attempt (ms) when weather failed/offline
  geocodeTried?: number;
  tags: string[];
  notes: string;
  rating: number; // 0 = none, 1–5
  checkrunId?: string;
  mediaOffsetMin?: number; // camera clock offset (minutes) found or set for this outing
  trackPath: string; // blob path of the full decoded track
  trackPoints: number;
  preview: string; // tiny encoded polyline for list thumbnails
  warnings: string[];
  siteId?: string;
}

export interface Battery extends SyncItem {
  kind: 'battery';
  sn: string;
  name: string; // own label, e.g. "Pack A"
  notes: string;
  retired?: boolean;
  purchaseDate?: string;
}

export interface Aircraft extends SyncItem {
  kind: 'aircraft';
  sn: string;
  name: string;
  model: string;
  notes: string;
  propsResetAt?: number; // timestamp when props were last changed
  propsHoursBefore?: number; // hours counted for props before tracking began
  motorsResetAt?: number;
  baseHours?: number; // hours flown before this app (manual)
  color?: string;
}

export type GearType = 'aircraft' | 'controller' | 'battery' | 'nd-filter' | 'case' | 'camera' | 'charger' | 'props' | 'other';

export interface Gear extends SyncItem {
  kind: 'gear';
  type: GearType;
  name: string;
  serial: string;
  purchaseDate: string; // yyyy-mm-dd
  price?: string;
  notes: string;
}

export type ReminderMode = 'hours' | 'date';

export interface Reminder extends SyncItem {
  kind: 'reminder';
  title: string;
  mode: ReminderMode;
  // hours mode: every N flight hours, counted on aircraftSn (or all aircraft)
  everyHours?: number;
  aircraftSn?: string;
  lastDoneHours?: number; // total hours at last completion
  // date mode
  dueDate?: string; // yyyy-mm-dd
  repeat?: 'none' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';
  lastDoneAt?: number;
  notes?: string;
}

export interface ChecklistItem {
  id: string;
  text: string;
  section?: string;
}

export interface Checklist extends SyncItem {
  kind: 'checklist';
  name: string;
  items: ChecklistItem[];
  isDefault?: boolean;
}

export interface CheckRun extends SyncItem {
  kind: 'checkrun';
  checklistId: string;
  name: string;
  startedAt: number;
  ticks: { id: string; text: string; done: boolean; at?: number }[];
  flightId?: string;
  note?: string;
}

export type MediaSource = 'drone' | 'a7rv' | 'x5' | 'other';

export interface Media extends SyncItem {
  kind: 'media';
  flightId: string;
  source: MediaSource;
  type: 'photo' | 'video';
  fileName: string;
  size: number;
  takenAt: number; // UTC ms after the clock offset is applied
  rawTime?: string; // time as written by the camera
  hasZone?: boolean; // the camera wrote its own UTC offset
  lat?: number;
  lng?: number;
  altM?: number;
  durationS?: number;
  trackT?: number; // seconds into the flight
  thumbPath?: string;
  w?: number;
  h?: number;
  srt?: { t: number; lat: number; lng: number }[]; // thinned DJI telemetry for videos
}

export interface Site extends SyncItem {
  kind: 'site';
  name: string;
  lat: number;
  lng: number;
  radiusM: number;
  notes: string;
}

export interface TagDef extends SyncItem {
  kind: 'tag';
  name: string;
  color: string;
}

export type AnyItem = Flight | Battery | Aircraft | Gear | Reminder | Checklist | CheckRun | Media | Site | TagDef;

export const SYNC_FILES: Record<Kind, string> = {
  flight: 'flights.json',
  battery: 'batteries.json',
  aircraft: 'aircraft.json',
  gear: 'gear.json',
  reminder: 'reminders.json',
  checklist: 'checklists.json',
  checkrun: 'checkruns.json',
  media: 'media.json',
  site: 'sites.json',
  tag: 'tags.json',
};

/** Compact decoded track, stored as gzip JSON in the local blob store and the data repo. */
export interface Track {
  v: 1;
  hz: number;
  t: number[]; // seconds since take-off log start
  lat: number[];
  lng: number[];
  h: number[]; // height above take-off (m)
  alt: number[]; // altitude above sea level (m)
  spd: number[]; // horizontal speed (m/s)
  vs: number[]; // vertical speed (m/s, + up)
  dist: number[]; // distance from home (m)
  pct: number[]; // battery %
  volt: number[]; // pack voltage
  amp: number[]; // current (A)
  dev: number[]; // cell gap (V)
  motor: number[]; // 1 motors on
  photo: number[]; // 1 photo taken in this sample
  rec: number[]; // 1 recording video
  yaw: number[];
  gpitch: number[];
  home: { lat: number; lng: number };
  events: { t: number; text: string; level: 'tip' | 'warn' }[];
}

export function uid(prefix = ''): string {
  const a = crypto.getRandomValues(new Uint8Array(9));
  return prefix + Array.from(a, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 14);
}

export const GEAR_LABEL: Record<GearType, string> = {
  aircraft: 'Aircraft',
  controller: 'Controller',
  battery: 'Battery',
  'nd-filter': 'ND filter',
  case: 'Case',
  camera: 'Camera',
  charger: 'Charger',
  props: 'Propellers',
  other: 'Other',
};

export const SOURCE_LABEL: Record<MediaSource, string> = {
  drone: 'Mavic 4 Pro',
  a7rv: 'Sony A7R V',
  x5: 'Insta360 X5',
  other: 'Other camera',
};
