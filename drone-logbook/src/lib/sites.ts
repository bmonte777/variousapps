import { data } from './data.svelte';
import { haversine } from './geo';
import type { AnyItem, Flight, Site } from './models';
import { uid } from './models';
import { settings } from './settings.svelte';

/** Find the site this take-off belongs to, or add a new one to `pending`. */
export function assignSite(f: Flight, pending: AnyItem[]): string | undefined {
  if (!f.takeoff || Math.abs(f.takeoff.lat) < 0.001) return undefined;
  const radius = settings.siteRadiusM || 600;
  const all = [...data.sites, ...(pending.filter((p) => p.kind === 'site') as Site[])];
  let best: Site | null = null;
  let bd = Infinity;
  for (const s of all) {
    const d = haversine(s.lat, s.lng, f.takeoff.lat, f.takeoff.lng);
    if (d < (s.radiusM || radius) && d < bd) {
      bd = d;
      best = s;
    }
  }
  if (best) return best.id;
  const site: Site = {
    id: uid('si_'),
    kind: 'site',
    createdAt: 0,
    updatedAt: 0,
    name: f.place ? f.place.split(',')[0] : `Site ${data.sites.length + 1}`,
    lat: f.takeoff.lat,
    lng: f.takeoff.lng,
    radiusM: radius,
    notes: '',
  };
  pending.push(site);
  return site.id;
}

export interface SiteStat {
  site: Site;
  flights: Flight[];
  seconds: number;
  distance: number;
  last: number;
}

export function siteStats(): SiteStat[] {
  const map = new Map<string, SiteStat>();
  for (const s of data.sites) map.set(s.id, { site: s, flights: [], seconds: 0, distance: 0, last: 0 });
  for (const f of data.flights) {
    const st = f.siteId ? map.get(f.siteId) : undefined;
    if (!st) continue;
    st.flights.push(f);
    st.seconds += f.durationS;
    st.distance += f.distanceM;
    st.last = Math.max(st.last, f.startTime);
  }
  return [...map.values()].filter((s) => s.flights.length).sort((a, b) => b.flights.length - a.flights.length || b.last - a.last);
}

/** Re-group every take-off with the current radius (Settings → Sites). Keeps existing site names. */
export async function regroupSites() {
  const radius = settings.siteRadiusM || 600;
  const flights = [...data.flights].sort((a, b) => a.startTime - b.startTime);
  const sites: Site[] = data.sites.map((s) => ({ ...s, radiusM: radius }));
  const used = new Set<string>();
  const changed: AnyItem[] = [];
  for (const f of flights) {
    if (!f.takeoff || Math.abs(f.takeoff.lat) < 0.001) continue;
    let best: Site | null = null;
    let bd = Infinity;
    for (const s of sites) {
      const d = haversine(s.lat, s.lng, f.takeoff.lat, f.takeoff.lng);
      if (d < radius && d < bd) {
        bd = d;
        best = s;
      }
    }
    if (!best) {
      best = { id: uid('si_'), kind: 'site', createdAt: 0, updatedAt: 0, name: f.place ? f.place.split(',')[0] : `Site ${sites.length + 1}`, lat: f.takeoff.lat, lng: f.takeoff.lng, radiusM: radius, notes: '' };
      sites.push(best);
      changed.push(best);
    }
    used.add(best.id);
    if (f.siteId !== best.id) changed.push({ ...f, siteId: best.id });
  }
  for (const s of sites) if (!used.has(s.id) && data.get(s.id)) changed.push({ ...s, deleted: true });
  await data.saveMany(changed);
}
