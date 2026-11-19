// Spanlume Ops data model. Everything here is plain data stored in IndexedDB (see db.ts).

export type Country = 'PT' | 'ES';
export type Lang = 'pt' | 'es' | 'en';
export type Family = 'thermal' | 'infrastructure' | 'mapping' | 'safety';
export type JobStatus = 'scheduled' | 'captured' | 'processing' | 'delivered' | 'archived';
export type Severity = 'critical' | 'serious' | 'moderate' | 'minor';

export const JOB_STATUSES: JobStatus[] = ['scheduled', 'captured', 'processing', 'delivered', 'archived'];
export const SEVERITIES: Severity[] = ['critical', 'serious', 'moderate', 'minor'];

export interface ServiceDef {
  code: string;
  family: Family;
  name: Record<Lang, string>;
  standard: string;
  /** business days */
  turnaround: number;
  thermal: boolean;
}

// Phase 2 service codes, names in the three report languages, standard and turnaround.
export const SERVICES: ServiceDef[] = [
  { code: 'T1', family: 'thermal', thermal: true, turnaround: 5, standard: 'IEC TS 62446-3', name: { en: 'PV thermography', pt: 'Termografia fotovoltaica', es: 'Termografía fotovoltaica' } },
  { code: 'T2', family: 'thermal', thermal: true, turnaround: 5, standard: 'IEC TS 62446-3', name: { en: 'PV commissioning and warranty pack', pt: 'Comissionamento e garantia fotovoltaica', es: 'Puesta en marcha y garantía fotovoltaica' } },
  { code: 'T3', family: 'thermal', thermal: true, turnaround: 5, standard: 'IEC TS 62446-3', name: { en: 'Re-check of repaired items', pt: 'Reverificação de reparações', es: 'Reverificación de reparaciones' } },
  { code: 'T4', family: 'thermal', thermal: true, turnaround: 5, standard: 'EN 13187 / ISO 6781', name: { en: 'Building envelope survey', pt: 'Termografia da envolvente de edifícios', es: 'Termografía de la envolvente' } },
  { code: 'T5', family: 'thermal', thermal: true, turnaround: 5, standard: 'ASTM C1153', name: { en: 'Flat-roof moisture survey', pt: 'Humidade em coberturas planas', es: 'Humedad en cubiertas planas' } },
  { code: 'T6', family: 'thermal', thermal: true, turnaround: 5, standard: 'ISO 18434-1 · ASTM E1934 · ANSI/NETA MTS', name: { en: 'Electrical / substation thermography', pt: 'Termografia elétrica e de subestações', es: 'Termografía eléctrica y de subestaciones' } },
  { code: 'T7', family: 'thermal', thermal: true, turnaround: 5, standard: 'ISO 18434-1 · ASTM E1934', name: { en: 'Industrial asset thermography', pt: 'Termografia de ativos industriais', es: 'Termografía de activos industriales' } },
  { code: 'I1', family: 'infrastructure', thermal: false, turnaround: 5, standard: 'TIA-222-H Annex J', name: { en: 'Telecom tower audit', pt: 'Auditoria de torres de telecomunicações', es: 'Auditoría de torres de telecomunicaciones' } },
  { code: 'I2', family: 'infrastructure', thermal: false, turnaround: 5, standard: 'Owner blade-inspection format', name: { en: 'Wind turbine inspection', pt: 'Inspeção de aerogeradores', es: 'Inspección de aerogeneradores' } },
  { code: 'I3', family: 'infrastructure', thermal: false, turnaround: 5, standard: 'EN 50341', name: { en: 'Short power-line inspection', pt: 'Inspeção de linhas elétricas', es: 'Inspección de líneas eléctricas' } },
  { code: 'I4', family: 'infrastructure', thermal: false, turnaround: 5, standard: 'PT/ES building-inspection defect taxonomy', name: { en: 'Façade condition survey', pt: 'Inspeção de fachadas', es: 'Inspección de fachadas' } },
  { code: 'I5', family: 'infrastructure', thermal: false, turnaround: 10, standard: 'Owner inspection manual', name: { en: 'Bridge / viaduct inspection', pt: 'Inspeção de pontes e viadutos', es: 'Inspección de puentes y viaductos' } },
  { code: 'I6', family: 'infrastructure', thermal: false, turnaround: 2, standard: 'Adjuster claim template', name: { en: 'Insurance roof / claim inspection', pt: 'Peritagem de sinistros', es: 'Peritaje de siniestros' } },
  { code: 'I7', family: 'infrastructure', thermal: false, turnaround: 10, standard: 'Heritage manager format', name: { en: 'Heritage condition survey', pt: 'Levantamento de património', es: 'Levantamiento de patrimonio' } },
  { code: 'M1', family: 'mapping', thermal: false, turnaround: 5, standard: 'ASPRS Positional Accuracy Standards Ed. 2', name: { en: 'Orthomosaic and DSM', pt: 'Ortofotomapa e MDS', es: 'Ortofoto y MDS' } },
  { code: 'M2', family: 'mapping', thermal: false, turnaround: 2, standard: 'Same mission, fixed check points', name: { en: 'Construction progress', pt: 'Acompanhamento de obra', es: 'Seguimiento de obra' } },
  { code: 'M3', family: 'mapping', thermal: false, turnaround: 2, standard: 'Stated base-surface method', name: { en: 'Stockpile volumes', pt: 'Volumes de stock', es: 'Volumen de acopios' } },
  { code: 'M4', family: 'mapping', thermal: false, turnaround: 5, standard: 'Survey control in metadata', name: { en: '3D model / digital twin', pt: 'Modelo 3D', es: 'Modelo 3D' } },
  { code: 'M5', family: 'mapping', thermal: false, turnaround: 5, standard: 'Survey control in metadata', name: { en: 'Solar pre-design survey', pt: 'Pré-projeto solar', es: 'Estudio previo solar' } },
  { code: 'S1', family: 'safety', thermal: true, turnaround: 1, standard: 'Client security procedures', name: { en: 'Night thermal patrol', pt: 'Patrulha térmica noturna', es: 'Patrulla térmica nocturna' } },
  { code: 'S2', family: 'safety', thermal: true, turnaround: 1, standard: 'Organiser safety plan', name: { en: 'Event overwatch', pt: 'Vigilância de eventos', es: 'Vigilancia de eventos' } },
  { code: 'S3', family: 'safety', thermal: true, turnaround: 1, standard: 'Tasking authority procedures', name: { en: 'Search and rescue support', pt: 'Apoio a busca e salvamento', es: 'Apoyo a búsqueda y rescate' } },
  { code: 'S4', family: 'safety', thermal: true, turnaround: 2, standard: 'Civil-protection mapping conventions', name: { en: 'Wildfire services', pt: 'Serviços de incêndios florestais', es: 'Servicios de incendios forestales' } },
  { code: 'S5', family: 'safety', thermal: false, turnaround: 5, standard: 'Client or class-society checklist', name: { en: 'Port and vessel inspection', pt: 'Inspeção portuária e de navios', es: 'Inspección portuaria y de buques' } },
  { code: 'S6', family: 'safety', thermal: true, turnaround: 5, standard: 'Recorded transect method', name: { en: 'Wildlife / livestock count', pt: 'Contagem de fauna', es: 'Conteo de fauna' } },
];

export function service(code: string): ServiceDef {
  return SERVICES.find((s) => s.code === code.toUpperCase()) || SERVICES[0];
}

export interface Job {
  id: string; // local id
  remoteId?: number; // spanlume-core post id
  bookingRef?: string; // SPL-YYYY-NNNN
  client: string;
  site: string;
  address: string;
  country: Country;
  urban: boolean;
  municipality: string;
  service: string; // code
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  status: JobStatus;
  reportLang: Lang;
  lat?: number;
  lng?: number;
  size?: string; // e.g. "480 kWp", "5,000 m²"
  notes: string;
  night: boolean;
  sts02: boolean;
  controlled?: boolean; // ES: above 60 m in controlled airspace or inside an aerodrome zone → ENAIRE Planea
  version: number; // vNN of the deliverable package
  updatedAt: number;
  dirty?: boolean; // changed locally, not yet pushed
}

export type PermissionKind = 'aan' | 'aan-standing' | 'interior' | 'enaire' | 'owner' | 'other';

export interface Permission {
  id: string;
  jobId?: string; // empty = standing authorisation
  kind: PermissionKind;
  municipality: string;
  /** date it must be filed by (YYYY-MM-DD) */
  dueBy?: string;
  filedOn?: string;
  reference?: string;
  validFrom?: string;
  validTo?: string;
  notes: string;
}

export type Answer = 'yes' | 'no' | 'na';

export interface ChecklistRun {
  id: string;
  jobId: string;
  flightNo?: number;
  template: string; // checklist id
  answers: Record<string, { a: Answer; note?: string; at: number }>;
  startedAt: number;
  finishedAt?: number;
}

export interface Flight {
  id: string;
  jobId: string;
  n: number;
  takeoff: number; // epoch ms
  landing?: number;
  battery: string; // pack id, e.g. TB-01
  startPct?: number;
  endPct?: number;
  lowCellV?: number;
  battTempC?: number;
  mission: string;
  maxHeightM?: number;
  distanceM?: number;
  source: 'manual' | 'import';
  file?: string; // imported record name
  aircraftSn?: string;
  anomalies: string;
  deviations: string;
}

export interface Battery {
  id: string; // TB-01
  serial: string;
  cycleBase: number; // cycles before the app's first flight
  inService: string; // YYYY-MM-DD
  retired: boolean;
  notes: string;
}

export interface Reading {
  id: string;
  jobId: string;
  at: number;
  irradiance?: number; // W/m²
  wind?: number; // m/s
  gust?: number;
  cloud?: number; // oktas
  ambient?: number; // °C
  humidity?: number; // %
  insideT?: number; // °C (T4)
  emissivity?: number;
  reflected?: number; // °C
  load?: number; // % (T6)
  notes: string;
}

export interface Photo {
  id: string;
  jobId: string;
  at: number;
  caption: string;
  lat?: number;
  lng?: number;
  mime: string;
  // the image itself sits in the blobs store under this id
}

export interface Finding {
  id: string;
  jobId: string;
  code: string; // F01
  cls: string; // anomaly class
  severity: Severity;
  location: string; // "Row 7 · M22"
  lat?: number;
  lng?: number;
  tMax?: number;
  tRef?: number;
  dT?: number;
  loss?: string;
  action: string;
  actBy?: string; // YYYY-MM-DD
  thermalImage?: string; // file name
  visualImage?: string;
  thumbId?: string; // blob id of the annotated thumbnail
  visualThumbId?: string;
  box?: { x: number; y: number; w: number; h: number }; // fraction of image
  notes: string;
}

export interface ReportMeta {
  jobId: string;
  summary: string;
  scope: string;
  method: string;
  thermographer: string;
  equipment: string;
  calibration: string;
  orthoUrl: string; // external link to large GeoTIFFs
  orthoNote: string;
  conformity: 'full' | 'condition'; // full = claims the standard; condition = condition survey only
}

export interface QueueItem {
  id: string;
  kind: 'status' | 'job' | 'upload' | 'link';
  jobId: string;
  payload: Record<string, unknown>;
  createdAt: number;
  tries: number;
  lastError?: string;
}

export function uid(prefix = ''): string {
  const r = crypto.getRandomValues(new Uint32Array(2));
  return prefix + Date.now().toString(36) + r[0].toString(36) + r[1].toString(36).slice(0, 4);
}

export function todayISO(d = new Date()): string {
  const z = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

export function addDaysISO(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function utcDay(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/** Whole days from one ISO date to another (negative when `toISO` is earlier). */
export function daysBetween(fromISO: string, toISO: string): number {
  return Math.round((utcDay(toISO) - utcDay(fromISO)) / 86400000);
}

/** DD/MM/YYYY for PT/ES, as the voice guide asks. */
export function fmtDate(iso?: string): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function fmtTime(ms?: number): string {
  if (!ms) return '—';
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function fmtNum(v: number | undefined, digits = 1, lang: Lang = 'en'): string {
  if (v == null || Number.isNaN(v)) return '—';
  const s = v.toFixed(digits);
  return lang === 'en' ? s : s.replace('.', ',');
}
