import { Decimal } from './decimal';
import { sameDim, type Unit } from './types';

export class ConversionError extends Error {}

export function toBase(v: Decimal, u: Unit): Decimal {
  if (u.inverse) return new Decimal(1).div(v.mul(u.f));
  return v.mul(u.f).add(u.o);
}

export function fromBase(b: Decimal, u: Unit): Decimal {
  if (u.inverse) return new Decimal(1).div(b.mul(u.f));
  return b.sub(u.o).div(u.f);
}

export function convert(value: Decimal.Value, from: Unit, to: Unit): Decimal {
  if (!sameDim(from.dim, to.dim)) {
    throw new ConversionError(`${from.name} cannot be converted to ${to.name}.`);
  }
  return fromBase(toBase(new Decimal(value), from), to);
}
