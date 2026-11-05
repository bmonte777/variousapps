import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { jsPDF } from 'jspdf';
import { data, decodeTrackBlob, encodeTrack, loadTrack } from './data.svelte';
import { allBlobPaths, getBlob, getKeychains, putBlob, putKeychains } from './db';
import { compass, fmtDate, fmtDist, fmtDur, fmtHeight, fmtSpeed, fmtTemp, fmtTime } from './geo';
import type { AnyItem, Flight, Track } from './models';
import { saveFile } from './platform';
import { siteStats } from './sites';

const esc = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!);

export function flightTitle(f: Flight) {
  return `${fmtDate(f.startTime)} ${fmtTime(f.startTime)} — ${f.place || 'Flight'}`;
}
function fileBase(f: Flight) {
  const d = new Date(f.startTime);
  const p = (n: number) => String(n).padStart(2, '0');
  const place = (f.place || 'flight').split(',')[0].replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}_${place}`;
}

async function needTrack(f: Flight): Promise<Track> {
  const t = await loadTrack(f);
  if (!t) throw new Error('Track not on this device yet — sync first.');
  return t;
}

export async function exportGpx(f: Flight) {
  const t = await needTrack(f);
  const pts = t.t
    .map((s, i) => `      <trkpt lat="${t.lat[i]}" lon="${t.lng[i]}"><ele>${t.alt[i]}</ele><time>${new Date(f.startTime + s * 1000).toISOString()}</time></trkpt>`)
    .join('\n');
  const gpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Drone Logbook" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata><name>${esc(flightTitle(f))}</name><time>${new Date(f.startTime).toISOString()}</time></metadata>
  <wpt lat="${t.home.lat}" lon="${t.home.lng}"><name>Home point</name></wpt>
  <trk>
    <name>${esc(flightTitle(f))}</name>
    <desc>${esc([f.aircraftName, f.tags.join(', '), f.notes].filter(Boolean).join(' · '))}</desc>
    <trkseg>
${pts}
    </trkseg>
  </trk>
</gpx>
`;
  return saveFile(`${fileBase(f)}.gpx`, gpx, 'application/gpx+xml');
}

export async function exportKml(f: Flight) {
  const t = await needTrack(f);
  const coords = t.t.map((_, i) => `${t.lng[i]},${t.lat[i]},${t.alt[i]}`).join(' ');
  const ground = t.t.map((_, i) => `${t.lng[i]},${t.lat[i]},0`).join(' ');
  const when = t.t.map((s) => `        <when>${new Date(f.startTime + s * 1000).toISOString()}</when>`).join('\n');
  const gx = t.t.map((_, i) => `        <gx:coord>${t.lng[i]} ${t.lat[i]} ${t.alt[i]}</gx:coord>`).join('\n');
  const media = data
    .mediaFor(f.id)
    .filter((m) => m.lat != null)
    .map((m) => `    <Placemark><name>${esc(m.fileName)}</name><styleUrl>#media</styleUrl><Point><coordinates>${m.lng},${m.lat},0</coordinates></Point></Placemark>`)
    .join('\n');
  const kml = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2" xmlns:gx="http://www.google.com/kml/ext/2.2">
  <Document>
    <name>${esc(flightTitle(f))}</name>
    <description>${esc(`${f.aircraftName} · ${fmtDur(f.durationS)} · ${fmtDist(f.distanceM)} · max ${fmtHeight(f.maxHeightM)}${f.notes ? '\n' + f.notes : ''}`)}</description>
    <Style id="track"><LineStyle><color>ff2a8cf0</color><width>3</width></LineStyle><PolyStyle><color>402a8cf0</color></PolyStyle></Style>
    <Style id="ground"><LineStyle><color>99ffffff</color><width>1.5</width></LineStyle></Style>
    <Style id="home"><IconStyle><Icon><href>http://maps.google.com/mapfiles/kml/paddle/H.png</href></Icon></IconStyle></Style>
    <Style id="media"><IconStyle><scale>0.7</scale><Icon><href>http://maps.google.com/mapfiles/kml/shapes/camera.png</href></Icon></IconStyle></Style>
    <Placemark><name>Home point</name><styleUrl>#home</styleUrl><Point><coordinates>${t.home.lng},${t.home.lat},0</coordinates></Point></Placemark>
    <Placemark>
      <name>Flight path (3D)</name><styleUrl>#track</styleUrl>
      <LineString><extrude>1</extrude><tessellate>0</tessellate><altitudeMode>absolute</altitudeMode><coordinates>${coords}</coordinates></LineString>
    </Placemark>
    <Placemark>
      <name>Ground track</name><styleUrl>#ground</styleUrl>
      <LineString><tessellate>1</tessellate><altitudeMode>clampToGround</altitudeMode><coordinates>${ground}</coordinates></LineString>
    </Placemark>
    <Placemark>
      <name>Replay</name><styleUrl>#track</styleUrl>
      <gx:Track><altitudeMode>absolute</altitudeMode>
${when}
${gx}
      </gx:Track>
    </Placemark>
${media}
  </Document>
</kml>
`;
  return saveFile(`${fileBase(f)}.kml`, kml, 'application/vnd.google-earth.kml+xml');
}

export async function exportCsv(f: Flight) {
  const t = await needTrack(f);
  const head = 'time_utc,seconds,latitude,longitude,height_m,altitude_m,speed_ms,vertical_ms,distance_home_m,battery_pct,voltage_v,current_a,cell_gap_v,motors_on,photo,recording,yaw_deg,gimbal_pitch_deg';
  const rows = t.t.map((s, i) =>
    [new Date(f.startTime + s * 1000).toISOString(), s, t.lat[i], t.lng[i], t.h[i], t.alt[i], t.spd[i], t.vs[i], t.dist[i], t.pct[i], t.volt[i], t.amp[i], t.dev[i], t.motor[i], t.photo[i], t.rec[i], t.yaw[i], t.gpitch[i]].join(','),
  );
  return saveFile(`${fileBase(f)}.csv`, head + '\n' + rows.join('\n') + '\n', 'text/csv');
}

/** Mytravels points of interest: one Point per site (Mytravels → Import → GeoJSON). */
export async function exportSitesGeoJson() {
  const fc = {
    type: 'FeatureCollection',
    features: siteStats().map((s) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [round(s.site.lng, 6), round(s.site.lat, 6)] },
      properties: {
        name: s.site.name,
        description: `Drone site · ${s.flights.length} flight${s.flights.length === 1 ? '' : 's'} · ${(s.seconds / 3600).toFixed(1)} h · last ${fmtDate(s.last)}${s.site.notes ? '\n' + s.site.notes : ''}`,
        category: 'Drone site',
        tags: ['drone'],
        flights: s.flights.length,
        hours: round(s.seconds / 3600, 2),
        lastFlight: new Date(s.last).toISOString(),
        source: 'Drone Logbook',
      },
    })),
  };
  return saveFile('Drone sites.geojson', JSON.stringify(fc, null, 1), 'application/geo+json');
}

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

// ---------------- one-page PDF for a client ----------------
export async function exportPdf(f: Flight, mapImage: string | null, profileImage: string | null) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210;
  const M = 14;
  doc.setFillColor(22, 30, 34);
  doc.rect(0, 0, W, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('Flight summary', M, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`${fmtDate(f.startTime, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · take-off ${fmtTime(f.startTime)}`, M, 19);
  doc.text(f.place || '', W - M, 19, { align: 'right' });
  doc.setTextColor(30, 30, 30);

  let y = 32;
  if (mapImage) {
    const h = 92;
    doc.addImage(mapImage, 'PNG', M, y, W - 2 * M, h, undefined, 'FAST');
    doc.setDrawColor(200);
    doc.rect(M, y, W - 2 * M, h);
    y += h + 5;
  }
  const stats: [string, string][] = [
    ['Flight time', fmtDur(f.durationS)],
    ['Distance flown', fmtDist(f.distanceM, 2)],
    ['Max height', fmtHeight(f.maxHeightM)],
    ['Max distance from home', fmtDist(f.maxDistHomeM, 2)],
    ['Top speed', fmtSpeed(f.maxSpeedMs)],
    ['Photos / video', `${f.photoCount} photos · ${f.videoS ? fmtDur(f.videoS) + ' video' : 'no video'}`],
  ];
  const colW = (W - 2 * M) / 3;
  stats.forEach(([k, v], i) => {
    const cx = M + (i % 3) * colW;
    const cy = y + Math.floor(i / 3) * 15;
    doc.setFontSize(8);
    doc.setTextColor(110);
    doc.text(k.toUpperCase(), cx, cy);
    doc.setFontSize(13);
    doc.setTextColor(20);
    doc.text(v, cx, cy + 6);
  });
  y += 32;
  if (profileImage) {
    doc.setFontSize(8);
    doc.setTextColor(110);
    doc.text('HEIGHT OVER TIME', M, y);
    doc.addImage(profileImage, 'PNG', M, y + 2, W - 2 * M, 30, undefined, 'FAST');
    y += 38;
  }
  const rows: [string, string][] = [
    ['Aircraft', `${f.aircraftName || f.product}${f.aircraftSn ? ` (SN ${f.aircraftSn})` : ''}`],
    ['Battery', `${data.batteryBySn(f.battery.sn)?.name || ''} ${f.battery.sn ? 'SN ' + f.battery.sn : ''} · ${f.battery.startPct}% → ${f.battery.endPct}%`.trim()],
    ['Weather at take-off', f.weather ? `Wind ${Math.round(f.weather.windKmh)} km/h ${compass(f.weather.windDir)}, gusts ${Math.round(f.weather.gustKmh)} km/h · ${fmtTemp(f.weather.tempC)} · cloud ${Math.round(f.weather.cloudPct)}%` : 'Not available'],
    ['Take-off point', `${f.takeoff.lat.toFixed(5)}, ${f.takeoff.lng.toFixed(5)}`],
    ['Tags', f.tags.join(', ') || '—'],
  ];
  doc.setFontSize(10);
  for (const [k, v] of rows) {
    doc.setTextColor(110);
    doc.text(k, M, y);
    doc.setTextColor(20);
    doc.text(doc.splitTextToSize(v, W - 2 * M - 48), M + 48, y);
    y += 7;
  }
  if (f.notes) {
    y += 2;
    doc.setTextColor(110);
    doc.text('Notes', M, y);
    doc.setTextColor(20);
    const lines = doc.splitTextToSize(f.notes, W - 2 * M - 48).slice(0, 10);
    doc.text(lines, M + 48, y);
  }
  doc.setFontSize(7);
  doc.setTextColor(150);
  doc.text(`Generated by Drone Logbook · ${new Date().toLocaleString('en-GB')}`, M, 290);
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  return saveFile(`${fileBase(f)}_summary.pdf`, bytes, 'application/pdf');
}

// ---------------- full backup ----------------
export async function exportBackup(): Promise<string> {
  const files: Record<string, Uint8Array> = {};
  const items = data.raw().filter((i) => !i.deleted);
  files['items.json'] = strToU8(JSON.stringify({ app: 'Drone Logbook', v: 1, exported: new Date().toISOString(), items }));
  for (const p of await allBlobPaths()) {
    const b = await getBlob(p);
    if (b) files['blobs/' + p] = new Uint8Array(await b.arrayBuffer());
  }
  const kc: Record<string, unknown> = {};
  for (const f of data.flights) {
    const k = await getKeychains(f.hash);
    if (k) kc[f.hash] = k;
  }
  files['keychains.json'] = strToU8(JSON.stringify(kc));
  const zip = zipSync(files, { level: 6 });
  const d = new Date();
  return saveFile(`DroneLogbook-backup-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.zip`, zip, 'application/zip');
}

export async function restoreBackup(bytes: Uint8Array): Promise<number> {
  const files = unzipSync(bytes);
  const j = JSON.parse(strFromU8(files['items.json'])) as { items: AnyItem[] };
  if (!Array.isArray(j.items)) throw new Error('Not a Drone Logbook backup');
  // newer copy wins
  const local = new Map(data.raw().map((i) => [i.id, i]));
  const incoming = j.items.filter((it) => !local.has(it.id) || it.updatedAt > local.get(it.id)!.updatedAt);
  for (const [name, content] of Object.entries(files)) {
    if (!name.startsWith('blobs/') || !content.length) continue;
    const path = name.slice(6);
    if (path.startsWith('tracks/')) {
      // validate
      await decodeTrackBlob(new Blob([content as BlobPart]));
    }
    await putBlob(path, new Blob([content as BlobPart]));
  }
  if (files['keychains.json']) {
    const kc = JSON.parse(strFromU8(files['keychains.json'])) as Record<string, unknown>;
    for (const [h, k] of Object.entries(kc)) await putKeychains(h, k);
  }
  await data.saveMany(incoming);
  return incoming.length;
}

export { encodeTrack };
