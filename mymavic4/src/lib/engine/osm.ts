/**
 * OpenStreetMap data → obstacles and subject candidates. Network calls are done by the app's
 * platform layer (Overpass POST); this file builds the query and reads the JSON.
 * Heights: OSM `height`, else `building:levels` × 3 m + roof, else a rule of thumb by type
 * (marked as estimated so the safety checks say so).
 */
import { LocalFrame, centroid, inside, polyDist } from './geo';
import type { LatLon, Obstacle, XY } from './types';

export const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';

/** Public Overpass servers, tried together; the first good answer wins. */
export const OVERPASS_MIRRORS = [
  OVERPASS_URL,
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

/**
 * Everything that can be in the way around a point. Geometry is clipped to a box just larger than
 * the circle, so huge outlines (parks, forests, the historic centre of a city) stay small and the
 * servers answer quickly even in dense cities.
 */
export function overpassQuery(c: LatLon, radius = 250): string {
  const a = `(around:${radius},${c.lat.toFixed(6)},${c.lon.toFixed(6)})`;
  const r = radius * 1.15;
  const dLat = r / 110574, dLon = r / (111320 * Math.cos((c.lat * Math.PI) / 180));
  const box = `${(c.lat - dLat).toFixed(6)},${(c.lon - dLon).toFixed(6)},${(c.lat + dLat).toFixed(6)},${(c.lon + dLon).toFixed(6)}`;
  return `[out:json][timeout:50][maxsize:134217728];(way${a}[building];way${a}[historic];way${a}[man_made];way${a}["building:part"];` +
    `relation${a}[building];relation${a}[historic];relation${a}[man_made];way${a}[bridge=yes][!highway];node${a}[natural=tree];way${a}[natural=tree_row];way${a}[natural=wood];way${a}[landuse=forest];` +
    `node${a}[man_made~"tower|mast|chimney|crane"];way${a}[power=line];node${a}[power=tower];node${a}[power=pole];);out tags geom(${box});`;
}

/** Overpass sometimes answers 200 with a time-out or memory remark and few/no elements. */
export function overpassProblem(json: { remark?: string; elements?: unknown[] }): string | null {
  const rem = json.remark ?? '';
  if (/timed out|out of memory|runtime error/i.test(rem) && !(json.elements?.length)) return rem.replace(/\s+/g, ' ').slice(0, 120);
  if (/timed out|out of memory/i.test(rem)) return rem.replace(/\s+/g, ' ').slice(0, 120);
  return null;
}

export interface OsmGeomPoint { lat: number; lon: number }
export interface OsmElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  tags?: Record<string, string>;
  geometry?: OsmGeomPoint[];
  members?: { type: string; role: string; geometry?: OsmGeomPoint[] }[];
}

export interface OsmFeature {
  id: string;
  name: string;
  tags: Record<string, string>;
  poly: XY[];
  closed: boolean;
}

export function parseOverpass(json: { elements: OsmElement[] }, frame: LocalFrame): OsmFeature[] {
  const out: OsmFeature[] = [];
  for (const e of json.elements ?? []) {
    const tags = e.tags ?? {};
    let pts: OsmGeomPoint[] = [];
    if (e.type === 'node' && e.lat != null && e.lon != null) pts = [{ lat: e.lat, lon: e.lon }];
    else if (e.type === 'way') pts = (e.geometry ?? []).filter((q) => q && q.lat != null);
    else if (e.type === 'relation') pts = (e.members ?? []).filter((m) => m.role === 'outer').flatMap((m) => (m.geometry ?? []).filter((q) => q && q.lat != null));
    if (!pts.length) continue;
    const poly = pts.map((p) => frame.toXY(p));
    const closed = poly.length > 3 && Math.hypot(poly[0].x - poly[poly.length - 1].x, poly[0].y - poly[poly.length - 1].y) < 0.5;
    if (closed) poly.pop();
    out.push({ id: `${e.type[0]}${e.id}`, name: tags.name ?? '', tags, poly, closed: closed || poly.length === 1 });
  }
  return out;
}

const num = (s: string | undefined) => {
  if (!s) return null;
  const m = s.replace(',', '.').match(/-?\d+(\.\d+)?/);
  if (!m) return null;
  const v = parseFloat(m[0]);
  return /ft|'/.test(s) ? v * 0.3048 : v;
};

/** Height estimate for an OSM feature, metres above its ground. */
export function estimateHeight(t: Record<string, string>): { height: number; estimated: boolean; kind: Obstacle['kind'] } {
  const kind: Obstacle['kind'] =
    t.natural === 'tree' || t.natural === 'tree_row' || t.natural === 'wood' || t.landuse === 'forest' ? 'tree'
      : t.building === 'church' || t.building === 'cathedral' || t.building === 'chapel' || t.amenity === 'place_of_worship' ? 'church'
        : t.man_made === 'tower' || t.man_made === 'mast' || t.man_made === 'chimney' || t['tower:type'] || t.power === 'tower' ? 'tower'
          : t.historic === 'castle_wall' || t.barrier === 'wall' || t.historic === 'city_walls' ? 'wall'
            : 'building';
  const h = num(t.height) ?? num(t['building:height']);
  if (h != null) return { height: h, estimated: false, kind };
  const lv = num(t['building:levels']);
  if (lv != null) return { height: lv * 3 + (num(t['roof:levels']) ?? 0) * 2.5 + 1.5, estimated: true, kind };
  const rules: Record<string, number> = {
    cathedral: 30, church: 18, chapel: 9, castle: 14, tower: 22, mast: 25, chimney: 20, crane: 35, power_tower: 25, power_pole: 9,
    apartments: 13, commercial: 10, retail: 7, office: 13, hotel: 13, house: 7, detached: 7, residential: 8, terrace: 8,
    garage: 3, garages: 3, shed: 3, roof: 4, industrial: 9, warehouse: 9, school: 9, hospital: 13, public: 10, civic: 10,
    tree: 10, tree_row: 10, wood: 14, forest: 16, castle_wall: 12, city_walls: 10, wall: 3,
  };
  const key = t.building === 'yes' || !t.building
    ? (t.man_made === 'tower' ? 'tower' : t.man_made ?? (t.power === 'tower' ? 'power_tower' : t.power === 'pole' ? 'power_pole' : t.historic ?? t.natural ?? t.landuse ?? 'residential'))
    : t.building;
  return { height: rules[key] ?? 8, estimated: true, kind };
}

/** Turn features into obstacles (heights relative to `ground`; refine per obstacle later with terrain). */
export function toObstacles(features: OsmFeature[], ground: number): Obstacle[] {
  return features
    .filter((f) => f.closed || f.tags.power === 'line' || f.tags.natural === 'tree_row')
    .filter((f) => !(f.tags.historic === 'castle' && !f.tags.building))
    .map((f) => {
      const e = estimateHeight(f.tags);
      return {
        id: f.id, name: f.name || (e.kind === 'tree' ? 'tree' : f.tags.building && f.tags.building !== 'yes' ? f.tags.building : e.kind),
        kind: e.kind, poly: f.poly, ground, height: e.height, estimated: e.estimated,
        radius: f.poly.length === 1 ? (e.kind === 'tree' ? 4 : 2) : undefined,
      };
    });
}

const SUBJECT_TAGS = ['historic', 'tourism', 'amenity', 'building', 'man_made', 'bridge', 'leisure'];

/** Features that could be the subject at a tapped/searched point: containing it, or within 40 m. */
export function subjectCandidates(features: OsmFeature[], at: XY): OsmFeature[] {
  const score = (f: OsmFeature) => {
    let s = 0;
    if (f.tags.historic === 'castle' || f.tags.historic === 'fort') s += 50;
    if (f.tags.historic) s += 20;
    if (f.tags.building === 'church' || f.tags.building === 'cathedral') s += 15;
    if (f.tags.man_made === 'bridge' || f.tags.man_made === 'lighthouse' || f.tags.man_made === 'tower') s += 15;
    if (f.name) s += 10;
    if (inside(at, f.poly)) s += 30;
    s -= polyDist(at, f.poly);
    return s;
  };
  return features
    .filter((f) => f.closed && f.poly.length >= 3 && SUBJECT_TAGS.some((k) => f.tags[k]))
    .filter((f) => polyDist(at, f.poly) <= 60)
    .sort((a, b) => score(b) - score(a));
}

/** Tall parts inside a subject footprint (keeps, towers, spires) taken from the feature list. */
export function tallPartsInside(features: OsmFeature[], subject: XY[], ground: number): Obstacle[] {
  return toObstacles(features.filter((f) => f.closed && (f.tags.man_made === 'tower' || f.tags['building:part'] || /torre|tower|keep|menagem/i.test(f.name)) && inside(centroid(f.poly), subject)), ground)
    .map((o) => ({ ...o, kind: 'tower' as const }));
}
