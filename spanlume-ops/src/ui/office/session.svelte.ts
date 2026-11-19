// Office session: the DJI images opened for the current job stay in memory (R-JPEGs are large);
// findings, thumbnails and report text are saved to the device.
import type { Severity } from '../../lib/models';
import { addDaysISO, todayISO } from '../../lib/models';
import type { ImageInfo, TempGrid } from '../../lib/thermal';

export const office = $state({
  jobId: '',
  images: [] as ImageInfo[],
  selected: '' as string, // image name
  thermalOnly: true,
  grid: null as TempGrid | null,
  gridFor: '' as string,
  reading: false,
  error: '',
});

export const CLASSES: Record<string, string[]> = {
  pv: ['Hot cell', 'Multi-cell hotspot', 'Bypass diode (substring)', 'Module off / open circuit', 'String off', 'PID pattern', 'Junction box or connector', 'Cracked cell', 'Soiling or shading', 'Physical damage (glass, frame)'],
  T4: ['Thermal bridge', 'Missing or damaged insulation', 'Air leakage', 'Moisture', 'Window or frame loss', 'Roof insulation defect'],
  T5: ['Wet insulation zone', 'Suspected leak point', 'Ponding or drainage', 'Damaged membrane'],
  electrical: ['Loose or corroded connection', 'Overloaded conductor', 'Phase imbalance', 'Breaker or fuse hotspot', 'Transformer hotspot', 'Insulator defect', 'Refractory or insulation loss'],
  infra: ['Crack', 'Spalling', 'Corrosion', 'Detachment risk', 'Joint or sealant failure', 'Missing or loose element', 'Water ingress', 'Vegetation encroachment', 'Lightning damage', 'Leading-edge erosion'],
  other: ['Anomaly', 'Observation'],
};

export function classesFor(code: string): string[] {
  const c = code.toUpperCase();
  if (['T1', 'T2', 'T3'].includes(c)) return CLASSES.pv;
  if (c === 'T4') return CLASSES.T4;
  if (c === 'T5') return CLASSES.T5;
  if (c === 'T6' || c === 'T7' || c === 'I3') return CLASSES.electrical;
  if (c.startsWith('I') || c === 'M4' || c === 'S5') return CLASSES.infra;
  return CLASSES.other;
}

/**
 * A starting point only — the thermographer decides. PV: the ΔT bands commonly used with IEC TS 62446-3;
 * electrical/industrial: ANSI/NETA MTS Table 100.18 bands for similar components.
 */
export function suggestSeverity(code: string, dT?: number): Severity | undefined {
  if (dT == null || Number.isNaN(dT)) return undefined;
  const c = code.toUpperCase();
  if (c === 'T6' || c === 'T7' || c === 'I3') return dT > 15 ? 'critical' : dT >= 4 ? 'serious' : dT >= 1 ? 'moderate' : 'minor';
  if (['T1', 'T2', 'T3'].includes(c)) return dT >= 40 ? 'critical' : dT >= 20 ? 'serious' : dT >= 10 ? 'moderate' : 'minor';
  return undefined;
}

export function actByFor(sev: Severity, from = todayISO()): string {
  return addDaysISO(from, sev === 'critical' ? 7 : sev === 'serious' ? 30 : sev === 'moderate' ? 90 : 365);
}
