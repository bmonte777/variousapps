// Runs dji-log-parser + the app's decoder over sample DJI flight records.
// Usage: node scripts/test-parser.mjs <folder-with-logs> [DJI_API_KEY]
import { DJILog } from 'dji-log-parser-js';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { buildFlight } from '../src/lib/decode.ts';

const dir = process.argv[2];
const apiKey = process.argv[3] || process.env.DJI_API_KEY || '';
if (!dir) {
  console.error('Give a folder of DJIFlightRecord .txt files');
  process.exit(2);
}

let failures = 0;
const rows = [];
for (const name of readdirSync(dir).filter((n) => n.toLowerCase().endsWith('.txt')).sort()) {
  const bytes = new Uint8Array(readFileSync(join(dir, name)));
  const t0 = performance.now();
  try {
    const log = new DJILog(bytes);
    const version = log.version;
    let keychains;
    if (version >= 13) {
      const req = log.keychainsRequest();
      if (!req || !Array.isArray(req.keychainsArray)) throw new Error('could not build the keychain request');
      if (!apiKey) {
        rows.push({ name, version, result: `encrypted — keychain request OK (${req.keychainsArray.length} group(s), dept ${req.department}); needs DJI key to decode` });
        continue;
      }
      const res = await fetch('https://dev.dji.com/openapi/v1/flight-records/keychains', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Api-Key': apiKey },
        body: JSON.stringify(req),
      });
      const j = await res.json();
      if (!j.data) throw new Error(`DJI: ${j.result?.msg || res.status}`);
      keychains = j.data;
    }
    const frames = log.frames(keychains);
    const records = log.records(keychains).filter((r) => r.type === 'CenterBattery');
    const { summary: s, track } = buildFlight(version, log.details, frames, records);
    const ms = Math.round(performance.now() - t0);
    const problems = [];
    if (!track.t.length) problems.push('no track points');
    if (!(s.durationS > 0)) problems.push('no duration');
    if (track.t.length && !(s.maxHeightM > 0)) problems.push('no height');
    if (track.t.some((v, i) => i && v < track.t[i - 1])) problems.push('time goes backwards');
    if (problems.length) failures++;
    rows.push({
      name,
      version,
      result: problems.length ? 'FAIL: ' + problems.join(', ') : 'OK',
      product: s.product,
      start: new Date(s.startTime).toISOString(),
      dur: `${Math.round(s.durationS)} s`,
      dist: `${s.distanceM} m`,
      maxH: `${s.maxHeightM} m`,
      home: `${s.maxDistHomeM} m`,
      vmax: `${s.maxSpeedMs} m/s`,
      pack: s.battery.sn || '—',
      pct: `${s.battery.startPct}→${s.battery.endPct}%`,
      minV: s.battery.minV,
      gap: s.battery.cellsEstimated ? 'est.' : `${Math.round(s.battery.maxCellDev * 1000)} mV`,
      sag: s.battery.sagV,
      cycles: s.battery.cycles ?? '—',
      pts: track.t.length,
      photos: s.photoCount,
      place: s.logPlace,
      ms,
    });
  } catch (e) {
    failures++;
    rows.push({ name, result: 'ERROR: ' + (e?.message || e) });
  }
}
for (const r of rows) console.log(JSON.stringify(r));
console.log(failures ? `\n${failures} file(s) failed` : `\nAll ${rows.length} files passed`);
process.exit(failures ? 1 : 0);
