/** Mission pack: DJI Fly KMZs, Google Earth KML (with camera notes), GPX for CoMaps, JSON summary. */
import { LocalFrame, centroid, polar, bearing, dist } from './geo';
import { missionTiming, type MissionTiming } from './timing';
import { buildWpml, packKmz, validateKmz, DEFAULT_HEADER, type WpmlHeader } from './wpml';
import type { Mission, Plan } from './types';
import { webodmPresets, webodmJson, processingText } from './processing';
import { summaryText } from './summary';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!);

export interface PackFile { name: string; data: Uint8Array | string; mime: string }
export interface MissionReport { id: string; name: string; file: string; waypoints: number; photos: number; timing: MissionTiming; hMin: number; hMax: number; problems: string[] }

export function timingFor(plan: Plan, m: Mission): MissionTiming {
  return missionTiming(m, { takeoff: plan.takeoff.pos, rthHeight: plan.options.rthHeight });
}

export function missionKmz(plan: Plan, m: Mission, header: WpmlHeader = DEFAULT_HEADER): Uint8Array {
  const frame = new LocalFrame(plan.origin);
  return packKmz(buildWpml(m, frame, timingFor(plan, m), header));
}

const COLORS: Record<string, string> = { T0: 'ff00a5ff', S: 'ff3c14dc', S1: 'ff3c14dc', S2: 'ff7a3cdc', S3: 'ffb03cdc', D: 'ff2fb07a', C1: 'ff00d7ff', C2: 'ffc03cff', C3: 'ffffffff' };

export function googleEarthKml(plan: Plan, title: string): string {
  const f = new LocalFrame(plan.origin);
  const abs = (h: number) => (plan.takeoff.ground + h).toFixed(1);
  const ll = (p: { x: number; y: number }) => f.toLL(p);
  const out: string[] = ['<?xml version="1.0" encoding="UTF-8"?>', '<kml xmlns="http://www.opengis.net/kml/2.2"><Document>', `<name>${esc(title)} — Mavic 4 Pro missions</name>`,
    `<description>Heights are absolute: take-off ground ${plan.takeoff.ground.toFixed(0)} m + mission height. Open in Google Earth to see the paths in 3D.</description>`];
  for (const [k, c] of Object.entries(COLORS)) {
    out.push(`<Style id="${k}"><LineStyle><color>${c}</color><width>3</width></LineStyle><PolyStyle><color>33${c.slice(2)}</color></PolyStyle><IconStyle><color>${c}</color><scale>0.5</scale><Icon><href>http://maps.google.com/mapfiles/kml/shapes/placemark_circle.png</href></Icon></IconStyle></Style>`);
  }
  const t = ll(plan.takeoff.pos), c = ll(plan.centre);
  out.push(`<Placemark><name>Take-off${plan.takeoff.name ? ` (${esc(plan.takeoff.name)})` : ''}</name><Point><coordinates>${t.lon.toFixed(7)},${t.lat.toFixed(7)},0</coordinates></Point></Placemark>`);
  out.push(`<Placemark><name>${esc(plan.subject.name || 'Subject')} — camera target</name><Point><coordinates>${c.lon.toFixed(7)},${c.lat.toFixed(7)},0</coordinates></Point></Placemark>`);
  for (const m of plan.missions) {
    const style = COLORS[m.id] ? m.id : 'S';
    out.push(`<Folder><name>${esc(`${m.id} · ${m.name}`)}</name><description>${esc(`Set in DJI Fly before starting (not stored in the mission file): ${m.cameraNote}`)}</description>`);
    const coords = m.wps.map((w) => { const p = ll(w); return `${p.lon.toFixed(7)},${p.lat.toFixed(7)},${abs(w.h)}`; }).join(' ');
    out.push(`<Placemark><name>${m.id} path</name><styleUrl>#${style}</styleUrl><LineString><extrude>1</extrude><altitudeMode>absolute</altitudeMode><coordinates>${coords}</coordinates></LineString></Placemark>`);
    m.wps.forEach((w, i) => {
      const p = ll(w);
      out.push(`<Placemark><name>${m.id}-${String(i + 1).padStart(2, '0')}</name><description>${esc(`${w.tag} · height ${w.h} m · gimbal ${w.pitch}° · heading ${w.head.toFixed(0)}°`)}</description><styleUrl>#${style}</styleUrl><Point><altitudeMode>absolute</altitudeMode><coordinates>${p.lon.toFixed(7)},${p.lat.toFixed(7)},${abs(w.h)}</coordinates></Point></Placemark>`);
    });
    out.push('</Folder>');
  }
  out.push('</Document></kml>');
  return out.join('\n');
}

/** Take-off waypoint plus a walking loop ~10 m outside the footprint for ground photos (check access on site). */
export function groundGpx(plan: Plan, title: string, offset = 10): string {
  const f = new LocalFrame(plan.origin);
  const c = centroid(plan.subject.poly);
  const loop = plan.subject.poly.map((p) => polar(c, dist(c, p) + offset, bearing(c, p)));
  loop.push(loop[0]);
  const t = f.toLL(plan.takeoff.pos);
  const pts = loop.map((p) => f.toLL(p)).map((p) => `<trkpt lat="${p.lat.toFixed(7)}" lon="${p.lon.toFixed(7)}"></trkpt>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="MyMavic4" xmlns="http://www.topografix.com/GPX/1/1">` +
    `<wpt lat="${t.lat.toFixed(7)}" lon="${t.lon.toFixed(7)}"><name>${esc(`${title} — drone take-off`)}</name></wpt>` +
    `<trk><name>${esc(`${title} — ground photo loop`)}</name><trkseg>${pts}</trkseg></trk></gpx>`;
}

export function buildPack(plan: Plan, title: string, header: WpmlHeader = DEFAULT_HEADER): { files: PackFile[]; reports: MissionReport[] } {
  const files: PackFile[] = [];
  const reports: MissionReport[] = [];
  for (const m of plan.missions) {
    const kmz = missionKmz(plan, m, header);
    files.push({ name: m.fileName, data: kmz, mime: 'application/vnd.google-earth.kmz' });
    reports.push({
      id: m.id, name: m.name, file: m.fileName, waypoints: m.wps.length, photos: m.wps.reduce((a, w) => a + (w.act === 'photo' ? w.shots?.length ?? 1 : 0), 0),
      timing: timingFor(plan, m), hMin: Math.min(...m.wps.map((w) => w.h)), hMax: Math.max(...m.wps.map((w) => w.h)), problems: validateKmz(kmz),
    });
  }
  const slug = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mission';
  files.push({ name: `${slug}_GoogleEarth.kml`, data: googleEarthKml(plan, title), mime: 'application/vnd.google-earth.kml+xml' });
  files.push({ name: `${slug}_ground-loop.gpx`, data: groundGpx(plan, title), mime: 'application/gpx+xml' });
  files.push({ name: `${slug}_summary.txt`, data: summaryText(plan, reports, title, new LocalFrame(plan.origin)), mime: 'text/plain' });
  const odm = webodmPresets(plan);
  if (odm.length) files.push({ name: `${slug}_webodm-presets.json`, data: webodmJson(plan), mime: 'application/json' });
  files.push({ name: `${slug}_processing.txt`, data: processingText(plan, title), mime: 'text/plain' });
  files.push({ name: `${slug}_plan.json`, data: JSON.stringify({ title, plan, reports }, null, 1), mime: 'application/json' });
  return { files, reports };
}
