// Checks that the simulator's flight engine (src/lib/flight.ts) reproduces the Python generator:
// for every phase it re-samples the path every 0.5 s, recomputes the Mode 2 stick means over the same
// thirds, and compares them with the means stored in each ship's plan file (rounded to 3 dp there).
// Also checks hull clearance, the altitude ceiling and phase continuity.
import { readFileSync } from 'node:fs';
import { Model, type ShotsData } from '../src/lib/flight.ts';

const read = (f: string) => JSON.parse(readFileSync(new URL('../src/data/ships/' + f, import.meta.url), 'utf8'));
const index = read('index.json') as { ships: { id: string }[] };
const AX = ['throttle', 'yaw', 'pitch', 'roll'] as const;
let fails = 0, checked = 0;
let nPhases = 0;
for (const ship of index.ships) {
const data = read(ship.id + '.json') as ShotsData;
const model = new Model(data);
nPhases += model.phases.length;
const fail = (m0: string) => { const m = ship.id + ' ' + m0; fails++; if (fails < 40) console.error('FAIL ' + m); };

model.flights.forEach(({ flight, track }) => {
  let prevEnd: number | null = null;
  for (const ph of flight.phases) {
    if (prevEnd !== null && Math.abs(ph.t_start - prevEnd) > 0.05) fail(`${ph.id} starts ${ph.t_start}, previous ended ${prevEnd}`);
    prevEnd = ph.t_end;
    // same sampling as Python: t = t0; while t <= t1 + 1e-6: t += 0.5
    const smp: ({ t: number } & Record<string, number>)[] = [];
    for (let t = ph.t_start; t <= ph.t_end + 1e-6; t += 0.5) {
      const k = model.kin(t, track);
      smp.push({ t, throttle: k.throttle, yaw: k.yaw, pitch: k.pitch, roll: k.roll, z: k.z, x: k.x, y: k.y });
      if (k.z > 122.5 + 0.01) fail(`${ph.id} t=${t} altitude ${k.z.toFixed(1)} m above ceiling`);
      if (k.z > 3 && model.hullClearance(t, k.x, k.y) < data.validation.min_hull_clearance_rule_m - 0.5)
        fail(`${ph.id} t=${t} hull clearance ${model.hullClearance(t, k.x, k.y).toFixed(1)} m`);
    }
    const t0 = smp[0].t, t1 = smp[smp.length - 1].t;
    const n = t1 - t0 < 15 ? 1 : 3;
    if (!ph.sticks.length && ph.type !== 'shot' && smp.every((s) => s.z <= 2.01)) continue; // on the ground: no sticks
    if (ph.sticks.length !== n) { fail(`${ph.id} has ${ph.sticks.length} stick segments, expected ${n}`); continue; }
    for (let i = 0; i < n; i++) {
      const a = t0 + (t1 - t0) * i / n, b = t0 + (t1 - t0) * (i + 1) / n;
      let ss = smp.filter((s) => a <= s.t && s.t <= b);
      if (!ss.length) ss = smp;
      for (const ax of AX) {
        const mean = ss.reduce((acc, s) => acc + s[ax], 0) / ss.length;
        const want = ph.sticks[i].mean[ax];
        checked++;
        if (Math.abs(mean - want) > 0.0011) fail(`${ph.id} seg ${i + 1} ${ax}: sim ${mean.toFixed(4)} vs storyboard ${want}`);
        if (Math.abs(mean) > 1.0001) fail(`${ph.id} seg ${i + 1} ${ax} saturates (${mean.toFixed(3)})`);
      }
    }
  }
});

// state() must agree with kin() for sticks
const st = model.state(500), kn = model.kin(500);
if (Math.abs(st.pitch - kn.pitch) > 1e-12 || Math.abs(st.yaw - kn.yaw) > 1e-12) fail('state() and kin() disagree');

}
console.log(`${checked} stick means compared across ${nPhases} phases of ${index.ships.length} ships`);
if (fails) { console.error(`${fails} failure(s)`); process.exit(1); }
console.log('consistency: simulator matches the plan of every ship');
