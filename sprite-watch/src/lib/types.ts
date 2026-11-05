import type { LatLon } from './geo.ts';

export interface GridPoint extends LatLon {
  /** cell index towards the north (0 = observer) */
  i: number;
  /** cell index towards the east (0 = observer) */
  j: number;
  distKm: number;
}

export interface GridSpec {
  center: LatLon;
  radiusKm: number;
  stepKm: number;
  /** half-width of the square grid in cells */
  n: number;
  points: GridPoint[];
}

/** One forecast cell: hourly series, aligned with Forecast.times. null = the model had no value. */
export interface CellSeries {
  cape: (number | null)[];
  li: (number | null)[];
  precip: (number | null)[];
  showers: (number | null)[];
  total: (number | null)[];
  low: (number | null)[];
  mid: (number | null)[];
  high: (number | null)[];
}

export interface Forecast {
  fetchedAt: number;
  model: string;
  /** unix seconds, UTC, one per hour */
  times: number[];
  grid: GridSpec;
  /** aligned with grid.points */
  cells: CellSeries[];
}

export interface Cluster {
  id: number;
  /** indices into grid.points */
  cells: number[];
  areaKm2: number;
  centroid: LatLon;
  distKm: number;
  bearingDeg: number;
  maxCape: number;
  meanIntensity: number;
  maxIntensity: number;
  /** share of the rain shield around the core that is steady (stratiform) rain */
  stratiform: number;
  /** share of high cloud over the cluster, 0..1 */
  coldTop: number;
  /** 0..100 — how favourable the storm itself looks for sprites */
  potential: number;
  /** elevation (degrees above the horizon) of the 50 km and 85 km sprite heights over the cluster */
  elevLowDeg: number;
  elevHighDeg: number;
  /** 0..1 — how clear the sky is between the observer and this cluster */
  clarity: number;
  /** 0..100 — how well you could see sprites over this cluster from the observer's spot */
  viewing: number;
  /** 0..100 — combined chance that you can photograph one */
  overall: number;
  inRange: boolean;
}

export interface HourResult {
  /** unix seconds */
  t: number;
  sunAltDeg: number;
  moonAltDeg: number;
  moonIllum: number;
  /** 0..1 */
  dark: number;
  /** 0..1 */
  moonFactor: number;
  /** 0..1 clear sky towards the storms */
  clarity: number;
  clusters: Cluster[];
  best: Cluster | null;
  /** best storm potential in range (0..100) */
  potential: number;
  viewing: number;
  overall: number;
}

export interface Analysis {
  hours: HourResult[];
}

export interface Window {
  start: number;
  end: number;
  peak: number;
  peakAt: number;
  bearingDeg: number;
  distKm: number;
}
