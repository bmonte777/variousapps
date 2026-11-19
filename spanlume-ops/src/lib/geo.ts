// Coordinate systems for deliverables (Phase 2): Portugal ETRS89 / PT-TM06 (EPSG:3763),
// Spain ETRS89 / UTM 29N or 30N (EPSG:25829 / 25830), WGS84 in KMZ and CSV.
import proj4 from 'proj4';

proj4.defs('EPSG:3763', '+proj=tmerc +lat_0=39.6682583333333 +lon_0=-8.13310833333333 +k=1 +x_0=0 +y_0=0 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs +type=crs');
proj4.defs('EPSG:25829', '+proj=utm +zone=29 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs +type=crs');
proj4.defs('EPSG:25830', '+proj=utm +zone=30 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs +type=crs');

export interface Crs {
  epsg: number;
  name: string;
}

export function crsFor(country: 'PT' | 'ES', lng?: number): Crs {
  if (country === 'PT') return { epsg: 3763, name: 'ETRS89 / PT-TM06' };
  return (lng ?? -5) < -6 ? { epsg: 25829, name: 'ETRS89 / UTM 29N' } : { epsg: 25830, name: 'ETRS89 / UTM 30N' };
}

/** WGS84 lon/lat → projected x/y (metres). */
export function project(crs: Crs, lng: number, lat: number): [number, number] {
  const [x, y] = proj4('EPSG:4326', `EPSG:${crs.epsg}`, [lng, lat]);
  return [x, y];
}

/** OGC WKT the GeoPackage stores for each system. */
export function wkt(crs: Crs): string {
  if (crs.epsg === 3763)
    return 'PROJCS["ETRS89 / Portugal TM06",GEOGCS["ETRS89",DATUM["European_Terrestrial_Reference_System_1989",SPHEROID["GRS 1980",6378137,298.257222101]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],PARAMETER["latitude_of_origin",39.6682583333333],PARAMETER["central_meridian",-8.13310833333333],PARAMETER["scale_factor",1],PARAMETER["false_easting",0],PARAMETER["false_northing",0],UNIT["metre",1],AUTHORITY["EPSG","3763"]]';
  const zone = crs.epsg === 25829 ? 29 : 30;
  return `PROJCS["ETRS89 / UTM zone ${zone}N",GEOGCS["ETRS89",DATUM["European_Terrestrial_Reference_System_1989",SPHEROID["GRS 1980",6378137,298.257222101]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],PARAMETER["latitude_of_origin",0],PARAMETER["central_meridian",${zone === 29 ? -9 : -3}],PARAMETER["scale_factor",0.9996],PARAMETER["false_easting",500000],PARAMETER["false_northing",0],UNIT["metre",1],AUTHORITY["EPSG","${crs.epsg}"]]`;
}

export function fmtLatLng(lat?: number, lng?: number): string {
  if (lat == null || lng == null) return '—';
  return `${Math.abs(lat).toFixed(5)} ${lat >= 0 ? 'N' : 'S'} · ${Math.abs(lng).toFixed(5)} ${lng >= 0 ? 'E' : 'W'}`;
}

/** Ground distance in metres (haversine). */
export function distanceM(a: [number, number], b: [number, number]): number {
  const R = 6371008.8;
  const toR = (d: number) => (d * Math.PI) / 180;
  const dLat = toR(b[1] - a[1]);
  const dLng = toR(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a[1])) * Math.cos(toR(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
