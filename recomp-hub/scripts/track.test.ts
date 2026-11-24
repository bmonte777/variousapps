// Recomp › Track (GPS walks and bike rides, Android) — run in CI before every build:
//   node --experimental-strip-types --no-warnings scripts/track.test.ts
//
//  1. The maths (src/modules/track/lib/geo.ts) on made-up recordings with GPS noise: distance, moving
//     and active time, pace, jumps and imprecise fixes left out, standing-still jitter, pauses and lost
//     locks never drawn as straight lines, per-km splits, climbs, calories, GPX.
//  2. Into the Recomp daily log (activity.ts): walks as walks, rides as "Other workout" with a note,
//     exactly in LucidField's recomp-log-v1 shape; ride minutes never count as walking.
//  3. Progress: totals, weeks, bests.
//  4. Portuguese for every phrase; the Android side (service, permissions, plugin) matches the app.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as lg from '../src/modules/recomp/lib/log.ts';
import { addToLog, bests, build, logKm, logMinutes, removeFromLog, stillLogged, totals, weeks, weekStartMs, type Activity } from '../src/modules/track/lib/activity.ts';
import { clean, clock, elevation, FIELDS, gpx, haversine, lines, pace, parseFlat, splits, stats, thumbPath, toPts, fromPts, type Fix } from '../src/modules/track/lib/geo.ts';
import { PT_HUB } from '../src/i18n/pt-hub.ts';
import { PT_MEALS } from '../src/i18n/pt-meals.ts';
import { PT_PHRASES } from '../src/i18n/pt-phrases.ts';
import { PT_RECOMP } from '../src/i18n/pt-recomp.ts';
import { PT_TEA } from '../src/i18n/pt-tea.ts';
import { PT_TRACK } from '../src/i18n/pt-track.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
let passed = 0;
const failures: string[] = [];
function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (e) {
    failures.push(name);
    console.log(`  FAIL ${name}\n       ${((e as Error).stack || String(e)).split('\n').slice(0, 7).join('\n       ')}`);
  }
}
const near = (a: number, b: number, tol: number, what = '') => assert.ok(Math.abs(a - b) <= tol, `${what} ${a} is not within ${tol} of ${b}`);

// a seeded random, so every run is the same
let seed = 42;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());

const LAT0 = 38.70;
const LON0 = -9.20;
const M_LAT = 111194.9; // metres per degree of latitude (R = 6371008.8)
const M_LON = M_LAT * Math.cos((LAT0 * Math.PI) / 180);
const T0 = Date.UTC(2026, 10, 24, 9, 0, 0);

/**
 * A straight walk east at `mps`, one fix a second, with GPS noise of `noise` metres. Phone GPS error
 * drifts slowly rather than jumping every second, so the noise is AR(1) (each second keeps 90 % of
 * the last error); `iid` makes every fix's error independent (much harsher than a real phone).
 * `speed: false` leaves out the chip's Doppler speed, as the browser often does.
 */
function line(opts: { secs: number; mps: number; noise?: number; iid?: boolean; speed?: boolean; acc?: number; seg?: number; t0?: number; x0?: number; y0?: number; ele?: (i: number) => number | null; bearing?: number }): Fix[] {
  const out: Fix[] = [];
  const b = ((opts.bearing ?? 90) * Math.PI) / 180;
  const sd = opts.noise ?? 0;
  const phi = opts.iid ? 0 : 0.9;
  const kick = sd * Math.sqrt(1 - phi * phi);
  let ex = gauss() * sd;
  let ey = gauss() * sd;
  for (let i = 0; i <= opts.secs; i++) {
    ex = phi * ex + kick * gauss();
    ey = phi * ey + kick * gauss();
    const d = i * opts.mps;
    const x = (opts.x0 ?? 0) + Math.sin(b) * d + ex;
    const y = (opts.y0 ?? 0) + Math.cos(b) * d + ey;
    const spd = opts.speed === false ? null : Math.max(0, opts.mps + gauss() * 0.15);
    out.push({ lat: LAT0 + y / M_LAT, lon: LON0 + x / M_LON, ele: opts.ele ? opts.ele(i) : 20, acc: opts.acc ?? 5, t: (opts.t0 ?? T0) + i * 1000, spd, seg: opts.seg ?? 0 });
  }
  return out;
}

console.log('The maths');
test('haversine: Lisbon → Porto ≈ 274 km; one degree of latitude ≈ 111.2 km', () => {
  near(haversine(38.7223, -9.1393, 41.1579, -8.6291) / 1000, 274, 3, 'Lisbon–Porto');
  near(haversine(0, 0, 1, 0), 111195, 5, '1° lat');
});
test('parseFlat reads the plugin’s 7 numbers per fix (null = none)', () => {
  assert.equal(FIELDS, 7);
  const f = parseFlat([38.7, -9.1, null, 4, T0, null, 0, 38.71, -9.11, 12.5, 6, T0 + 1000, 3.2, 1, 1, 2]);
  assert.equal(f.length, 2);
  assert.deepEqual(f[0], { lat: 38.7, lon: -9.1, ele: null, acc: 4, t: T0, spd: null, seg: 0 });
  assert.equal(f[1].ele, 12.5);
  assert.equal(f[1].seg, 1);
});
test('a 30-minute walk at 5 km/h with 3 m GPS noise: distance within 3 %, moving time within 3 %, pace 12:00 /km', () => {
  const raw = line({ secs: 1800, mps: 5 / 3.6, noise: 3 });
  const tr = clean(raw, 'walk');
  const s = stats(tr, 'walk', { startedAt: T0, endedAt: T0 + 1800000, pausedMs: 0 }, 100);
  near(s.distance, 2500, 75, 'distance');
  near(s.moving, 1800, 54, 'moving');
  assert.equal(s.active, 1800);
  near(1000 / s.avgSpeed, 720, 30, 'pace s/km');
  assert.match(pace(s.avgSpeed), /^1[12]:\d\d$/);
  // calories: MET 4.3 at 5 km/h × 100 kg × 0.5 h ≈ 215
  near(s.kcal!, 215, 20, 'kcal');
  assert.ok(s.maxSpeed < 2.2, `top speed ${s.maxSpeed}`);
});
test('a GPS jump of 500 m is left out (no spike in the distance)', () => {
  const raw = line({ secs: 600, mps: 1.4 });
  const good = stats(clean(raw, 'walk'), 'walk', { startedAt: T0, endedAt: T0 + 600000, pausedMs: 0 }).distance;
  raw[300] = { ...raw[300], lat: raw[300].lat + 500 / M_LAT };
  const tr = clean(raw, 'walk');
  assert.ok(!tr.some((f) => f.t === raw[300].t), 'the jump is gone');
  near(stats(tr, 'walk', { startedAt: T0, endedAt: T0 + 600000, pausedMs: 0 }).distance, good, 5, 'distance');
});
test('imprecise fixes (±100 m) are left out when good ones exist, kept when the whole walk is that poor (±60 m)', () => {
  const raw = line({ secs: 300, mps: 1.4 });
  for (let i = 0; i < raw.length; i += 3) raw[i] = { ...raw[i], acc: 100, lat: raw[i].lat + 40 / M_LAT };
  assert.ok(clean(raw, 'walk').every((f) => f.acc <= 35));
  const poor = line({ secs: 300, mps: 1.4, acc: 60 });
  near(stats(clean(poor, 'walk'), 'walk', { startedAt: T0, endedAt: T0 + 300000, pausedMs: 0 }).distance, 420, 60, 'poor walk');
});
test('standing still for 10 minutes with 4 m of wander: under 30 m and under a minute of moving time', () => {
  const raw = line({ secs: 600, mps: 0, noise: 4, acc: 8 });
  const s = stats(clean(raw, 'walk'), 'walk', { startedAt: T0, endedAt: T0 + 600000, pausedMs: 0 });
  assert.ok(s.distance < 30, `distance ${s.distance}`);
  assert.ok(s.moving < 60, `moving ${s.moving}`);
  // without the chip's speed (browser), the wander still adds little
  const wander = line({ secs: 600, mps: 0, noise: 4, acc: 8, speed: false });
  let rawLen = 0;
  for (let i = 1; i < wander.length; i++) rawLen += haversine(wander[i - 1].lat, wander[i - 1].lon, wander[i].lat, wander[i].lon);
  const nos = stats(clean(wander, 'walk'), 'walk', { startedAt: T0, endedAt: T0 + 600000, pausedMs: 0 });
  assert.ok(nos.distance < rawLen * 0.4, `distance without speed ${nos.distance} of ${rawLen}`);
});
test('even with harsh independent noise (3 m every second) a walk and a ride stay within 10 %', () => {
  const w = stats(clean(line({ secs: 1800, mps: 1.4, noise: 3, iid: true }), 'walk'), 'walk', { startedAt: T0, endedAt: T0 + 1800000, pausedMs: 0 });
  near(w.distance, 2520, 252, 'walk');
  const r = stats(clean(line({ secs: 1800, mps: 5.5, noise: 3, iid: true }), 'ride'), 'ride', { startedAt: T0, endedAt: T0 + 1800000, pausedMs: 0 });
  near(r.distance, 9900, 990, 'ride');
});
test('a pause: no straight line across it, and the paused time is not counted', () => {
  const a = line({ secs: 600, mps: 1.4, seg: 0 });
  // paused 10 minutes; resumed 1 km further on (you took the bus)
  const b = line({ secs: 600, mps: 1.4, seg: 1, t0: T0 + 1200000, x0: 600 * 1.4 + 1000 });
  const tr = clean([...a, ...b], 'walk');
  const s = stats(tr, 'walk', { startedAt: T0, endedAt: T0 + 1800000, pausedMs: 600000 });
  near(s.distance, 1680, 20, 'distance');
  assert.equal(s.active, 1200);
  assert.equal(lines(tr).length, 2);
  assert.equal(gpx('x', 'walk', tr).split('<trkseg>').length - 1, 2);
});
test('a lost GPS lock (tunnel): after 5 jumps in a row the route carries on as a new piece, without a straight line', () => {
  const a = line({ secs: 300, mps: 1.4 });
  const b = line({ secs: 300, mps: 1.4, t0: T0 + 301000, x0: 300 * 1.4 + 2000 }); // 2 km in 1 s: impossible
  const tr = clean([...a, ...b], 'walk');
  assert.equal(lines(tr).length, 2);
  const s = stats(tr, 'walk', { startedAt: T0, endedAt: T0 + 601000, pausedMs: 0 });
  near(s.distance, 2 * 300 * 1.4 - 5 * 1.4, 15, 'distance');
});
test('a bike ride at 20 km/h for 45 min: 15 km, speed 20 km/h, not taken for GPS jumps', () => {
  const raw = line({ secs: 2700, mps: 20 / 3.6, noise: 3 });
  const s = stats(clean(raw, 'ride'), 'ride', { startedAt: T0, endedAt: T0 + 2700000, pausedMs: 0 }, 90);
  near(s.distance, 15000, 300, 'distance');
  near(s.avgSpeed * 3.6, 20, 0.6, 'km/h');
  assert.ok(s.kcal! > 500 && s.kcal! < 700, `kcal ${s.kcal}`);
  // 30 m/s (108 km/h) is a GPS jump, even on a bike: none of it counts
  near(stats(clean(line({ secs: 60, mps: 30 }), 'ride'), 'ride', { startedAt: T0, endedAt: T0 + 60000, pausedMs: 0 }).distance, 0, 1, 'jumps');
});
test('per-km splits: whole kilometres plus the last part; their times add up to the moving time', () => {
  const tr = clean(line({ secs: 1800, mps: 1.4 }), 'walk');
  const sp = splits(tr, 'walk');
  assert.equal(sp.length, 3);
  assert.deepEqual(sp.map((x) => x.km).slice(0, 2), [1, 2]);
  near(sp[2].km, 0.52, 0.02, 'last part');
  near(sp[0].secs, 1000 / 1.4, 3, 'km 1');
  const s = stats(tr, 'walk', { startedAt: T0, endedAt: T0 + 1800000, pausedMs: 0 });
  near(sp.reduce((t, x) => t + x.secs, 0), s.moving, 4, 'sum');
});
test('climbs: 50 m up and 50 m down with ±1.5 m of GPS noise → about 50 m each way', () => {
  const ele = (i: number) => (i < 600 ? 20 + (50 * i) / 600 : 70 - (50 * (i - 600)) / 600) + gauss() * 1.5;
  const tr = clean(line({ secs: 1200, mps: 1.4, ele }), 'walk');
  const e = elevation(tr);
  near(e.gain, 50, 8, 'gain');
  near(e.loss, 50, 8, 'loss');
  const flat = elevation(clean(line({ secs: 1200, mps: 1.4, ele: () => 20 + gauss() * 1.5 }), 'walk'));
  assert.ok(flat.gain < 12, `noise counted as climb: ${flat.gain}`);
});
test('stored points round-trip (6 decimals, tenths of a second) and draw the same route', () => {
  const tr = clean(line({ secs: 300, mps: 1.4, noise: 2 }), 'walk');
  const back = fromPts(toPts(tr, T0), T0);
  assert.equal(back.length, tr.length);
  const a = stats(tr, 'walk', { startedAt: T0, endedAt: T0 + 300000, pausedMs: 0 }).distance;
  const b = stats(back, 'walk', { startedAt: T0, endedAt: T0 + 300000, pausedMs: 0 }).distance;
  near(a, b, 0.5, 'distance');
  assert.ok(Math.abs(back[10].t - tr[10].t) <= 50);
});
test('GPX 1.1: one trkpt per point with time and height, names escaped, walking/cycling type', () => {
  const tr = clean(line({ secs: 120, mps: 1.4 }), 'walk');
  const g = gpx('Walk <Belém> & back', 'walk', tr);
  assert.ok(g.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1"'));
  assert.equal(g.split('<trkpt ').length - 1, tr.length);
  assert.ok(g.includes('<name>Walk &lt;Belém&gt; &amp; back</name>'));
  assert.ok(g.includes('<type>walking</type>') && g.includes('<ele>20.0</ele>') && g.includes(`<time>${new Date(tr[0].t).toISOString()}</time>`));
  assert.ok(gpx('r', 'ride', tr).includes('<type>cycling</type>'));
});
test('the thumbnail path stays inside its box', () => {
  const tr = clean(line({ secs: 900, mps: 1.4, bearing: 45 }), 'walk');
  const d = thumbPath(tr, 120, 84);
  const nums = [...d.matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  assert.ok(nums.length >= 2 && nums.length < 60);
  for (const [x, y] of nums) assert.ok(x >= 0 && x <= 120 && y >= 0 && y <= 84);
  assert.equal(clock(3725), '1:02:05');
  assert.equal(clock(65), '1:05');
});

console.log('Into the daily log (LucidField’s recomp-log-v1)');
function act(type: 'walk' | 'ride', secs: number, mps: number, startedAt = T0): Activity {
  const raw = line({ secs, mps, t0: startedAt });
  return build(raw, type, { startedAt, endedAt: startedAt + secs * 1000, pausedMs: 0 }, { name: 'x', weightKg: 100, thumb: (t) => thumbPath(t, 120, 84) }).act;
}
test('a walk goes in as a walk of the chosen type, with its minutes, km and start time', () => {
  const log = lg.emptyLog();
  const a = act('walk', 3600, 1.4);
  const r = addToLog(log, a, 'Zone 2 walk', 'unused');
  assert.ok(typeof r === 'object');
  const k = lg.keyOf(new Date(T0));
  assert.deepEqual(r, { day: k, id: r.id, kind: 'walk' });
  const w = log.days[k].walks[0];
  assert.deepEqual(Object.keys(w), ['id', 'type', 'min', 'km', 'hr', 'at']);
  assert.equal(w.type, 'Zone 2 walk');
  assert.equal(w.min, 60);
  assert.equal(w.km, logKm(a));
  near(w.km!, 5.04, 0.03, 'km');
  assert.equal(w.hr, null);
  assert.equal(w.at, lg.hhmm(new Date(T0)));
  // the log still reads and writes exactly as LucidField's
  const again = lg.parseLog(lg.serializeLog(log));
  assert.deepEqual(again, JSON.parse(JSON.stringify(log)));
  assert.equal(lg.stats(log, k).walkMin, 60);
  assert.ok(stillLogged(log, r));
  removeFromLog(log, r);
  assert.ok(!stillLogged(log, r));
  assert.equal(log.days[k], undefined, 'an emptied day is cleaned, as recomp.html does');
});
test('an unknown walk type falls back to LucidField’s first walk type', () => {
  const log = lg.emptyLog();
  const r = addToLog(log, act('walk', 900, 1.4), 'Moonwalk', '');
  assert.ok(typeof r === 'object');
  assert.equal(log.days[r.day].walks[0].type, lg.WALK_TYPES[0]);
});
test('a ride goes in as “Other workout” with a note of the distance, and never counts as walking or a strength session', () => {
  const log = lg.emptyLog();
  const a = act('ride', 2700, 5.5);
  const r = addToLog(log, a, 'Zone 2 walk', 'Bike ride · 14.9 km');
  assert.ok(typeof r === 'object' && r.kind === 'workout');
  const w = log.days[r.day].workouts[0];
  assert.deepEqual(w, { id: r.id, type: 'Other workout', min: 45, note: 'Bike ride · 14.9 km', at: lg.hhmm(new Date(T0)) });
  assert.ok(lg.WORKOUT_TYPES.includes(w.type));
  const s = lg.stats(log, r.day);
  assert.equal(s.walkMin, 0);
  assert.equal(s.lifts, 0);
});
test('log minutes are the time out minus pauses (at least 1)', () => {
  const a = act('walk', 20, 1.4);
  assert.equal(logMinutes(a), 1);
  assert.equal(logMinutes({ ...a, stats: { ...a.stats, active: 5430 } }), 91);
});

console.log('Progress');
test('totals per week, month and type; the 12-week strip; bests', () => {
  const now = Date.UTC(2026, 10, 24, 12);
  const acts = [act('walk', 3600, 1.4, now - 3600e3), act('walk', 1800, 1.5, now - 86400e3 * 9), act('ride', 2700, 6, now - 7200e3), act('ride', 600, 5, now - 86400e3 * 200)];
  const ws = weekStartMs(now);
  const tw = totals(acts, 'walk', ws);
  assert.equal(tw.count, 1);
  near(tw.distance, 5040, 30, 'week walk');
  assert.equal(totals(acts, 'ride', ws).count, 1);
  const wk = weeks(acts, now, 12);
  assert.equal(wk.length, 12);
  assert.equal(wk[11].start, ws);
  near(wk[11].walk, 5040, 30, 'this week');
  assert.ok(wk[10].walk > 2000 || wk[9].walk > 2000, 'the walk 9 days ago is in an earlier week');
  assert.equal(wk.reduce((t, w) => t + w.ride, 0), acts[2].stats.distance, 'the 200-day-old ride is outside');
  const b = bests(acts, 'walk');
  assert.equal(b.longest, acts[0]);
  assert.equal(b.fastest, acts[1]);
  assert.equal(bests(acts, 'ride').longest, acts[2]);
});

console.log('Portuguese and the screens');
const files = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? files(join(d, n)) : [join(d, n)]));
const tkFiles = files(join(root, 'src/modules/track')).filter((p) => /\.(ts|svelte|css)$/.test(p));
const literal = new Set<string>(['Track']); // the chip in SubNav
for (const f of tkFiles) for (const m of readFileSync(f, 'utf8').matchAll(/\bL\(\s*'((?:\\.|[^'\\])*)'/g)) literal.add(m[1].replace(/\\'/g, "'"));
const others = (k: string) => k in PT_PHRASES || k in PT_RECOMP || k in PT_TEA || k in PT_MEALS || k in PT_HUB;
test('every Track phrase has Portuguese; nothing in pt-track.ts is left over or repeats another module’s line', () => {
  assert.ok(literal.size > 100, `only ${literal.size}`);
  assert.deepEqual([...literal].filter((k) => !others(k) && !(k in PT_TRACK)), []);
  assert.deepEqual(Object.keys(PT_TRACK).filter((k) => !literal.has(k)), [], 'left over');
  assert.deepEqual(Object.keys(PT_TRACK).filter(others), [], 'repeats');
  for (const [en, pt] of Object.entries(PT_TRACK)) {
    const ph = (s: string) => (s.match(/\{\d+\}/g) ?? []).sort().join();
    assert.equal(ph(pt), ph(en), `placeholders: ${en}`);
  }
  assert.ok(read('src/lib/tr.svelte.ts').includes('PT_TRACK[en]'));
});
test('theme colours only on the Track screens (the map’s start and finish dots aside)', () => {
  for (const f of tkFiles.filter((p) => !p.endsWith('MapView.svelte'))) assert.deepEqual(readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '').match(/#[0-9a-f]{3,8}\b|rgba?\(/gi) ?? [], [], f);
});
test('Track is a Recomp chip on Android and in the browser, not on Windows; its code and the map load only when opened', () => {
  const sub = read('src/ui/SubNav.svelte');
  assert.ok(/isTauri \? \[\] : \(\[\['track', 'Track', 'route'\]\]/.test(sub));
  assert.ok(read('src/modules/recomp/Recomp.svelte').includes("import('../track/Track.svelte')"));
  assert.ok(read('src/modules/track/ui/MapView.svelte').includes("await import('maplibre-gl')"));
  assert.ok(!/from 'maplibre-gl'/.test(read('src/modules/track/ui/MapView.svelte').replace(/import type[^;]+;/g, '')), 'only types imported statically');
  const app = read('src/App.svelte');
  assert.ok(app.includes('if (isAndroid) void track.boot();') && app.includes('<RecordingPill />'));
  assert.ok(app.includes("rc.view === 'track' && tk.back()"), 'Back steps out of an activity first');
});

console.log('The Android side');
const javaDir = 'android/app/src/main/java/pt/brunomonte/recomphub/';
test('manifest: location permissions, the foreground service of type location', () => {
  const m = read('android/app/src/main/AndroidManifest.xml');
  for (const p of ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_LOCATION', 'WAKE_LOCK', 'POST_NOTIFICATIONS']) assert.ok(m.includes(`android.permission.${p}"`), p);
  assert.ok(/<service\s+android:name="\.TrackerService"[^>]*android:foregroundServiceType="location"/.test(m));
  assert.ok(!m.includes('ACCESS_BACKGROUND_LOCATION'), 'not needed: the service is started from the screen');
});
test('the plugin is registered, named as the app calls it, and has every method the app uses', () => {
  assert.ok(read(javaDir + 'MainActivity.java').includes('registerPlugin(TrackerPlugin.class)'));
  const plugin = read(javaDir + 'TrackerPlugin.java');
  assert.ok(plugin.includes('name = "Tracker"'));
  const eng = read('src/modules/track/lib/engine.ts');
  assert.ok(eng.includes("registerPlugin<TrackerPlugin>('Tracker')"));
  const used = [...eng.matchAll(/Tracker\.(\w+)\(/g)].map((m) => m[1]);
  assert.ok(used.length >= 9);
  for (const name of new Set(used)) assert.ok(new RegExp(`@PluginMethod\\s+public void ${name}\\(PluginCall call\\)`).test(plugin), name);
});
test('the service writes the same 7 numbers per fix that the app reads, and every label the app sends', () => {
  const svc = read(javaDir + 'TrackerService.java');
  assert.ok(svc.includes(`static final int FIELDS = ${FIELDS};`));
  assert.ok(svc.includes('FOREGROUND_SERVICE_TYPE_LOCATION') && svc.includes('PARTIAL_WAKE_LOCK') && svc.includes('START_STICKY'));
  const keys = [...svc.matchAll(/new String\[\] \{([^}]+)\}/g)][0][1].match(/"(\w+)"/g)!.map((s) => s.slice(1, -1));
  const sess = read('src/modules/track/lib/session.svelte.ts');
  const sent = [...sess.slice(sess.indexOf('export function labels')).matchAll(/^\s+(\w+): L\(/gm)].map((m) => m[1]);
  assert.deepEqual([...sent].sort(), [...keys].sort());
});

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
