// KML export for Google Earth: both flight paths at their real heights (one line per phase, coloured
// by phase type), a pin at the start of every phase with its camera settings, the ship's track and
// berth outline, the take-off point, and time-stamped tracks so Google Earth's time slider replays
// the drone and the ship together.
import { clock, type Model, type ShotsData } from './flight';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function buildKml(model: Model): string {
  const d: ShotsData = model.data;
  const c = d.meta.conventions as { origin_latlon: [number, number]; m_per_deg_lat: number; m_per_deg_lon: number; t0_local: string };
  const [lat0, lon0] = c.origin_latlon;
  const ll = (x: number, y: number, z = 0) => `${(lon0 + x / c.m_per_deg_lon).toFixed(7)},${(lat0 + y / c.m_per_deg_lat).toFixed(7)},${z.toFixed(1)}`;
  const t0 = new Date(c.t0_local + 'Z').getTime();                 // WET = UTC in November
  const when = (t: number) => new Date(t0 + t * 1000).toISOString().replace('.000', '');
  // KML colours are aabbggrr
  const styles: Record<string, string> = { shot: 'ff42b9f4', stills: 'ffea92c7', move: 'ffb8a67a', ground: 'ff938f8a' };
  const styleOf = (type: string) => (type === 'shot' ? 'shot' : type === 'stills' ? 'stills' : ['preflight', 'takeoff', 'landing'].includes(type) ? 'ground' : 'move');
  const out: string[] = [];
  out.push('<?xml version="1.0" encoding="UTF-8"?>', '<kml xmlns="http://www.opengis.net/kml/2.2" xmlns:gx="http://www.google.com/kml/ext/2.2">', '<Document>',
    `<name>${esc(d.meta.title)} — ${esc(d.ship.name)}</name>`,
    `<description>${esc(`Plan v${d.meta.version}, generated ${d.meta.generated}. Heights are metres above the water (absolute). Times are local (WET).`)}</description>`);
  for (const [k, col] of Object.entries(styles)) out.push(`<Style id="${k}"><LineStyle><color>${col}</color><width>${k === 'shot' || k === 'stills' ? 4 : 2}</width></LineStyle><PolyStyle><color>33${col.slice(2)}</color></PolyStyle><IconStyle><scale>0.7</scale></IconStyle></Style>`);
  out.push('<Style id="ship"><LineStyle><color>ffffffff</color><width>2</width></LineStyle><PolyStyle><color>88ffffff</color></PolyStyle></Style>');

  out.push('<Placemark><name>Take-off / landing — Cacilhas</name><Point><coordinates>' + ll(0, 0, 2) + '</coordinates></Point></Placemark>');

  for (const { flight, track } of model.flights) {
    out.push(`<Folder><name>${esc(flight.name)}</name>`);
    for (const p of flight.phases) {
      const pts: string[] = [];
      for (let t = p.t_start; t <= p.t_end + 1e-6; t += 1) { const k = model.kin(Math.min(t, p.t_end), track); pts.push(ll(k.x, k.y, k.z)); }
      const k0 = model.kin(p.t_start, track);
      const cam = p.camera;
      const desc = [p.purpose, cam ? `${cam.lens_label}; ${cam.resolution}${cam.fps ? ' ' + cam.fps + ' fps' : ''}; ${cam.shutter}, ISO ${cam.iso}, ${cam.aperture}, ${cam.nd}` : '',
        `Height ${p.altitude_range_m[0]}–${p.altitude_range_m[1]} m, speed ${p.speed_range_ms[0]}–${p.speed_range_ms[1]} m/s, gimbal ${p.gimbal_range_deg[0]}…${p.gimbal_range_deg[1]}°`,
        p.sticks.map((s, i) => `Stick plan ${i + 1}: left ${s.left_stick}; right ${s.right_stick}`).join('\n')].filter(Boolean).join('\n');
      out.push(`<Folder><name>${p.id} ${esc(p.name)}</name>`,
        `<Placemark><name>${p.id} ${p.clock_start}</name><description>${esc(desc)}</description><styleUrl>#${styleOf(p.type)}</styleUrl><Point><altitudeMode>absolute</altitudeMode><coordinates>${ll(k0.x, k0.y, k0.z)}</coordinates></Point></Placemark>`);
      if (p.altitude_range_m[1] > 2.05) out.push(`<Placemark><name>${p.id} path</name><styleUrl>#${styleOf(p.type)}</styleUrl><LineString><extrude>${p.type === 'shot' ? 1 : 0}</extrude><altitudeMode>absolute</altitudeMode><coordinates>${pts.join(' ')}</coordinates></LineString></Placemark>`);
      out.push('</Folder>');
    }
    // time-stamped track for the time slider
    out.push(`<Placemark><name>Drone, ${esc(flight.id)} (time slider)</name><gx:Track><altitudeMode>absolute</altitudeMode>`);
    const w: string[] = [], g: string[] = [];
    for (let t = flight.t_takeoff; t <= flight.t_landed; t += 2) { const k = model.kin(t, track); w.push(`<when>${when(t)}</when>`); g.push(`<gx:coord>${ll(k.x, k.y, k.z).replace(/,/g, ' ')}</gx:coord>`); }
    out.push(w.join(''), g.join(''), '</gx:Track></Placemark></Folder>');
  }

  // ship
  out.push(`<Folder><name>${esc(d.ship.name)}</name>`);
  const sp: string[] = [], sw: string[] = [], sg: string[] = [];
  for (let t = d.ship.keyframes[0].t; t <= d.ship.t_berthed + 1; t += 10) {
    const s = model.shipState(Math.min(t, d.ship.t_berthed)); sp.push(ll(s.x, s.y, 0)); sw.push(`<when>${when(t)}</when>`); sg.push(`<gx:coord>${ll(s.x, s.y, 0).replace(/,/g, ' ')}</gx:coord>`);
  }
  out.push(`<Placemark><name>Ship track (assumed)</name><styleUrl>#ship</styleUrl><LineString><tessellate>1</tessellate><coordinates>${sp.join(' ')}</coordinates></LineString></Placemark>`);
  out.push(`<Placemark><name>Ship (time slider)</name><gx:Track>${sw.join('')}${sg.join('')}</gx:Track></Placemark>`);
  const outline = (t: number, name: string) => {
    const s = model.shipState(t), h = s.heading * Math.PI / 180, L2 = d.ship.length_m / 2, B2 = d.ship.beam_m / 2;
    const corner = (f: number, r: number) => ll(s.x + f * Math.sin(h) + r * Math.cos(h), s.y + f * Math.cos(h) - r * Math.sin(h), d.ship.hull_deck_m);
    const ring = [corner(L2, 0), corner(L2 * 0.72, B2), corner(-L2, B2), corner(-L2, -B2), corner(L2 * 0.72, -B2), corner(L2, 0)].join(' ');
    out.push(`<Placemark><name>${esc(name)}</name><styleUrl>#ship</styleUrl><Polygon><extrude>1</extrude><altitudeMode>absolute</altitudeMode><outerBoundaryIs><LinearRing><coordinates>${ring}</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>`);
  };
  outline(d.ship.t_bridge, `Ship under the bridge, ${clock(d.ship.t_bridge)}`);
  outline(d.ship.t_berthed, `Ship alongside, ${clock(d.ship.t_berthed)}`);
  out.push('</Folder>', '</Document>', '</kml>');
  return out.join('\n');
}
