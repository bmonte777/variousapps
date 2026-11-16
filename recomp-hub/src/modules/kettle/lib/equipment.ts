// What the user owns, what can be used where, and the load "ladders" progression climbs.

import type { EquipKind, EquipmentSet, Exercise, Load, Place } from './models.ts';

export function dumbbellWeights(eq: EquipmentSet): number[] {
  const d = eq.dumbbells;
  if (d.mode === 'fixed') return [...new Set(d.fixed.filter((w) => w > 0))].sort((a, b) => a - b);
  if (d.mode === 'adjustable') {
    const out: number[] = [];
    const step = d.step > 0 ? d.step : 2.5;
    for (let w = d.min; w <= d.max + 1e-6 && out.length < 200; w += step) out.push(Math.round(w * 100) / 100);
    return out;
  }
  return [];
}

export function owns(eq: EquipmentSet, kind: EquipKind): boolean {
  switch (kind) {
    case 'bodyweight':
      return true;
    case 'kettlebell':
      return eq.kettlebells.length > 0;
    case 'dumbbell':
      return dumbbellWeights(eq).length > 0;
    case 'band':
      return eq.bands.length > 0;
    case 'trx':
      return eq.trx.owned;
    case 'rope':
      return eq.ropes.length > 0;
  }
}

/** Equipment that comes along outdoors (what you'd carry). */
export function carried(eq: EquipmentSet, kind: EquipKind): boolean {
  switch (kind) {
    case 'bodyweight':
      return true;
    case 'kettlebell':
      return eq.kbCarry;
    case 'dumbbell':
      return eq.dumbbells.carry;
    case 'band':
      return eq.bands.some((b) => b.carry);
    case 'trx':
      return eq.trx.carry;
    case 'rope':
      return eq.ropes.some((r) => r.carry);
  }
}

export function usableKinds(eq: EquipmentSet, place: Place): EquipKind[] {
  return (['kettlebell', 'dumbbell', 'band', 'trx', 'rope', 'bodyweight'] as EquipKind[]).filter((k) => owns(eq, k) && (place === 'home' || carried(eq, k)));
}

function trxAnchorFor(eq: EquipmentSet, place: Place): boolean {
  if (!eq.trx.owned) return false;
  if (!eq.trx.anchors.length) return place === 'home'; // assume a door anchor at home
  return eq.trx.anchors.some((a) => a.place === 'both' || a.place === place);
}

/** Can this exercise be done with what is owned, at this place? */
export function canDo(ex: Exercise, eq: EquipmentSet, place: Place): boolean {
  if (!owns(eq, ex.equipment)) return false;
  if (place === 'outdoors' && !carried(eq, ex.equipment)) return false;
  if (ex.equipment === 'trx' && !trxAnchorFor(eq, place)) return false;
  if (ex.load !== 'none' && !ladder(eq, ex, place).length) return false;
  return true;
}

export interface Rung {
  load: Load;
  value: number; // comparable size: kg, or band resistance, or rope weight
}

/** The loads available for an exercise, lightest first. */
export function ladder(eq: EquipmentSet, ex: Exercise, place: Place = 'home'): Rung[] {
  switch (ex.load) {
    case 'weight':
      if (ex.equipment === 'kettlebell') return [...new Set(eq.kettlebells)].sort((a, b) => a - b).map((kg) => ({ load: { kg }, value: kg }));
      if (ex.equipment === 'dumbbell') return dumbbellWeights(eq).map((kg) => ({ load: { kg }, value: kg }));
      return [];
    case 'band':
      return eq.bands
        .filter((b) => place === 'home' || b.carry)
        .sort((a, b) => a.kg - b.kg)
        .map((b) => ({ load: { bandId: b.id }, value: b.kg }));
    case 'rope':
      return eq.ropes
        .filter((r) => place === 'home' || r.carry)
        .sort((a, b) => a.kg - b.kg)
        .map((r) => ({ load: { ropeId: r.id }, value: r.kg }));
    default:
      return [];
  }
}

export function sameLoad(a?: Load, b?: Load): boolean {
  if (!a || !b) return !a && !b;
  return a.kg === b.kg && a.bandId === b.bandId && a.ropeId === b.ropeId;
}

export function rungIndex(rungs: Rung[], load?: Load): number {
  if (!load) return -1;
  const i = rungs.findIndex((r) => sameLoad(r.load, load));
  if (i >= 0) return i;
  // a weight no longer owned: nearest lighter one
  if (load.kg != null) {
    let best = -1;
    rungs.forEach((r, k) => {
      if (r.value <= (load.kg as number) + 1e-6) best = k;
    });
    return best >= 0 ? best : 0;
  }
  return -1;
}

export function startLoad(eq: EquipmentSet, ex: Exercise, place: Place): Load | undefined {
  const r = ladder(eq, ex, place);
  if (!r.length) return undefined;
  return r[Math.floor(Math.max(0, Math.min(1, ex.level)) * (r.length - 1) + 1e-9)].load; // start on the lighter side
}

export function loadValue(eq: EquipmentSet, load?: Load): number {
  if (!load) return 0;
  if (load.kg != null) return load.kg;
  if (load.bandId) return eq.bands.find((b) => b.id === load.bandId)?.kg ?? 0;
  if (load.ropeId) return eq.ropes.find((r) => r.id === load.ropeId)?.kg ?? 0;
  return 0;
}

export function fmtKg(kg: number): string {
  return `${Number.isInteger(kg) ? kg : kg.toFixed(kg * 10 === Math.round(kg * 10) ? 1 : 2)} kg`;
}

export function loadLabel(eq: EquipmentSet, load?: Load, ex?: Exercise): string {
  if (!load) return ex?.load === 'none' || !ex ? 'Bodyweight' : '';
  if (load.kg != null) return ex?.equipment === 'dumbbell' ? `${fmtKg(load.kg)} each` : fmtKg(load.kg);
  if (load.bandId) {
    const b = eq.bands.find((x) => x.id === load.bandId);
    return b ? `${b.colour} band` : 'Band';
  }
  if (load.ropeId) {
    const r = eq.ropes.find((x) => x.id === load.ropeId);
    return r ? (r.label || fmtKg(r.kg) + ' rope') : 'Rope';
  }
  return '';
}

export const BAND_COLOURS: { colour: string; hex: string; kg: number }[] = [
  { colour: 'Yellow', hex: '#F2C200', kg: 7 },
  { colour: 'Red', hex: '#D7263D', kg: 14 },
  { colour: 'Green', hex: '#2E9E4F', kg: 20 },
  { colour: 'Blue', hex: '#1E5BD8', kg: 27 },
  { colour: 'Black', hex: '#1A1A1A', kg: 35 },
  { colour: 'Purple', hex: '#7A3EB8', kg: 45 },
  { colour: 'Orange', hex: '#F07A1A', kg: 10 },
  { colour: 'Grey', hex: '#8A8F96', kg: 55 },
];
