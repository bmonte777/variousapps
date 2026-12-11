// Tests for www/reentries.js: Aerospace list parsing, Space-Track parsing, merging, the
// large-object filter, the 48 h selection and the ground track near Portugal.
// Run: node scripts/test-reentries.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const R = require('../www/reentries.js');
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('ok', name); };

// 1. Aerospace table with labelled cells (their responsive table markup)
const tableHtml = `
<table class="views-table"><thead><tr><th><a href="?order=title">Object</a></th><th>Mission</th><th>Reentry Type</th><th>Launched</th><th>Predicted Reentry Time</th></tr></thead>
<tbody>
<tr class="odd"><td class="views-field views-field-title"><span class="label">Object</span> <a href="/reentries/28738">CZ-2D R/B (ID 28738)</a></td>
<td class="views-field"><span>Mission</span> SJ-7</td><td><span>Reentry Type</span> Rocket Body</td>
<td><span>Launched</span> Jul 05, 2005</td><td><span>Predicted Reentry Time</span> Dec 13, 2026 02:51:10 &plusmn; 19 hours</td></tr>
<tr class="even"><td><a href="/reentries/101513">CZ-2F R/B (ID 101513)</a></td><td>SZ-24</td><td>Rocket Body</td><td>Nov 25, 2026</td><td>Dec 10, 2026 20:43:44 ± 8 hours</td></tr>
<tr><td><a href="/reentries/48593">STARLINK-2250 (ID 48593)</a></td><td>Starlink Launch 26</td><td>Payload</td><td>May 15, 2021</td><td>Dec 09, 2026 11:00:27 ± 3 hours</td></tr>
<tr><td><a href="/reentries/1">TEST (ID 1)</a></td><td>X</td><td>Debris</td><td>May 15, 2021</td><td>Dec 09, 2026 11:00:27 ± 45 minutes</td></tr>
</tbody></table>`;
ok('aerospace table', () => {
  const rows = R.parseAerospace(tableHtml);
  assert.equal(rows.length, 4);
  const cz = rows.find(r => r.norad === 101513);
  assert.equal(cz.name, 'CZ-2F R/B');
  assert.equal(cz.mission, 'SZ-24');
  assert.equal(cz.type, 'rocket');
  assert.equal(new Date(cz.at).toISOString(), '2026-12-10T20:43:44.000Z');
  assert.equal(cz.winH, 8);
  assert.equal(rows.find(r => r.norad === 28738).winH, 19);
  assert.equal(rows.find(r => r.norad === 28738).mission, 'SJ-7');
  assert.equal(rows.find(r => r.norad === 1).winH, 0.75);
  assert.equal(rows.find(r => r.norad === 48593).type, 'payload');
});

// 2. Tiles / plain blocks (no table): text fallback
const tilesHtml = `<div class="views-row"><h3><a href="/reentries/63633">CZ-2F R/B (ID 63633)</a></h3>
<div>Mission SZ-20</div><div>Reentry Type Rocket Body</div><div>Launched Apr 24, 2025</div>
<div>Predicted Reentry Time May 03, 2025 02:59:00 ± 3 hours</div></div>`;
ok('aerospace text fallback', () => {
  const rows = R.parseAerospace(tilesHtml);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].norad, 63633);
  assert.equal(rows[0].type, 'rocket');
  assert.equal(rows[0].winH, 3);
  assert.equal(new Date(rows[0].at).toISOString(), '2025-05-03T02:59:00.000Z');
  assert.equal(new Date(rows[0].launched).toISOString(), '2025-04-24T00:00:00.000Z');
});

// 3. Space-Track
const decayRows = [
  { NORAD_CAT_ID: '101513', OBJECT_NAME: 'CZ-2F R/B', INTLDES: '2026-250B', RCS_SIZE: 'LARGE', COUNTRY: 'PRC', MSG_EPOCH: '2026-12-08 10:00:00', DECAY_EPOCH: '2026-12-10 22:00:00', MSG_TYPE: 'Prediction' },
  { NORAD_CAT_ID: '101513', OBJECT_NAME: 'CZ-2F R/B', INTLDES: '2026-250B', RCS_SIZE: 'LARGE', COUNTRY: 'PRC', MSG_EPOCH: '2026-12-09 10:00:00', DECAY_EPOCH: '2026-12-10 21:00:00', MSG_TYPE: 'Prediction' },
  { NORAD_CAT_ID: '55555', OBJECT_NAME: 'SOME SAT', RCS_SIZE: 'MEDIUM', MSG_EPOCH: '2026-12-09 10:00:00', DECAY_EPOCH: '2026-12-20 00:00:00' },
  { NORAD_CAT_ID: '66666', OBJECT_NAME: 'BIG SAT', RCS_SIZE: 'LARGE', MSG_EPOCH: '2026-12-09 10:00:00', DECAY_EPOCH: '2026-12-25 00:00:00' }
];
const tipRows = [
  { NORAD_CAT_ID: '101513', MSG_EPOCH: '2026-12-10 18:00:00', DECAY_EPOCH: '2026-12-10 21:58:00', WINDOW: '120', LAT: '39.2', LON: '-12.5', DIRECTION: 'ascending', HIGH_INTEREST: 'Y', NEXT_REPORT: '2026-12-10 21:00:00' },
  { NORAD_CAT_ID: '101513', MSG_EPOCH: '2026-12-10 06:00:00', DECAY_EPOCH: '2026-12-10 23:00:00', WINDOW: '360', LAT: '1', LON: '1' }
];
ok('space-track decay keeps newest message', () => {
  const d = R.parseDecay(decayRows);
  const cz = d.find(x => x.norad === 101513);
  assert.equal(new Date(cz.at).toISOString(), '2026-12-10T21:00:00.000Z');
  assert.equal(cz.rcs, 'LARGE');
});
ok('space-track tip keeps newest message', () => {
  const t = R.parseTip(tipRows)[101513];
  assert.equal(t.winH, 2);
  assert.equal(t.lat, 39.2);
  assert.equal(t.high, true);
});
ok('space-track login failure is reported', () => {
  assert.throws(() => R.stParse('{"Login":"Failed"}'), /login failed/i);
  assert.deepEqual(R.stParse('[]'), []);
});
ok('space-track queries use the documented form', () => {
  const q = R.stQueries(0.042);
  assert.equal(q.decay, 'https://www.space-track.org/basicspacedata/query/class/decay/DECAY_EPOCH/%3Enow-1/MSG_EPOCH/%3Enow-30/format/json');
  assert.equal(q.tip, 'https://www.space-track.org/basicspacedata/query/class/tip/INSERT_EPOCH/%3Enow-0.042/format/json');
  assert.ok(!/[+ ]|--/.test(q.decay + q.tip));
  assert.match(R.stQueries().tip, /now-4\.000\//, 'first TIP check covers 4 days');
  assert.match(R.stQueries(0.001).tip, /now-0\.005\//, 'never less than Space-Track\'s 10-minute window');
});
ok('login body is form-encoded', () => {
  assert.equal(R.stLoginBody('a@b.pt', 'p&w=1', 'https://x/y?z'), 'identity=a%40b.pt&password=p%26w%3D1&query=https%3A%2F%2Fx%2Fy%3Fz');
});

// 4. Merge, filter, 48 h
ok('merge prefers TIP, then Aerospace, then decay', () => {
  const now = Date.UTC(2026, 11, 10, 12);
  const list = R.merge(R.parseAerospace(tableHtml), R.parseDecay(decayRows), R.parseTip(tipRows), now);
  const cz = list.find(o => o.norad === 101513);
  assert.equal(cz.best, 'tip');
  assert.equal(new Date(cz.at).toISOString(), '2026-12-10T21:58:00.000Z');
  assert.equal(cz.winH, 2);
  assert.equal(cz.mission, 'SZ-24');
  assert.equal(cz.large, true);
  assert.equal(list.find(o => o.norad === 48593).large, false, 'Starlink is not large');
  assert.equal(list.find(o => o.norad === 55555).large, false, 'medium payload is not large');
  assert.equal(list.find(o => o.norad === 66666).large, true, 'LARGE radar size counts');
  assert.equal(list.find(o => o.norad === 66666).windowGuessed, true);
  for (let i = 1; i < list.length; i++) assert.ok(list[i - 1].at <= list[i].at, 'sorted by time');
  const due = R.dueWithin(list, 48, now).map(o => o.norad);
  assert.ok(due.includes(101513));
  assert.ok(!due.includes(28738), 'Dec 13 02:51 is 63 h away');
  assert.ok(R.dueWithin(list, 72, now).map(o => o.norad).includes(28738));
  assert.ok(!due.includes(66666), 'Dec 25 is not within 48 h');
});
ok('guessed window is about 20 % of the time left', () => {
  assert.equal(R.guessWindowH(Date.UTC(2026, 11, 20), Date.UTC(2026, 11, 10)), 48);
});

// 5. Ground track near Portugal with the app's own satellite.js
ok('ground track and passes near Portugal', () => {
  const ctx = { console, Math, Date };
  ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(new URL('../www/vendor/satellite.js', import.meta.url), 'utf8'), ctx);
  const sat = ctx.satellite;
  assert.ok(sat && sat.json2satrec, 'satellite.js loaded');
  // ISS-like orbit (51.6°) that passes over the Iberian peninsula within a day
  const omm = { OBJECT_NAME: 'TEST', OBJECT_ID: '1998-067A', EPOCH: '2026-12-10T12:00:00.000000', MEAN_MOTION: 15.5, ECCENTRICITY: 0.0005,
    INCLINATION: 51.6, RA_OF_ASC_NODE: 120, ARG_OF_PERICENTER: 0, MEAN_ANOMALY: 0, EPHEMERIS_TYPE: 0, CLASSIFICATION_TYPE: 'U',
    NORAD_CAT_ID: 25544, ELEMENT_SET_NO: 999, REV_AT_EPOCH: 1, BSTAR: 0.0001, MEAN_MOTION_DOT: 0.0001, MEAN_MOTION_DDOT: 0 };
  const t0 = Date.UTC(2026, 11, 10, 12), t1 = t0 + 24 * 3600e3;
  const tr = R.track(omm, t0, t1, sat);
  assert.ok(tr.pieces.length > 10, 'several orbits drawn');
  tr.pieces.forEach(p => p.forEach(([lat]) => assert.ok(Math.abs(lat) <= 52.5)));
  assert.ok(tr.near.length >= 1, 'passes near Portugal in a day');
  assert.ok(tr.near.every(x => x.km < 900 && x.end >= x.start));
});

console.log(`\n${n} tests passed`);
