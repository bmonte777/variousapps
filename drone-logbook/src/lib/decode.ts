// Turns dji-log-parser frames into a compact track plus flight statistics.
// Pure TypeScript with no DOM or app imports, so it runs in the worker and in the Node test.

export interface FrameLike {
  custom: { dateTime: string };
  osd: {
    flyTime: number;
    latitude: number;
    longitude: number;
    height: number;
    altitude: number;
    xSpeed: number;
    ySpeed: number;
    zSpeed: number;
    yaw: number;
    isMotorOn: boolean;
    isOnGround?: boolean;
    gpsNum?: number;
  };
  gimbal: { pitch: number; yaw: number };
  camera: { isPhoto: boolean; isVideo: boolean };
  battery: {
    chargeLevel: number;
    voltage: number;
    current: number;
    fullCapacity: number;
    cellNum: number;
    isCellVoltageEstimated: boolean;
    cellVoltages: number[];
    cellVoltageDeviation: number;
    temperature: number;
  };
  home: { latitude: number; longitude: number; altitude: number; isHomeRecord: boolean };
  recover: { aircraftName: string; aircraftSn: string; cameraSn: string; rcSn: string; batterySn: string; appVersion: string };
  app: { tip: string; warn: string };
}

export interface DetailsLike {
  subStreet: string;
  street: string;
  city: string;
  area: string;
  startTime: string;
  longitude: number;
  latitude: number;
  totalDistance: number;
  totalTime: number;
  maxHeight: number;
  maxHorizontalSpeed: number;
  captureNum: number;
  videoTime: number;
  takeOffAltitude: number;
  productType: unknown;
  aircraftName: string;
  aircraftSn: string;
  cameraSn: string;
  rcSn: string;
  batterySn: string;
  appVersion: string;
}

export interface RecordLike {
  type: string;
  content: Record<string, unknown>;
}

export interface DecodedTrack {
  v: 1;
  hz: number;
  t: number[];
  lat: number[];
  lng: number[];
  h: number[];
  alt: number[];
  spd: number[];
  vs: number[];
  dist: number[];
  pct: number[];
  volt: number[];
  amp: number[];
  dev: number[];
  motor: number[];
  photo: number[];
  rec: number[];
  yaw: number[];
  gpitch: number[];
  home: { lat: number; lng: number };
  events: { t: number; text: string; level: 'tip' | 'warn' }[];
}

export interface DecodedSummary {
  logVersion: number;
  startTime: number;
  durationS: number;
  motorS: number;
  distanceM: number;
  maxHeightM: number;
  maxAltitudeM: number;
  maxDistHomeM: number;
  maxSpeedMs: number;
  maxClimbMs: number;
  takeoff: { lat: number; lng: number; altM: number };
  landing?: { lat: number; lng: number };
  logPlace: string;
  aircraftName: string;
  aircraftSn: string;
  product: string;
  rcSn: string;
  cameraSn: string;
  appVersion: string;
  photoCount: number;
  videoS: number;
  battery: {
    sn: string;
    startPct: number;
    endPct: number;
    startV: number;
    minV: number;
    minCellV: number;
    maxCellDev: number;
    cellNum: number;
    cellsEstimated: boolean;
    sagV: number;
    irMilliOhm: number;
    cycles?: number;
    tempMin: number;
    tempMax: number;
    fullCapacity?: number;
  };
  preview: [number, number][];
  warnings: string[];
}

const R = 6371008.8;
function hav(lat1: number, lng1: number, lat2: number, lng2: number) {
  const r = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lng2 - lng1) * r) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

const validGps = (lat: number, lng: number) => isFinite(lat) && isFinite(lng) && Math.abs(lat) > 0.0001 && Math.abs(lng) > 0.0001 && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r6 = (v: number) => Math.round(v * 1e6) / 1e6;

function cleanSn(s: string | undefined): string {
  const v = String(s || '').replace(/[^\x20-\x7E]/g, '').trim();
  if (!v || /^0+$/.test(v)) return '';
  return v;
}

function productName(p: unknown): string {
  if (typeof p === 'string') return p.replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/([0-9])([A-Z][a-z])/g, '$1 $2');
  if (p && typeof p === 'object' && 'Unknown' in (p as Record<string, unknown>)) {
    const n = Number((p as Record<string, unknown>).Unknown);
    // Product ids newer than the parser's table.
    const known: Record<number, string> = { 0: 'Unknown' };
    return known[n] || `DJI product ${n}`;
  }
  return 'Unknown';
}

/** Build the compact track (≈2 Hz) and every statistic the app shows. */
export function buildFlight(version: number, details: DetailsLike, frames: FrameLike[], records: RecordLike[] | null, hz = 2): { summary: DecodedSummary; track: DecodedTrack } {
  const warnings: string[] = [];
  const startIso = details.startTime;
  let t0 = Date.parse(startIso);
  const firstDt = frames.find((f) => f.custom?.dateTime && Date.parse(f.custom.dateTime) > 946684800000);
  if (firstDt) t0 = Date.parse(firstDt.custom.dateTime);
  if (!isFinite(t0)) t0 = Date.now();

  const tr: DecodedTrack = {
    v: 1,
    hz,
    t: [],
    lat: [],
    lng: [],
    h: [],
    alt: [],
    spd: [],
    vs: [],
    dist: [],
    pct: [],
    volt: [],
    amp: [],
    dev: [],
    motor: [],
    photo: [],
    rec: [],
    yaw: [],
    gpitch: [],
    home: { lat: 0, lng: 0 },
    events: [],
  };

  // Home point: the recorded one if present, else first valid GPS fix.
  let homeLat = 0;
  let homeLng = 0;
  for (const f of frames) {
    if (f.home?.isHomeRecord && validGps(f.home.latitude, f.home.longitude)) {
      homeLat = f.home.latitude;
      homeLng = f.home.longitude;
      break;
    }
  }
  if (!homeLat) {
    const g = frames.find((f) => validGps(f.osd.latitude, f.osd.longitude));
    if (g) {
      homeLat = g.osd.latitude;
      homeLng = g.osd.longitude;
    } else if (validGps(details.latitude, details.longitude)) {
      homeLat = details.latitude;
      homeLng = details.longitude;
    }
  }
  tr.home = { lat: r6(homeLat), lng: r6(homeLng) };

  const step = 1 / hz;
  let lastKeptT = -Infinity;
  let photoPending = 0;
  let recPending = 0;
  let distanceM = 0;
  let maxHeight = 0;
  let maxAlt = -Infinity;
  let maxDist = 0;
  let maxSpd = 0;
  let maxClimb = 0;
  let motorS = 0;
  let photos = 0;
  let lastTip = '';
  let lastWarn = '';
  let prevLat = 0;
  let prevLng = 0;
  let prevT = 0;
  let prevFrameT = 0;
  let wasPhoto = false;

  // Battery
  let startPct = -1;
  let endPct = 0;
  let startV = 0;
  let minV = Infinity;
  let minCellV = Infinity;
  let maxDev = 0;
  let cellNum = 0;
  let estimated = true;
  let tMin = Infinity;
  let tMax = -Infinity;
  let fullCap = 0;
  let batSn = '';
  let restV: number[] = [];
  let restI: number[] = [];
  const loadSamples: { v: number; i: number; t: number }[] = [];
  let takeoffT = -1;
  let maxFly = 0;
  let aircraftName = details.aircraftName || '';
  let aircraftSn = cleanSn(details.aircraftSn);
  let rcSn = cleanSn(details.rcSn);
  let cameraSn = cleanSn(details.cameraSn);
  let appVersion = details.appVersion || '';

  for (const f of frames) {
    const ft = f.custom?.dateTime ? (Date.parse(f.custom.dateTime) - t0) / 1000 : prevFrameT + 0.1;
    const t = isFinite(ft) && ft >= prevFrameT - 5 ? ft : prevFrameT + 0.1;
    const dtFrame = Math.max(0, Math.min(1, t - prevFrameT));
    prevFrameT = t;
    const o = f.osd;
    const b = f.battery;
    if (f.recover) {
      if (f.recover.batterySn) batSn = cleanSn(f.recover.batterySn) || batSn;
      if (f.recover.aircraftName) aircraftName = f.recover.aircraftName;
      if (f.recover.aircraftSn) aircraftSn = cleanSn(f.recover.aircraftSn) || aircraftSn;
      if (f.recover.rcSn) rcSn = cleanSn(f.recover.rcSn) || rcSn;
      if (f.recover.cameraSn) cameraSn = cleanSn(f.recover.cameraSn) || cameraSn;
      if (f.recover.appVersion) appVersion = f.recover.appVersion;
    }
    if (o.flyTime > maxFly) maxFly = o.flyTime;
    if (o.isMotorOn) motorS += dtFrame;
    if (o.isMotorOn && takeoffT < 0) takeoffT = t;

    // photo counting: isPhoto is an event flag (true on the frame the shutter fired)
    if (f.camera?.isPhoto && !wasPhoto) {
      photos++;
      photoPending = 1;
    }
    wasPhoto = !!f.camera?.isPhoto;
    if (f.camera?.isVideo) recPending = 1;

    // battery
    if (b && b.chargeLevel > 0) {
      if (startPct < 0) startPct = b.chargeLevel;
      endPct = b.chargeLevel;
    }
    if (b && b.voltage > 1) {
      if (!startV) startV = b.voltage;
      if (o.isMotorOn && b.voltage < minV) minV = b.voltage;
      if (!o.isMotorOn && takeoffT < 0 && Math.abs(b.current) < 2) {
        restV.push(b.voltage);
        restI.push(Math.abs(b.current));
      }
      if (o.isMotorOn && takeoffT >= 0 && t - takeoffT < 150 && t - takeoffT > 5) loadSamples.push({ v: b.voltage, i: Math.abs(b.current), t });
    }
    if (b) {
      if (b.cellNum) cellNum = b.cellNum;
      if (b.fullCapacity) fullCap = b.fullCapacity;
      if (!b.isCellVoltageEstimated && b.cellVoltages?.length) {
        const cells = b.cellVoltages.filter((v) => v > 2 && v < 5);
        if (cells.length >= 2) {
          estimated = false;
          const lo = Math.min(...cells);
          if (o.isMotorOn && lo < minCellV) minCellV = lo;
          const dev = Math.max(...cells) - lo;
          if (o.isMotorOn && dev > maxDev && dev < 1.5) maxDev = dev;
        }
      }
      if (b.temperature && b.temperature > -40 && b.temperature < 90) {
        if (b.temperature < tMin) tMin = b.temperature;
        if (b.temperature > tMax) tMax = b.temperature;
      }
    }

    // events
    const tip = f.app?.tip || '';
    const warn = f.app?.warn || '';
    if (tip && tip !== lastTip) tr.events.push({ t: r1(t), text: tip.trim(), level: 'tip' });
    if (warn && warn !== lastWarn) tr.events.push({ t: r1(t), text: warn.trim(), level: 'warn' });
    if (tip) lastTip = tip;
    if (warn) lastWarn = warn;

    if (!validGps(o.latitude, o.longitude)) continue;
    const hs = Math.hypot(o.xSpeed || 0, o.ySpeed || 0);
    if (o.isMotorOn && hs > maxSpd && hs < 60) maxSpd = hs;
    if (o.height > maxHeight && o.height < 2000) maxHeight = o.height;
    if (o.altitude > maxAlt && o.altitude < 9000) maxAlt = o.altitude;
    const dh = homeLat ? hav(homeLat, homeLng, o.latitude, o.longitude) : 0;
    if (dh > maxDist && dh < 50000) maxDist = dh;

    if (t - lastKeptT < step - 0.02) continue;
    // distance flown along the 2 Hz track, only while airborne
    if (tr.t.length && o.isMotorOn) {
      const d = hav(prevLat, prevLng, o.latitude, o.longitude);
      const dt = t - prevT;
      if (d < 80 * Math.max(dt, 0.5)) distanceM += d;
    }
    const vs = tr.t.length ? (o.height - tr.h[tr.h.length - 1]) / Math.max(0.1, t - prevT) : 0;
    if (o.isMotorOn && vs > maxClimb && vs < 30) maxClimb = vs;
    prevLat = o.latitude;
    prevLng = o.longitude;
    prevT = t;
    lastKeptT = t;
    tr.t.push(r1(t));
    tr.lat.push(r6(o.latitude));
    tr.lng.push(r6(o.longitude));
    tr.h.push(r1(o.height));
    tr.alt.push(r1(o.altitude));
    tr.spd.push(r1(hs));
    tr.vs.push(r1(vs));
    tr.dist.push(Math.round(dh));
    tr.pct.push(b?.chargeLevel || 0);
    tr.volt.push(r2(b?.voltage || 0));
    tr.amp.push(r1(b?.current || 0));
    tr.dev.push(b && !b.isCellVoltageEstimated ? r3(b.cellVoltageDeviation || 0) : 0);
    tr.motor.push(o.isMotorOn ? 1 : 0);
    tr.photo.push(photoPending);
    tr.rec.push(recPending);
    tr.yaw.push(Math.round(o.yaw || 0));
    tr.gpitch.push(Math.round(f.gimbal?.pitch || 0));
    photoPending = 0;
    recPending = 0;
  }

  // Sag / internal resistance: rest voltage before take-off vs. heaviest load in the first minutes.
  let sagV = 0;
  let ir = 0;
  if (!restV.length && startV) {
    // Logs that start with motors already spinning: the first reading is the closest to rest.
    restV = [startV];
    restI = [0];
  }
  if (restV.length && loadSamples.length >= 3) {
    restV = restV.slice(-30);
    restI = restI.slice(-30);
    const vRest = median(restV);
    const iRest = median(restI);
    const hasCurrent = loadSamples.some((x) => x.i > 1);
    // heaviest load (highest current) — or, without current data, the deepest voltage dip
    const top = hasCurrent
      ? [...loadSamples].sort((a, b) => b.i - a.i).slice(0, Math.max(3, Math.floor(loadSamples.length * 0.1)))
      : [...loadSamples].sort((a, b) => a.v - b.v).slice(0, Math.max(3, Math.floor(loadSamples.length * 0.1)));
    const vLoad = median(top.map((x) => x.v));
    const iLoad = median(top.map((x) => x.i));
    sagV = Math.max(0, vRest - vLoad);
    if (hasCurrent && iLoad - iRest > 2 && cellNum > 0) ir = ((vRest - vLoad) / (iLoad - iRest) / cellNum) * 1000;
    if (!isFinite(ir) || ir < 0 || ir > 500) ir = 0;
  }

  let cycles: number | undefined;
  if (records) {
    for (const r of records) {
      if (r.type === 'CenterBattery') {
        const n = Number(r.content.numberOfDischarges);
        if (isFinite(n) && n > 0 && n < 5000) cycles = Math.max(cycles || 0, n);
      }
    }
  }

  const n = tr.t.length;
  if (!n) warnings.push('No GPS positions in this log — the map and distance are empty.');
  const takeoffIdx = Math.max(0, tr.motor.indexOf(1));
  const landingIdx = (() => {
    for (let i = n - 1; i >= 0; i--) if (tr.motor[i]) return i;
    return n - 1;
  })();

  // List preview: ~60 points
  const preview: [number, number][] = [];
  const pStep = Math.max(1, Math.floor(n / 60));
  for (let i = 0; i < n; i += pStep) preview.push([tr.lng[i], tr.lat[i]]);
  if (n) preview.push([tr.lng[n - 1], tr.lat[n - 1]]);

  const logPlace = [details.subStreet, details.street, details.city, details.area]
    .map((s) => String(s || '').trim())
    .filter((s, i, a) => s && !/^(map loading|loading|unknown|null)$/i.test(s) && a.indexOf(s) === i)
    .slice(-2)
    .join(', ');

  // DJI's own total is the most reliable; older logs carry a cumulative flyTime.
  const span = n ? tr.t[n - 1] - tr.t[0] : 0;
  const durationS = details.totalTime > 0 && details.totalTime < 6 * 3600 ? details.totalTime : Math.min(maxFly || span, span || maxFly);

  const summary: DecodedSummary = {
    logVersion: version,
    startTime: t0,
    durationS: r1(durationS),
    motorS: Math.round(motorS),
    distanceM: Math.round(distanceM || details.totalDistance || 0),
    maxHeightM: r1(maxHeight || details.maxHeight || 0),
    maxAltitudeM: r1(isFinite(maxAlt) ? maxAlt : 0),
    maxDistHomeM: Math.round(maxDist),
    maxSpeedMs: r1(maxSpd || details.maxHorizontalSpeed || 0),
    maxClimbMs: r1(maxClimb),
    takeoff: n ? { lat: tr.lat[takeoffIdx], lng: tr.lng[takeoffIdx], altM: r1(tr.alt[takeoffIdx] - tr.h[takeoffIdx]) } : { lat: homeLat, lng: homeLng, altM: details.takeOffAltitude || 0 },
    landing: n ? { lat: tr.lat[landingIdx], lng: tr.lng[landingIdx] } : undefined,
    logPlace,
    aircraftName: aircraftName.trim(),
    aircraftSn,
    product: productName(details.productType),
    rcSn,
    cameraSn,
    appVersion,
    photoCount: Math.max(photos, details.captureNum || 0),
    videoS: Math.round((details.videoTime || 0) > 100000 ? details.videoTime / 1000 : details.videoTime || 0),
    battery: {
      sn: batSn || cleanSn(details.batterySn),
      startPct: Math.max(0, startPct),
      endPct,
      startV: r2(startV),
      minV: r2(isFinite(minV) ? minV : 0),
      minCellV: estimated || !isFinite(minCellV) ? 0 : r3(minCellV),
      maxCellDev: estimated ? 0 : r3(maxDev),
      cellNum,
      cellsEstimated: estimated,
      sagV: r2(sagV),
      irMilliOhm: Math.round(ir * 10) / 10,
      cycles,
      tempMin: isFinite(tMin) ? r1(tMin) : 0,
      tempMax: isFinite(tMax) ? r1(tMax) : 0,
      fullCapacity: fullCap || undefined,
    },
    preview,
    warnings,
  };
  return { summary, track: tr };
}

function median(a: number[]): number {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
