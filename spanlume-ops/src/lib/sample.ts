// A sample job to try the app before the website is connected (Settings → Sample data).
import type { Finding, Flight, Permission, Reading } from './models';
import { addDaysISO, todayISO, uid } from './models';
import { newJob, save, saveJob } from './store.svelte';

export async function addSample(): Promise<string> {
  const today = todayISO();
  const job = newJob({
    client: 'Armazéns do Sado, Lda',
    site: 'Armazéns do Sado — rooftop PV',
    address: 'Estrada da Graça, Setúbal',
    municipality: 'Setúbal',
    service: 'T1',
    date: today,
    time: '11:30',
    size: '480 kWp',
    lat: 38.5244,
    lng: -8.8882,
    notes: 'Sample job — delete it from Job and status when you are done.',
    dirty: false,
  });
  await saveJob(job);
  const at = (h: number, m: number) => {
    const d = new Date();
    d.setHours(h, m, 0, 0);
    return d.getTime();
  };
  const readings: Reading[] = [
    { id: uid('c'), jobId: job.id, at: at(11, 24), irradiance: 742, wind: 3.1, gust: 4.2, cloud: 1, ambient: 16.8, humidity: 58, emissivity: 0.85, reflected: -12, notes: '' },
    { id: uid('c'), jobId: job.id, at: at(11, 54), irradiance: 768, wind: 2.6, cloud: 1, ambient: 17.4, humidity: 55, emissivity: 0.85, reflected: -12, notes: 'clear sky' },
  ];
  for (const r of readings) await save('readings', r);
  const flights: Flight[] = [
    { id: uid('f'), jobId: job.id, n: 1, takeoff: at(11, 41), landing: at(12, 16), battery: 'TB-01', startPct: 100, endPct: 31, lowCellV: 3.62, mission: 'Thermal grid · 59 m AGL · 3 cm/px', source: 'manual', anomalies: '', deviations: '' },
    { id: uid('f'), jobId: job.id, n: 2, takeoff: at(12, 24), landing: at(12, 51), battery: 'TB-02', startPct: 100, endPct: 44, lowCellV: 3.68, mission: 'RGB nadir grid · 70 m', source: 'manual', anomalies: '', deviations: '' },
  ];
  for (const f of flights) await save('flights', f);
  const findings: Finding[] = [
    { id: uid('x'), jobId: job.id, code: 'F01', cls: 'Bypass diode (substring)', severity: 'critical', location: 'Row 3 · M08', lat: 38.52452, lng: -8.88841, tMax: 82.6, tRef: 40.8, dT: 41.8, loss: '410 kWh/yr', action: 'Substituir a caixa de junção e verificar os díodos de bypass.', actBy: addDaysISO(today, 7), notes: '' },
    { id: uid('x'), jobId: job.id, code: 'F02', cls: 'Multi-cell hotspot', severity: 'serious', location: 'Row 7 · M22', lat: 38.52431, lng: -8.88795, tMax: 68.4, tRef: 41.2, dT: 27.2, loss: '96 kWh/yr', action: 'Substituir o módulo.', actBy: addDaysISO(today, 30), notes: '' },
    { id: uid('x'), jobId: job.id, code: 'F03', cls: 'Hot cell', severity: 'moderate', location: 'Row 9 · M03', lat: 38.52418, lng: -8.88822, tMax: 54.1, tRef: 41.0, dT: 13.1, action: 'Vigiar na próxima manutenção.', actBy: addDaysISO(today, 90), notes: '' },
    { id: uid('x'), jobId: job.id, code: 'F04', cls: 'Soiling or shading', severity: 'minor', location: 'Row 1 (east edge)', lat: 38.52465, lng: -8.88776, tMax: 45.9, tRef: 41.1, dT: 4.8, action: 'Limpeza na próxima lavagem.', actBy: addDaysISO(today, 365), notes: '' },
  ];
  for (const f of findings) await save('findings', f);
  const standing: Permission = { id: uid('a'), kind: 'aan-standing', municipality: 'Setúbal', filedOn: addDaysISO(today, -20), validFrom: addDaysISO(today, -10), validTo: addDaysISO(today, 50), reference: 'AAN/2026/0000 (sample)', notes: 'sample' };
  await save('permissions', standing);
  const es = newJob({ client: 'Solar Extremadura SL', site: 'Nave Logística Badajoz', municipality: 'Badajoz', country: 'ES', urban: true, service: 'T1', date: addDaysISO(today, 6), time: '12:00', reportLang: 'es', size: '1,2 MWp', lat: 38.8794, lng: -6.9707, notes: 'Sample Spanish job (urban: Interior notice).', dirty: false });
  await saveJob(es);
  return job.id;
}
