/**
 * Terrain heights. Primary: MapTiler terrain-rgb tiles (finer than global 90 m data) — the app
 * downloads the tile image and hands the RGBA pixels here. Fallback: Open-Meteo elevation API.
 */
import type { LatLon } from './types';

export const maptilerTerrainUrl = (z: number, x: number, y: number, key: string) =>
  `https://api.maptiler.com/tiles/terrain-rgb-v2/${z}/${x}/${y}.webp?key=${encodeURIComponent(key)}`;

/** Tile and pixel for a point at zoom z (512-px tiles as served by terrain-rgb-v2). */
export function tileFor(p: LatLon, z: number, tileSize = 512) {
  const n = 2 ** z;
  const xf = ((p.lon + 180) / 360) * n;
  const lr = (p.lat * Math.PI) / 180;
  const yf = ((1 - Math.log(Math.tan(lr) + 1 / Math.cos(lr)) / Math.PI) / 2) * n;
  const x = Math.floor(xf), y = Math.floor(yf);
  return { x, y, z, px: Math.min(tileSize - 1, Math.floor((xf - x) * tileSize)), py: Math.min(tileSize - 1, Math.floor((yf - y) * tileSize)) };
}

/** Mapbox/MapTiler terrain-rgb decoding. */
export const decodeTerrainRgb = (r: number, g: number, b: number) => -10000 + (r * 65536 + g * 256 + b) * 0.1;

/** Elevation from RGBA pixel data of one tile. */
export function elevationFromPixels(rgba: Uint8ClampedArray | Uint8Array, tileSize: number, px: number, py: number): number {
  const i = (py * tileSize + px) * 4;
  return decodeTerrainRgb(rgba[i], rgba[i + 1], rgba[i + 2]);
}

export const openMeteoElevationUrl = (pts: LatLon[]) =>
  `https://api.open-meteo.com/v1/elevation?latitude=${pts.map((p) => p.lat.toFixed(6)).join(',')}&longitude=${pts.map((p) => p.lon.toFixed(6)).join(',')}`;

export const parseOpenMeteoElevation = (j: { elevation: number[] }) => j.elevation;
