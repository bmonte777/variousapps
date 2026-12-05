/** Read outlines from Google Earth / QGIS / CoMaps files (KML or KMZ) for area and corridor plans. */
import { unzipSync, strFromU8 } from 'fflate';
import type { LatLon } from './types';

export interface KmlShapes { polygons: { name: string; pts: LatLon[] }[]; lines: { name: string; pts: LatLon[] }[]; points: { name: string; pt: LatLon }[] }

const coords = (txt: string): LatLon[] =>
  txt.trim().split(/\s+/).map((t) => t.split(',').map(Number)).filter((a) => a.length >= 2 && Number.isFinite(a[0]) && Number.isFinite(a[1])).map(([lon, lat]) => ({ lat, lon }));

export function parseKml(xml: string): KmlShapes {
  const out: KmlShapes = { polygons: [], lines: [], points: [] };
  const marks = xml.match(/<Placemark[\s\S]*?<\/Placemark>/gi) ?? [xml];
  for (const pm of marks) {
    const name = pm.match(/<name>([\s\S]*?)<\/name>/i)?.[1]?.replace(/<!\[CDATA\[|\]\]>/g, '').trim() ?? '';
    for (const poly of pm.match(/<Polygon[\s\S]*?<\/Polygon>/gi) ?? []) {
      const outer = poly.match(/<outerBoundaryIs>[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>/i)?.[1] ?? poly.match(/<coordinates>([\s\S]*?)<\/coordinates>/i)?.[1];
      if (outer) { const pts = coords(outer); if (pts.length >= 3) out.polygons.push({ name, pts }); }
    }
    for (const ls of pm.match(/<LineString[\s\S]*?<\/LineString>/gi) ?? []) {
      const c = ls.match(/<coordinates>([\s\S]*?)<\/coordinates>/i)?.[1];
      if (c) { const pts = coords(c); if (pts.length >= 2) out.lines.push({ name, pts }); }
    }
    for (const pt of pm.match(/<Point[\s\S]*?<\/Point>/gi) ?? []) {
      const c = pt.match(/<coordinates>([\s\S]*?)<\/coordinates>/i)?.[1];
      const p = c ? coords(c)[0] : null;
      if (p) out.points.push({ name, pt: p });
    }
  }
  // Drop a repeated closing point on polygons.
  for (const p of out.polygons) { const a = p.pts[0], b = p.pts[p.pts.length - 1]; if (a.lat === b.lat && a.lon === b.lon) p.pts.pop(); }
  return out;
}

/** KML text from a .kml or .kmz file's bytes. */
export function kmlText(bytes: Uint8Array): string {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const files = unzipSync(bytes);
    const name = Object.keys(files).find((n) => /\.kml$/i.test(n) && !/^wpmz\//i.test(n)) ?? Object.keys(files).find((n) => /\.kml$/i.test(n));
    if (!name) throw new Error('No KML inside this KMZ file.');
    return strFromU8(files[name]);
  }
  return strFromU8(bytes);
}
