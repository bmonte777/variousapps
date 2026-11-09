import { Decimal } from './decimal';
import type { Unit } from './types';

export interface Prefix { name: string; symbol: string; exp: number }

export const PREFIXES: Prefix[] = [
  { name: 'quetta', symbol: 'Q', exp: 30 }, { name: 'ronna', symbol: 'R', exp: 27 }, { name: 'yotta', symbol: 'Y', exp: 24 },
  { name: 'zetta', symbol: 'Z', exp: 21 }, { name: 'exa', symbol: 'E', exp: 18 }, { name: 'peta', symbol: 'P', exp: 15 },
  { name: 'tera', symbol: 'T', exp: 12 }, { name: 'giga', symbol: 'G', exp: 9 }, { name: 'mega', symbol: 'M', exp: 6 },
  { name: 'kilo', symbol: 'k', exp: 3 }, { name: 'hecto', symbol: 'h', exp: 2 }, { name: 'deca', symbol: 'da', exp: 1 },
  { name: 'deci', symbol: 'd', exp: -1 }, { name: 'centi', symbol: 'c', exp: -2 }, { name: 'milli', symbol: 'm', exp: -3 },
  { name: 'micro', symbol: 'µ', exp: -6 }, { name: 'nano', symbol: 'n', exp: -9 }, { name: 'pico', symbol: 'p', exp: -12 },
  { name: 'femto', symbol: 'f', exp: -15 }, { name: 'atto', symbol: 'a', exp: -18 }, { name: 'zepto', symbol: 'z', exp: -21 },
  { name: 'yocto', symbol: 'y', exp: -24 }, { name: 'ronto', symbol: 'r', exp: -27 }, { name: 'quecto', symbol: 'q', exp: -30 },
];

/** Units that take SI prefixes when a person types one the tables do not list (e.g. "GN" or "microlitre"). */
export const PREFIXABLE = new Set([
  'length.m', 'mass.g', 'time.s', 'volume.l', 'pressure.pa', 'pressure.bar', 'energy.j', 'energy.ev', 'energy.wh',
  'power.w', 'force.n', 'frequency.hz', 'current.a', 'voltage.v', 'resistance.ohm', 'conductance.s', 'capacitance.f',
  'inductance.h', 'charge.c', 'fluxdensity.t', 'magflux.wb', 'illuminance.lx', 'lumflux.lm', 'lumint.cd', 'activity.bq',
  'absdose.gy', 'eqdose.sv', 'amount.mol', 'temperature.k', 'angle.rad', 'molarity.moll', 'torque.nm',
]);

export function prefixed(base: Unit, p: Prefix): Unit {
  return {
    ...base,
    id: `${base.id}~${p.symbol}`,
    uid: `${base.uid}~${p.symbol}`,
    name: `${p.name}${base.name}`,
    symbol: `${p.symbol}${base.symbol}`,
    aliases: undefined,
    variant: undefined,
    f: base.f.mul(new Decimal(10).pow(p.exp)),
  };
}
