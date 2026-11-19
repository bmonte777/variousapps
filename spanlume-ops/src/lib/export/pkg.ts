// Builds the delivery package: branded PDF + findings CSV/KMZ/GeoPackage/GeoJSON + the findings' R-JPEGs,
// named YYYYMMDD_Client_Site_Service_vNN, and a ZIP of everything.
import { zipSync } from 'fflate';
import { getBlob } from '../db';
import type { Job } from '../models';
import { packageName } from '../naming';
import { blobToBase64, bytesToBase64, type PickedFile } from '../platform';
import { settings } from '../settings.svelte';
import { byJob, data, reportFor } from '../store.svelte';
import { findingsCsv, findingsGeoJson, findingsKml, kmz } from './gis';
import { findingsGpkg, loadSql } from './gpkg';
import { buildReport } from './pdf';

export interface PkgFile {
  name: string;
  bytes: Uint8Array;
  mime: string;
  label: string;
}

const FONT_FILES = ['IBMPlexSans-Regular.ttf', 'IBMPlexSans-SemiBold.ttf', 'IBMPlexSans-Italic.ttf', 'IBMPlexMono-Regular.ttf', 'IBMPlexMono-Medium.ttf', 'Manrope-ExtraBold.ttf'];
let fontCache: Record<string, string> | null = null;

async function fonts(): Promise<Record<string, string>> {
  if (fontCache) return fontCache;
  const out: Record<string, string> = {};
  for (const f of FONT_FILES) {
    try {
      const res = await fetch(`./fonts/${f}`);
      if (res.ok) out[f] = bytesToBase64(new Uint8Array(await res.arrayBuffer()));
    } catch {
      /* fall back to the PDF core fonts */
    }
  }
  fontCache = out;
  return out;
}

async function dataUrl(id?: string): Promise<[string, string] | null> {
  if (!id) return null;
  const b = await getBlob(id);
  if (!b) return null;
  return [id, `data:image/jpeg;base64,${await blobToBase64(b)}`];
}

export async function buildPackage(job: Job, rjpegs: PickedFile[] = []): Promise<{ files: PkgFile[]; zip: PkgFile; base: string }> {
  const base = packageName(job);
  const meta = reportFor(job.id);
  const findings = byJob(data.findings, job.id);
  const readings = byJob(data.readings, job.id);
  const flights = byJob(data.flights, job.id).sort((a, b) => a.n - b.n);
  const title = `${base} — findings`;
  const enc = new TextEncoder();

  const files: PkgFile[] = [];
  files.push({ name: `${base}_findings.csv`, bytes: enc.encode(findingsCsv(job, findings)), mime: 'text/csv', label: 'Findings (CSV)' });
  files.push({ name: `${base}_findings.kmz`, bytes: kmz(findingsKml(job, findings, title)), mime: 'application/vnd.google-earth.kmz', label: 'Findings (KMZ, Google Earth)' });
  files.push({ name: `${base}_findings.gpkg`, bytes: await findingsGpkg(await loadSql(), job, findings), mime: 'application/geopackage+sqlite3', label: 'Findings (GeoPackage)' });
  files.push({ name: `${base}_findings.geojson`, bytes: enc.encode(findingsGeoJson(job, findings)), mime: 'application/geo+json', label: 'Findings (GeoJSON)' });
  for (const f of rjpegs) files.push({ name: f.name, bytes: await f.bytes(), mime: 'image/jpeg', label: 'Radiometric R-JPEG' });

  const imgs: Record<string, string> = {};
  for (const f of findings) {
    for (const id of [f.thumbId, f.visualThumbId]) {
      const r = await dataUrl(id);
      if (r) imgs[r[0]] = r[1];
    }
  }
  const pdfName = `${base}.pdf`;
  const pdf = buildReport({
    job,
    meta,
    findings,
    readings,
    flights,
    fileName: base,
    operator: settings.operator,
    operatorNo: settings.operatorNo,
    rpic: settings.rpic,
    images: imgs,
    deliverables: [pdfName, ...files.filter((f) => f.label !== 'Radiometric R-JPEG').map((f) => f.name), ...(rjpegs.length ? [`${rjpegs.length} × R-JPEG`] : [])],
    rawFiles: rjpegs.map((f) => f.name),
    fonts: await fonts(),
  });
  files.unshift({ name: pdfName, bytes: pdf, mime: 'application/pdf', label: 'Report (PDF)' });

  const zipped = zipSync(Object.fromEntries(files.map((f) => [f.name, [f.bytes, { level: f.mime === 'image/jpeg' || f.name.endsWith('.kmz') ? 0 : 6 }]])) as Record<string, [Uint8Array, { level: 0 | 6 }]>);
  return { files, zip: { name: `${base}.zip`, bytes: zipped, mime: 'application/zip', label: 'Complete package (ZIP)' }, base };
}
