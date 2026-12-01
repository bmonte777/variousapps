/**
 * Subject input: a place name, coordinates in almost any format, or a map link.
 * Name search uses MapTiler geocoding (Bruno's key), with Nominatim as fallback.
 */
import type { LatLon } from './types';

const NUM = '(-?\\d+(?:\\.\\d+)?)';
const ok = (lat: number, lon: number): LatLon | null =>
  Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;

/** Decimal, DMS (either hemisphere style), Google Maps / OSM / geo: links. Null if not coordinates. */
export function parseCoords(input: string): LatLon | null {
  const s = (input || '').trim();
  if (!s) return null;
  let m: RegExpMatchArray | null;
  if ((m = s.match(new RegExp(`!3d${NUM}!4d${NUM}`)))) return ok(+m[1], +m[2]);
  if ((m = s.match(new RegExp(`@${NUM},${NUM}`)))) return ok(+m[1], +m[2]);
  if ((m = s.match(new RegExp(`[?&#](?:q|ll|query|center|daddr|mlat)=${NUM}(?:,|%2C|&mlon=)\\s*${NUM}`, 'i')))) return ok(+m[1], +m[2]);
  if ((m = s.match(new RegExp(`map=\\d+/${NUM}/${NUM}`)))) return ok(+m[1], +m[2]);
  if ((m = s.match(new RegExp(`geo:${NUM},${NUM}`, 'i')))) return ok(+m[1], +m[2]);
  const body = `(\\d+(?:[.,]\\d+)?)\\s*[°º]\\s*(?:(\\d+(?:[.,]\\d+)?)\\s*['′’]\\s*)?(?:(\\d+(?:[.,]\\d+)?)\\s*(?:["″”]|''))?`;
  const re = /^[NSEW]/i.test(s) ? new RegExp(`([NSEW])\\s*${body}()`, 'gi') : new RegExp(`()${body}\\s*([NSEW])?`, 'gi');
  const parts = [...s.matchAll(re)];
  if (parts.length >= 2) {
    const v = parts.slice(0, 2).map((x) => {
      const f = (n?: string) => (n ? parseFloat(n.replace(',', '.')) : 0);
      let d = f(x[2]) + f(x[3]) / 60 + f(x[4]) / 3600;
      const h = (x[1] || x[5] || '').toUpperCase();
      if (h === 'S' || h === 'W') d = -d;
      return { d, h };
    });
    if (/[EW]/.test(v[0].h) && /[NS]/.test(v[1].h)) return ok(v[1].d, v[0].d);
    return ok(v[0].d, v[1].d);
  }
  if ((m = s.match(new RegExp(`^${NUM}\\s*°?\\s*([NS])?[\\s,;]+${NUM}\\s*°?\\s*([EW])?$`, 'i')))) {
    let a = +m[1], b = +m[3];
    if (m[2] && /s/i.test(m[2])) a = -Math.abs(a);
    if (m[4] && /w/i.test(m[4])) b = -Math.abs(b);
    return ok(a, b);
  }
  return null;
}

export interface Place { name: string; lat: number; lon: number; kind?: string }

export const maptilerGeocodeUrl = (q: string, key: string, near?: LatLon) =>
  `https://api.maptiler.com/geocoding/${encodeURIComponent(q)}.json?key=${encodeURIComponent(key)}&limit=8&language=en${near ? `&proximity=${near.lon},${near.lat}` : ''}`;

export function parseMaptilerGeocode(j: { features?: { place_name?: string; text?: string; center?: [number, number]; place_type?: string[] }[] }): Place[] {
  return (j.features ?? []).filter((f) => f.center).map((f) => ({ name: f.place_name ?? f.text ?? '', lon: f.center![0], lat: f.center![1], kind: f.place_type?.[0] }));
}

export const nominatimUrl = (q: string) => `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=8&q=${encodeURIComponent(q)}`;
export const parseNominatim = (j: { display_name: string; lat: string; lon: string; type?: string }[]): Place[] =>
  j.map((r) => ({ name: r.display_name, lat: +r.lat, lon: +r.lon, kind: r.type }));

/** Esri World Geocoder (no key needed for plain searches); good at landmarks and monuments. */
export const esriGeocodeUrl = (q: string, near?: LatLon) =>
  `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?f=json&maxLocations=8&outFields=Type,Place_addr&singleLine=${encodeURIComponent(q)}${near ? `&location=${near.lon},${near.lat}` : ''}`;
export function parseEsriGeocode(j: { candidates?: { address?: string; location?: { x: number; y: number }; score?: number; attributes?: { Type?: string; Place_addr?: string } }[] }): Place[] {
  return (j.candidates ?? []).filter((c) => c.location && (c.score ?? 100) >= 70).map((c) => ({
    name: [c.address, c.attributes?.Place_addr].filter((x, i, a) => x && a.indexOf(x) === i).join(' — '),
    lat: c.location!.y, lon: c.location!.x, kind: c.attributes?.Type,
  }));
}
