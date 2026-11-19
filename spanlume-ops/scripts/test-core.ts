// Core checks without a browser: coordinate systems, file naming, permissions countdown,
// findings exports (CSV, KML/KMZ, GeoJSON, GeoPackage) and the PDF report.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import initSqlJs from 'sql.js';
import { unzipSync, strFromU8 } from 'fflate';
import { crsFor, project } from '../src/lib/geo';
import { packageName, slugPart } from '../src/lib/naming';
import { countdown, requiredFor, standingFor } from '../src/lib/permissions';
import type { Finding, Job, Permission, Reading, ReportMeta } from '../src/lib/models';
import { findingsCsv, findingsGeoJson, findingsKml, kmz } from '../src/lib/export/gis';
import { findingsGpkg } from '../src/lib/export/gpkg';
import { buildReport } from '../src/lib/export/pdf';
import { checklistsFor } from '../src/lib/checklists';

const out = process.argv[2] || 'test-out';
mkdirSync(out, { recursive: true });
let n = 0;
const ok = (msg: string) => console.log(`✓ ${++n}. ${msg}`);

// 1. coordinate systems — Lisbon (Praça do Comércio) in PT-TM06 is about (-87 000, -106 000)
const pt = crsFor('PT');
const [x, y] = project(pt, -9.13666, 38.70778);
assert.ok(Math.abs(x - -87100) < 600 && Math.abs(y - -106800) < 900, `PT-TM06 got ${x},${y}`);
assert.equal(crsFor('ES', -6.97).epsg, 25829); // Badajoz
assert.equal(crsFor('ES', -3.7).epsg, 25830); // Madrid
const [ux] = project(crsFor('ES', -3.70379), -3.70379, 40.41678);
assert.ok(Math.abs(ux - 440300) < 600, `UTM30 Madrid x ${ux}`);
ok(`PT-TM06 Lisbon ${x.toFixed(0)}, ${y.toFixed(0)}; Spain picks UTM 29N/30N`);

// 2. naming
const job: Job = { id: 'j1', remoteId: 42, bookingRef: 'SPL-2027-0042', client: 'Armazéns do Sado, Lda', site: 'Setúbal', address: 'Estrada da Graça', country: 'PT', urban: false, municipality: 'Setúbal', service: 'T1', date: '2027-01-21', time: '11:30', status: 'captured', reportLang: 'pt', lat: 38.5244, lng: -8.8882, size: '480 kWp', notes: '', night: false, sts02: false, version: 1, updatedAt: 0 };
assert.equal(packageName(job), '20270121_ArmazensSado_Setubal_T1_v01');
assert.equal(slugPart('Cond. Rua Actor Taborda'), 'CondRuaActorTaborda');
ok(`file name ${packageName(job)}`);

// 3. permissions
const perms: Permission[] = [{ id: 'a1', kind: 'aan-standing', municipality: 'Setubal', filedOn: '2026-12-15', validFrom: '2027-01-01', validTo: '2027-02-28', reference: 'AAN-123', notes: '' }];
assert.ok(standingFor(job, perms), 'standing AAN should match with accents ignored');
const madrid: Job = { ...job, id: 'j2', country: 'ES', urban: true, municipality: 'Madrid', date: '2027-01-30' };
const req = requiredFor(madrid, perms, '2027-01-20');
assert.deepEqual(req.map((r) => r.kind), ['interior', 'owner']);
assert.equal(req[0].dueBy, '2027-01-25');
const cd = countdown([job, madrid], perms, 21, '2027-01-20');
assert.ok(cd.some((d) => d.kind === 'interior'));
ok(`countdown: Interior notice for Madrid due ${req[0].dueBy}; Setúbal covered by ${requiredFor(job, perms, '2027-01-20')[0].coveredBy}`);

// 4. checklists filter
const lists = checklistsFor(job).map((d) => d.id);
assert.ok(lists.includes('svc-t1') && !lists.includes('svc-t4') && lists.includes('accept-pt') && !lists.includes('accept-es'));
ok(`checklists for T1/PT: ${lists.length} templates`);

// 5. exports
const findings: Finding[] = [
  { id: 'f1', jobId: 'j1', code: 'F01', cls: 'Bypass diode (substring)', severity: 'critical', location: 'Row 3 · M08', lat: 38.52452, lng: -8.88841, tMax: 82.6, tRef: 40.8, dT: 41.8, action: 'Substituir a caixa de junção', actBy: '2027-01-28', thermalImage: 'DJI_20270121114512_0102_T.JPG', notes: '' },
  { id: 'f2', jobId: 'j1', code: 'F07', cls: 'Multi-cell hotspot', severity: 'serious', location: 'Row 7 · M22', lat: 38.52431, lng: -8.88795, tMax: 68.4, tRef: 41.2, dT: 27.2, action: 'Substituir o módulo', actBy: '2027-02-21', notes: '' },
  { id: 'f3', jobId: 'j1', code: 'F03', cls: 'Soiling or shading', severity: 'minor', location: 'Row 1', action: 'Limpeza', notes: '' },
];
const csv = findingsCsv(job, findings);
assert.ok(csv.startsWith('﻿id,severity') && csv.includes('Crítico') && csv.includes('x_epsg3763'));
const kml = findingsKml(job, findings, 'test');
const unz = unzipSync(kmz(kml));
assert.ok(strFromU8(unz['doc.kml']).includes('<name>F01</name>'));
const gj = JSON.parse(findingsGeoJson(job, findings));
assert.equal(gj.features.length, 2);
writeFileSync(`${out}/findings.csv`, csv);
writeFileSync(`${out}/findings.kmz`, kmz(kml));
ok(`CSV ${csv.split('\n').length - 2} rows, KMZ, GeoJSON ${gj.features.length} located features`);

// 6. GeoPackage
const SQL = await initSqlJs();
const gpkg = await findingsGpkg(SQL, job, findings);
const db = new SQL.Database(gpkg);
assert.equal(db.exec('PRAGMA application_id')[0].values[0][0], 1196444487);
const rows = db.exec('SELECT code, severity, length(geom), srs_id FROM findings JOIN gpkg_geometry_columns ON 1=1');
assert.equal(rows[0].values.length, 2);
assert.equal(rows[0].values[0][3], 3763);
const env = db.exec('SELECT min_x, max_x FROM gpkg_contents')[0].values[0];
assert.ok((env[0] as number) < (env[1] as number));
writeFileSync(`${out}/findings.gpkg`, gpkg);
ok(`GeoPackage: application_id GPKG, ${rows[0].values.length} points in EPSG:3763`);

// 7. PDF
const fonts: Record<string, string> = {};
for (const f of ['IBMPlexSans-Regular.ttf', 'IBMPlexSans-SemiBold.ttf', 'IBMPlexSans-Italic.ttf', 'IBMPlexMono-Regular.ttf', 'IBMPlexMono-Medium.ttf', 'Manrope-ExtraBold.ttf']) fonts[f] = readFileSync(`public/fonts/${f}`).toString('base64');
const readings: Reading[] = [
  { id: 'r1', jobId: 'j1', at: Date.UTC(2027, 0, 21, 11, 24), irradiance: 742, wind: 3.1, cloud: 1, ambient: 16.8, humidity: 58, emissivity: 0.85, reflected: -12, notes: '' },
  { id: 'r2', jobId: 'j1', at: Date.UTC(2027, 0, 21, 11, 54), irradiance: 768, wind: 2.6, cloud: 1, ambient: 17.4, humidity: 55, emissivity: 0.85, reflected: -12, notes: 'céu limpo' },
];
const meta: ReportMeta = { jobId: 'j1', summary: 'A cobertura de 480 kWp apresenta 1 anomalia crítica e 1 grave, concentradas nas filas 3 e 7. Recomenda-se a substituição da caixa de junção da fila 3 no prazo de uma semana.', scope: 'Inspeção termográfica aérea de 1 104 módulos.', method: 'Voo em grelha a 59 m, 3 cm/px, irradiância ≥ 600 W/m².', thermographer: 'Bruno Monte', equipment: 'DJI Matrice 5T', calibration: '', orthoUrl: 'https://example.com/ortho', orthoNote: 'Ortomosaicos', conformity: 'condition' };
for (const lang of ['pt', 'es', 'en'] as const) {
  const pdf = buildReport({ job: { ...job, reportLang: lang }, meta, findings, readings, flights: [], fileName: packageName(job), operator: 'Spanlume', operatorNo: 'PRT-OP-0000', rpic: 'Bruno Monte', images: {}, deliverables: ['a.pdf', 'b.csv'], rawFiles: [], fonts });
  assert.ok(pdf.length > 20000 && strFromU8(pdf.slice(0, 5)) === '%PDF-');
  writeFileSync(`${out}/report-${lang}.pdf`, pdf);
}
ok('PDF report in PT, ES and EN');
console.log(`All ${n} checks passed.`);
