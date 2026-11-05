import { http } from './platform';

/** Reverse-geocode a take-off point to a short place name (Nominatim, OpenStreetMap). */
export async function placeName(lat: number, lng: number): Promise<string> {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(6)}&lon=${lng.toFixed(6)}&zoom=14&addressdetails=1&accept-language=en`;
  const res = await http(url, { headers: { 'User-Agent': 'DroneLogbook/1.0 (personal logbook app)', Accept: 'application/json' }, timeoutMs: 15000 });
  if (!res.ok) throw new Error(`Nominatim ${res.status}`);
  const j = res.json<{ name?: string; address?: Record<string, string>; display_name?: string }>();
  const a = j.address || {};
  const local = a.hamlet || a.village || a.suburb || a.neighbourhood || a.town || a.city_district || a.locality || a.city || a.municipality || j.name;
  const wider = a.city || a.town || a.municipality || a.county || a.state;
  const country = a.country_code ? a.country_code.toUpperCase() : '';
  const parts = [local, wider !== local ? wider : '', country].filter(Boolean);
  if (parts.length) return parts.join(', ');
  return (j.display_name || '').split(',').slice(0, 3).join(',').trim();
}
