import type { Decimal } from './decimal';

/** Exponents of: length, mass, time, current, temperature, amount, luminous intensity, angle, bit. */
export type Dim = readonly [number, number, number, number, number, number, number, number, number];

export const D = {
  length:      [1, 0, 0, 0, 0, 0, 0, 0, 0],
  area:        [2, 0, 0, 0, 0, 0, 0, 0, 0],
  volume:      [3, 0, 0, 0, 0, 0, 0, 0, 0],
  mass:        [0, 1, 0, 0, 0, 0, 0, 0, 0],
  time:        [0, 0, 1, 0, 0, 0, 0, 0, 0],
  temperature: [0, 0, 0, 0, 1, 0, 0, 0, 0],
  speed:       [1, 0, -1, 0, 0, 0, 0, 0, 0],
  pressure:    [-1, 1, -2, 0, 0, 0, 0, 0, 0],
  energy:      [2, 1, -2, 0, 0, 0, 0, 0, 0],
  power:       [2, 1, -3, 0, 0, 0, 0, 0, 0],
  angle:       [0, 0, 0, 0, 0, 0, 0, 1, 0],
  data:        [0, 0, 0, 0, 0, 0, 0, 0, 1],
} as const satisfies Record<string, Dim>;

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
