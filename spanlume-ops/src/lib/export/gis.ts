// Findings layer exports: CSV (WGS84 + projected), KML/KMZ (WGS84), GeoJSON (WGS84).
// Pure functions (no DOM), so the Node test can run them.
import { strToU8, zipSync } from 'fflate';
import { crsFor, project, type Crs } from '../geo';
import type { Finding, Job, Lang, Severity } from '../models';

export const SEV_LABEL: Record<Lang, Record<Severity, string>> = {
  en: { critical: 'Critical', serious: 'Serious', moderate: 'Moderate', minor: 'Minor' },
  pt: { critical: 'Crítico', serious: 'Grave', moderate: 'Moderado', minor: 'Menor' },
  es: { critical: 'Crítico', serious: 'Grave', moderate: 'Moderado', minor: 'Leve' },
};

export const SEV_ACTION: Record<Lang, Record<Severity, string>> = {
  en: { critical: 'Act now', serious: 'Within 1 month', moderate: 'Next maintenance', minor: 'Monitor' },
  pt: { critical: 'Atuar já', serious: 'No prazo de 1 mês', moderate: 'Na próxima manutenção', minor: 'Monitorizar' },
  es: { critical: 'Actuar ya', serious: 'En el plazo de 1 mes', moderate: 'En el próximo mantenimiento', minor: 'Vigilar' },
};

const SEV_RANK: Record<Severity, number> = { critical: 0, serious: 1, moderate: 2, minor: 3 };

export function sortFindings(list: Finding[]): Finding[] {
  return [...list].sort((a, b) => SEV_RANK[a.severity] - SEV_RANK[b.severity] || a.code.localeCompare(b.code));
}

const csvCell = (v: unknown) => {
  const s = v == null ? '' : String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function findingsCsv(job: Job, findings: Finding[], lang: Lang = job.reportLang): string {
  const crs = crsFor(job.country, job.lng);
  const head = ['id', 'severity', 'severity_label', 'class', 'location', 'lat_wgs84', 'lon_wgs84', `x_epsg${crs.epsg}`, `y_epsg${crs.epsg}`, 't_max_c', 't_ref_c', 'delta_t_k', 'est_loss', 'action', 'act_by', 'thermal_image', 'visual_image'];
  const rows = sortFindings(findings).map((f) => {
    const xy = f.lat != null && f.lng != null ? project(crs, f.lng, f.lat) : null;
    return [
      f.code,
      f.severity,
      SEV_LABEL[lang][f.severity],
      f.cls,
      f.location,
      f.lat?.toFixed(7) ?? '',
      f.lng?.toFixed(7) ?? '',
      xy ? xy[0].toFixed(2) : '',
      xy ? xy[1].toFixed(2) : '',
      f.tMax?.toFixed(1) ?? '',
      f.tRef?.toFixed(1) ?? '',
      f.dT?.toFixed(1) ?? '',
      f.loss ?? '',
      f.action,
      f.actBy ?? '',
      f.thermalImage ?? '',
      f.visualImage ?? '',
    ].map(csvCell);
  });
  return '﻿' + [head.join(','), ...rows.map((r) => r.join(','))].join('\r\n') + '\r\n';
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// KML colours are aabbggrr
const KML_COLOR: Record<Severity, string> = { critical: 'ff1e26b3', serious: 'ff0c59e8', moderate: 'ff18c5f5', minor: 'ffd2904a' };

export function findingsKml(job: Job, findings: Finding[], title: string, lang: Lang = job.reportLang): string {
  const styles = (Object.keys(KML_COLOR) as Severity[])
    .map((s) => `<Style id="${s}"><IconStyle><color>${KML_COLOR[s]}</color><scale>1.1</scale><Icon><href>http://maps.google.com/mapfiles/kml/shapes/placemark_circle.png</href></Icon></IconStyle><LabelStyle><scale>0.8</scale></LabelStyle></Style>`)
    .join('');
  const marks = sortFindings(findings)
    .filter((f) => f.lat != null && f.lng != null)
    .map((f) => {
      const desc = [
        `${SEV_LABEL[lang][f.severity]} · ${SEV_ACTION[lang][f.severity]}`,
        f.cls,
        f.location,
        f.dT != null ? `ΔT ${f.dT.toFixed(1)} K` : '',
        f.tMax != null ? `Tmax ${f.tMax.toFixed(1)} °C` : '',
        f.action,
      ]
        .filter(Boolean)
        .map(esc)
        .join('<br/>');
      return `<Placemark><name>${esc(f.code)}</name><styleUrl>#${f.severity}</styleUrl><description><![CDATA[${desc}]]></description><Point><coordinates>${f.lng!.toFixed(7)},${f.lat!.toFixed(7)},0</coordinates></Point></Placemark>`;
    })
    .join('');
  const site = job.lat != null && job.lng != null ? `<Placemark><name>${esc(job.site)}</name><Point><coordinates>${job.lng.toFixed(7)},${job.lat.toFixed(7)},0</coordinates></Point></Placemark>` : '';
  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${esc(title)}</name>${styles}<Folder><name>Findings</name>${marks}</Folder>${site}</Document></kml>`;
}

export function kmz(kml: string): Uint8Array {
  return zipSync({ 'doc.kml': strToU8(kml) }, { level: 6 });
}

export function findingsGeoJson(job: Job, findings: Finding[], lang: Lang = job.reportLang): string {
  return JSON.stringify(
    {
      type: 'FeatureCollection',
      name: 'findings',
      features: sortFindings(findings)
        .filter((f) => f.lat != null && f.lng != null)
        .map((f) => ({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [Number(f.lng!.toFixed(7)), Number(f.lat!.toFixed(7))] },
          properties: { id: f.code, severity: f.severity, severity_label: SEV_LABEL[lang][f.severity], class: f.cls, location: f.location, t_max_c: f.tMax ?? null, t_ref_c: f.tRef ?? null, delta_t_k: f.dT ?? null, action: f.action, act_by: f.actBy ?? null, thermal_image: f.thermalImage ?? null },
        })),
    },
    null,
    1,
  );
}

/** Projected coordinates for each located finding (used by the GeoPackage and the PDF map). */
export function projected(job: Job, findings: Finding[]): { f: Finding; x: number; y: number; crs: Crs }[] {
  const crs = crsFor(job.country, job.lng);
  return findings.filter((f) => f.lat != null && f.lng != null).map((f) => {
    const [x, y] = project(crs, f.lng!, f.lat!);
    return { f, x, y, crs };
  });
}
