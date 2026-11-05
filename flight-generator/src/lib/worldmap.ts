// Offline world map for the route views: Natural Earth land (world-atlas, 110 m) drawn with d3-geo.
import { geoGraticule10, geoInterpolate, geoNaturalEarth1, geoPath, type GeoProjection } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import land110 from 'world-atlas/land-110m.json';
import type { Flight } from './engine/generate.ts';

const topo = land110 as unknown as Topology<{ land: GeometryCollection }>;
export const LAND = feature(topo, topo.objects.land);
export const GRATICULE = geoGraticule10();

export function routeLine(f: Flight): GeoJSON.LineString {
  const interp = geoInterpolate([f.dep.lon, f.dep.lat], [f.arr.lon, f.arr.lat]);
  const coords: [number, number][] = [];
  const n = Math.max(8, Math.ceil(f.distanceNm / 60));
  for (let i = 0; i <= n; i++) coords.push(interp(i / n) as [number, number]);
  return { type: 'LineString', coordinates: coords };
}

/** World view, or fitted to the given flights (rotated so routes never wrap the map edge). */
export function projectionFor(flights: Flight[], width: number, height: number, fit: boolean): GeoProjection {
  const p = geoNaturalEarth1();
  if (!fit || !flights.length) {
    // centre on the flights' mean longitude so Pacific sets aren't split
    const lon = flights.length ? meanLon(flights) : 0;
    p.rotate([-lon, 0]).fitExtent([[6, 6], [width - 6, height - 6]], { type: 'Sphere' });
    return p;
  }
  p.rotate([-meanLon(flights), 0]);
  const lines = flights.map(routeLine);
  const pad = Math.min(width, height) * 0.16;
  p.fitExtent([[pad, pad], [width - pad, height - pad]], { type: 'GeometryCollection', geometries: lines });
  // don't zoom in further than a few hundred nm across
  const maxScale = width * 3.2;
  if (p.scale() > maxScale) {
    const c = p.invert!([width / 2, height / 2])!;
    p.scale(maxScale);
    const after = p(c)!;
    const t = p.translate();
    p.translate([t[0] + width / 2 - after[0], t[1] + height / 2 - after[1]]);
  }
  return p;
}

function meanLon(flights: Flight[]) {
  // circular mean of all endpoints
  let x = 0;
  let y = 0;
  for (const f of flights)
    for (const a of [f.dep, f.arr]) {
      const r = (a.lon * Math.PI) / 180;
      x += Math.cos(r);
      y += Math.sin(r);
    }
  return (Math.atan2(y, x) * 180) / Math.PI;
}

export { geoPath };
