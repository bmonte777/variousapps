// OGC GeoPackage 1.3 findings layer, written with sql.js (SQLite in WebAssembly).
// Points are stored in the job's projected system (PT-TM06 or UTM 29N/30N).
import type { SqlJsStatic } from 'sql.js';
import { crsFor, wkt } from '../geo';
import type { Finding, Job, Lang } from '../models';
import { projected, SEV_LABEL, sortFindings } from './gis';

function gpBlob(srsId: number, x: number, y: number): Uint8Array {
  const buf = new ArrayBuffer(8 + 21);
  const dv = new DataView(buf);
  const u8 = new Uint8Array(buf);
  u8[0] = 0x47; // G
  u8[1] = 0x50; // P
  u8[2] = 0; // version
  u8[3] = 0x01; // flags: little endian, no envelope, standard geometry
  dv.setInt32(4, srsId, true);
  u8[8] = 1; // WKB little endian
  dv.setUint32(9, 1, true); // Point
  dv.setFloat64(13, x, true);
  dv.setFloat64(21, y, true);
  return u8;
}

export async function findingsGpkg(SQL: SqlJsStatic, job: Job, findings: Finding[], lang: Lang = job.reportLang): Promise<Uint8Array> {
  const pts = projected(job, sortFindings(findings));
  const crs = pts[0]?.crs || crsFor(job.country, job.lng);
  const d = new SQL.Database();
  d.run(`PRAGMA application_id = 1196444487; PRAGMA user_version = 10301;`);
  d.run(`CREATE TABLE gpkg_spatial_ref_sys (srs_name TEXT NOT NULL, srs_id INTEGER NOT NULL PRIMARY KEY, organization TEXT NOT NULL, organization_coordsys_id INTEGER NOT NULL, definition TEXT NOT NULL, description TEXT);`);
  d.run(`CREATE TABLE gpkg_contents (table_name TEXT NOT NULL PRIMARY KEY, data_type TEXT NOT NULL, identifier TEXT UNIQUE, description TEXT DEFAULT '', last_change DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), min_x DOUBLE, min_y DOUBLE, max_x DOUBLE, max_y DOUBLE, srs_id INTEGER, CONSTRAINT fk_gc_r_srs_id FOREIGN KEY (srs_id) REFERENCES gpkg_spatial_ref_sys(srs_id));`);
  d.run(`CREATE TABLE gpkg_geometry_columns (table_name TEXT NOT NULL, column_name TEXT NOT NULL, geometry_type_name TEXT NOT NULL, srs_id INTEGER NOT NULL, z TINYINT NOT NULL, m TINYINT NOT NULL, CONSTRAINT pk_geom_cols PRIMARY KEY (table_name, column_name), CONSTRAINT fk_gc_tn FOREIGN KEY (table_name) REFERENCES gpkg_contents(table_name), CONSTRAINT fk_gc_srs FOREIGN KEY (srs_id) REFERENCES gpkg_spatial_ref_sys (srs_id));`);
  const srs = d.prepare(`INSERT INTO gpkg_spatial_ref_sys VALUES (?,?,?,?,?,?)`);
  srs.run(['Undefined cartesian SRS', -1, 'NONE', -1, 'undefined', 'undefined cartesian coordinate reference system']);
  srs.run(['Undefined geographic SRS', 0, 'NONE', 0, 'undefined', 'undefined geographic coordinate reference system']);
  srs.run([
    'WGS 84 geodetic',
    4326,
    'EPSG',
    4326,
    'GEOGCS["WGS 84",DATUM["WGS_1984",SPHEROID["WGS 84",6378137,298.257223563,AUTHORITY["EPSG","7030"]],AUTHORITY["EPSG","6326"]],PRIMEM["Greenwich",0,AUTHORITY["EPSG","8901"]],UNIT["degree",0.0174532925199433,AUTHORITY["EPSG","9122"]],AUTHORITY["EPSG","4326"]]',
    'longitude/latitude coordinates in decimal degrees on the WGS 84 spheroid',
  ]);
  srs.run([crs.name, crs.epsg, 'EPSG', crs.epsg, wkt(crs), crs.name]);
  srs.free();
  d.run(`CREATE TABLE findings (fid INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, geom POINT, code TEXT, severity TEXT, severity_label TEXT, class TEXT, location TEXT, t_max_c REAL, t_ref_c REAL, delta_t_k REAL, est_loss TEXT, action TEXT, act_by TEXT, thermal_image TEXT, visual_image TEXT, lat_wgs84 REAL, lon_wgs84 REAL);`);
  const ins = d.prepare(`INSERT INTO findings (geom, code, severity, severity_label, class, location, t_max_c, t_ref_c, delta_t_k, est_loss, action, act_by, thermal_image, visual_image, lat_wgs84, lon_wgs84) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    const f = p.f;
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
    ins.run([gpBlob(crs.epsg, p.x, p.y), f.code, f.severity, SEV_LABEL[lang][f.severity], f.cls, f.location, f.tMax ?? null, f.tRef ?? null, f.dT ?? null, f.loss ?? null, f.action, f.actBy ?? null, f.thermalImage ?? null, f.visualImage ?? null, f.lat ?? null, f.lng ?? null]);
  }
  ins.free();
  const has = pts.length > 0;
  d.run(`INSERT INTO gpkg_contents (table_name, data_type, identifier, description, min_x, min_y, max_x, max_y, srs_id) VALUES (?,?,?,?,?,?,?,?,?)`, [
    'findings',
    'features',
    'findings',
    `${job.service} findings · ${job.site}`,
    has ? minX : null,
    has ? minY : null,
    has ? maxX : null,
    has ? maxY : null,
    crs.epsg,
  ]);
  d.run(`INSERT INTO gpkg_geometry_columns VALUES ('findings','geom','POINT',?,0,0)`, [crs.epsg]);
  const out = d.export();
  d.close();
  return out;
}

let sqlP: Promise<SqlJsStatic> | null = null;

/** Browser/app loader for sql.js with the bundled WebAssembly file. */
export function loadSql(): Promise<SqlJsStatic> {
  if (!sqlP) {
    sqlP = (async () => {
      const [{ default: init }, { default: wasmUrl }] = await Promise.all([import('sql.js'), import('sql.js/dist/sql-wasm.wasm?url')]);
      return init({ locateFile: () => wasmUrl });
    })();
  }
  return sqlP;
}
