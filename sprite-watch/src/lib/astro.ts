// Low-precision sun and moon positions (good to a fraction of a degree) — plenty for deciding
// whether the sky is dark enough and whether moonlight will wash out a faint red sprite.

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;
const J1970 = 2_440_588;
const J2000 = 2_451_545;
const OBLIQUITY = RAD * 23.4397;
const SUN_DIST_KM = 149_598_000;
const EARTH_R_KM = 6371;

export interface SkyPos {
  /** altitude above the horizon in degrees (negative = below) */
  altDeg: number;
  /** compass azimuth in degrees, 0 = north, 90 = east */
  azDeg: number;
}

export interface MoonInfo extends SkyPos {
  /** illuminated fraction of the disc, 0 (new) to 1 (full) */
  illumination: number;
}

function toDays(ms: number): number {
  return ms / DAY_MS - 0.5 + J1970 - J2000;
}

function rightAscension(l: number, b: number): number {
  return Math.atan2(Math.sin(l) * Math.cos(OBLIQUITY) - Math.tan(b) * Math.sin(OBLIQUITY), Math.cos(l));
}

function declination(l: number, b: number): number {
  return Math.asin(Math.sin(b) * Math.cos(OBLIQUITY) + Math.cos(b) * Math.sin(OBLIQUITY) * Math.sin(l));
}

function siderealTime(d: number, lw: number): number {
  return RAD * (280.16 + 360.9856235 * d) - lw;
}

function altitudeRad(h: number, phi: number, dec: number): number {
  return Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(h));
}

/** azimuth measured from south, west positive */
function azimuthFromSouth(h: number, phi: number, dec: number): number {
  return Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi));
}

function toCompass(azFromSouthRad: number): number {
  return (((azFromSouthRad / RAD + 180) % 360) + 360) % 360;
}

function sunCoords(d: number): { dec: number; ra: number } {
  const M = RAD * (357.5291 + 0.98560028 * d);
  const C = RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  const L = M + C + RAD * 102.9372 + Math.PI;
  return { dec: declination(L, 0), ra: rightAscension(L, 0) };
}

function moonCoords(d: number): { ra: number; dec: number; dist: number } {
  const L = RAD * (218.316 + 13.176396 * d);
  const M = RAD * (134.963 + 13.064993 * d);
  const F = RAD * (93.272 + 13.22935 * d);
  const l = L + RAD * 6.289 * Math.sin(M);
  const b = RAD * 5.128 * Math.sin(F);
  return { ra: rightAscension(l, b), dec: declination(l, b), dist: 385_001 - 20_905 * Math.cos(M) };
}

export function sunPosition(ms: number, latDeg: number, lonDeg: number): SkyPos {
  const d = toDays(ms);
  const lw = RAD * -lonDeg;
  const phi = RAD * latDeg;
  const c = sunCoords(d);
  const H = siderealTime(d, lw) - c.ra;
  return { altDeg: altitudeRad(H, phi, c.dec) / RAD, azDeg: toCompass(azimuthFromSouth(H, phi, c.dec)) };
}

export function moonPosition(ms: number, latDeg: number, lonDeg: number): MoonInfo {
  const d = toDays(ms);
  const lw = RAD * -lonDeg;
  const phi = RAD * latDeg;
  const m = moonCoords(d);
  const H = siderealTime(d, lw) - m.ra;
  let alt = altitudeRad(H, phi, m.dec);
  alt -= Math.asin(EARTH_R_KM / m.dist) * Math.cos(alt); // parallax matters for the moon

  const s = sunCoords(d);
  const phase = Math.acos(
    Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra),
  );
  const inc = Math.atan2(SUN_DIST_KM * Math.sin(phase), m.dist - SUN_DIST_KM * Math.cos(phase));
  return {
    altDeg: alt / RAD,
    azDeg: toCompass(azimuthFromSouth(H, phi, m.dec)),
    illumination: (1 + Math.cos(inc)) / 2,
  };
}

function smoothstep(x: number, a: number, b: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** 0 in daylight and twilight, 1 once the sky is properly dark (sun 15° or more below the horizon). */
export function darknessFactor(sunAltDeg: number): number {
  return smoothstep(-sunAltDeg, 6, 15);
}

/** 1 with no moon in the sky, falling towards ~0.45 for a high full moon. */
export function moonFactor(moon: MoonInfo): number {
  const up = smoothstep(moon.altDeg, -2, 25);
  return 1 - 0.55 * moon.illumination * up;
}
