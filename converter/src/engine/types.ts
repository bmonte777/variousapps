import type { Decimal } from './decimal';

/** Exponents of: length, mass, time, current, temperature, amount, luminous intensity, angle, bit. */
export type Dim = readonly [number, number, number, number, number, number, number, number, number];

export const D = {
  none:        [0, 0, 0, 0, 0, 0, 0, 0, 0],
  length:      [1, 0, 0, 0, 0, 0, 0, 0, 0],
  area:        [2, 0, 0, 0, 0, 0, 0, 0, 0],
  volume:      [3, 0, 0, 0, 0, 0, 0, 0, 0],
  mass:        [0, 1, 0, 0, 0, 0, 0, 0, 0],
  time:        [0, 0, 1, 0, 0, 0, 0, 0, 0],
  temperature: [0, 0, 0, 0, 1, 0, 0, 0, 0],
  speed:       [1, 0, -1, 0, 0, 0, 0, 0, 0],
  pace:        [-1, 0, 1, 0, 0, 0, 0, 0, 0],
  pressure:    [-1, 1, -2, 0, 0, 0, 0, 0, 0],
  energy:      [2, 1, -2, 0, 0, 0, 0, 0, 0],
  power:       [2, 1, -3, 0, 0, 0, 0, 0, 0],
  angle:       [0, 0, 0, 0, 0, 0, 0, 1, 0],
  data:        [0, 0, 0, 0, 0, 0, 0, 0, 1],
  datarate:    [0, 0, -1, 0, 0, 0, 0, 0, 1],
  force:       [1, 1, -2, 0, 0, 0, 0, 0, 0],
  density:     [-3, 1, 0, 0, 0, 0, 0, 0, 0],
  frequency:   [0, 0, -1, 0, 0, 0, 0, 0, 0],
  acceleration:[1, 0, -2, 0, 0, 0, 0, 0, 0],
  flowvol:     [3, 0, -1, 0, 0, 0, 0, 0, 0],
  flowmass:    [0, 1, -1, 0, 0, 0, 0, 0, 0],
  dynvisc:     [-1, 1, -1, 0, 0, 0, 0, 0, 0],
  kinvisc:     [2, 0, -1, 0, 0, 0, 0, 0, 0],
  thermcond:   [1, 1, -3, 0, -1, 0, 0, 0, 0],
  specheat:    [2, 0, -2, 0, -1, 0, 0, 0, 0],
  heatflux:    [0, 1, -3, 0, 0, 0, 0, 0, 0],
  surften:     [0, 1, -2, 0, 0, 0, 0, 0, 0],
  inertia:     [2, 1, 0, 0, 0, 0, 0, 0, 0],
  current:     [0, 0, 0, 1, 0, 0, 0, 0, 0],
  voltage:     [2, 1, -3, -1, 0, 0, 0, 0, 0],
  resistance:  [2, 1, -3, -2, 0, 0, 0, 0, 0],
  conductance: [-2, -1, 3, 2, 0, 0, 0, 0, 0],
  capacitance: [-2, -1, 4, 2, 0, 0, 0, 0, 0],
  inductance:  [2, 1, -2, -2, 0, 0, 0, 0, 0],
  charge:      [0, 0, 1, 1, 0, 0, 0, 0, 0],
  efield:      [1, 1, -3, -1, 0, 0, 0, 0, 0],
  magflux:     [2, 1, -2, -1, 0, 0, 0, 0, 0],
  fluxdensity: [0, 1, -2, -1, 0, 0, 0, 0, 0],
  hfield:      [-1, 0, 0, 1, 0, 0, 0, 0, 0],
  illuminance: [-2, 0, 0, 0, 0, 0, 1, 0, 0],
  luminance:   [-2, 0, 0, 0, 0, 0, 1, 0, 0],
  luminous:    [0, 0, 0, 0, 0, 0, 1, 0, 0],
  activity:    [0, 0, -1, 0, 0, 0, 0, 0, 0],
  dose:        [2, 0, -2, 0, 0, 0, 0, 0, 0],
  exposure:    [0, -1, 1, 1, 0, 0, 0, 0, 0],
  amount:      [0, 0, 0, 0, 0, 1, 0, 0, 0],
  molarity:    [-3, 0, 0, 0, 0, 1, 0, 0, 0],
  massconc:    [-3, 1, 0, 0, 0, 0, 0, 0, 0],
} as const satisfies Record<string, Dim>;

/** Product of dimensions raised to a power (used by compound units like kg*m/s^2). */
export function mulDim(a: readonly number[], b: readonly number[], p = 1): Dim {
  return a.map((x, i) => x + b[i] * p) as unknown as Dim;
}

export function sameDim(a: Dim, b: Dim): boolean {
  return a.every((x, i) => x === b[i]);
}

/** A unit as written in the data files. Factors are exact expressions (see expr.ts). */
export interface UnitDef {
  /** Short key, unique inside its category. */
  id: string;
  name: string;
  symbol: string;
  /** value in the category's base unit = value * factor + offset */
  factor: string;
  offset?: string;
  /** For reciprocal scales such as km/L: base = 1 / (value * factor). */
  inverse?: boolean;
  /** Extra names a person might type. */
  aliases?: string[];
  /** Short tag for ambiguous names, shown next to the unit (US, UK, IT ...). */
  variant?: string;
}

export interface CategoryDef {
  id: string;
  name: string;
  group: string;
  dim: Dim;
  /** What the factors are relative to. */
  base: string;
  defaultFrom: string;
  defaultTo: string;
  units: UnitDef[];
}

export interface Unit extends UnitDef {
  /** Full id: "category.id" */
  uid: string;
  category: string;
  dim: Dim;
  f: Decimal;
  o: Decimal;
}

export interface Category extends Omit<CategoryDef, 'units'> {
  units: Unit[];
}
