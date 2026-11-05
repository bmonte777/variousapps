export interface Place {
  name: string;
  detail: string;
  lat: number;
  lon: number;
}

/** Place-name search with the free Open-Meteo geocoder. */
export async function searchPlaces(query: string): Promise<Place[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=7&language=en&format=json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Place search failed (HTTP ${res.status})`);
  const json = (await res.json()) as {
    results?: { name: string; latitude: number; longitude: number; admin1?: string; country?: string }[];
  };
  return (json.results ?? []).map((r) => ({
    name: r.name,
    detail: [r.admin1, r.country].filter(Boolean).join(', '),
    lat: r.latitude,
    lon: r.longitude,
  }));
}
