import type { UnitDef } from '../types';

/** u(id, name, symbol, factor, extras) keeps the data tables to one line per unit. */
export function u(
  id: string, name: string, symbol: string, factor: string,
  extra: Partial<Omit<UnitDef, 'id' | 'name' | 'symbol' | 'factor'>> = {},
): UnitDef {
  return { id, name, symbol, factor, ...extra };
}
