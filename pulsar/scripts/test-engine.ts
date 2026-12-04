// Composer checks: deterministic, in key, in range, every style keeps making music.
import { Song } from '../src/lib/engine/composer';
import { STYLE_IDS, LAYERS } from '../src/lib/engine/styles';

let failures = 0;
const ok = (cond: boolean, msg: string) => {
  if (!cond) {
    failures++;
    console.error('✗', msg);
  }
};

for (const style of STYLE_IDS) {
  for (const seed of [1, 42, 123456, 987654321, 2 ** 31 + 5]) {
    const a = new Song(style, seed);
    const b = new Song(style, seed);
    ok(a.name === b.name && a.bpm === b.bpm && a.key === b.key, `${style}/${seed}: identity is deterministic`);
    ok(a.bpm >= a.style.bpm[0] && a.bpm <= a.style.bpm[1], `${style}/${seed}: bpm in range`);
    const scalePcs = new Set(a.scale.map((x) => (x + a.root) % 12));
    const perLayer: Record<string, number> = {};
    let total = 0;
    for (let bar = 0; bar < 200; bar++) {
      for (const energy of [0.1, 0.6, 1]) {
        const ev = a.bar(bar, energy, true);
        const ev2 = b.bar(bar, energy, true);
        ok(JSON.stringify(ev) === JSON.stringify(ev2), `${style}/${seed} bar ${bar}: same events for same seed`);
        for (const e of ev) {
          total++;
          perLayer[e.layer] = (perLayer[e.layer] ?? 0) + 1;
          ok(Number.isFinite(e.step) && e.step >= 0 && e.step < 16, `${style} bar ${bar}: step ${e.step} in bar`);
          ok(Number.isFinite(e.len) && e.len > 0, `${style} bar ${bar}: positive length (${e.inst})`);
          ok(e.vel > 0 && e.vel <= 1.2, `${style} bar ${bar}: velocity ${e.vel} (${e.inst})`);
          const pitches = [...(e.midi !== undefined ? [e.midi] : []), ...(e.notes ?? [])];
          for (const m of pitches) {
            ok(Number.isInteger(m) && m >= 24 && m <= 108, `${style} bar ${bar}: midi ${m} in range (${e.inst})`);
            if (e.layer !== 'drums') {
              const tr = a.transpose(a.position(bar).cycle);
              ok(scalePcs.has((((m - tr) % 12) + 12) % 12), `${style}/${seed} bar ${bar}: ${e.inst} note ${m} is in the key`);
            }
          }
        }
      }
    }
    for (const l of LAYERS) ok((perLayer[l] ?? 0) > 20, `${style}/${seed}: layer ${l} plays (${perLayer[l] ?? 0} notes)`);
    ok(total > 2000, `${style}/${seed}: plenty of notes (${total})`);
  }
  // Different seeds give different songs
  const names = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((s) => JSON.stringify(new Song(style, s).bar(40, 0.7))));
  ok(names.size >= 6, `${style}: seeds give different music (${names.size}/8 distinct)`);
  // Arrangement off → every layer in every bar
  const s = new Song(style, 77);
  ok(s.activeLayers(0, false).length === 5, `${style}: auto-arrange off plays every layer`);
}

const s = new Song('synthwave', 2024);
console.log(`Example: “${s.name}” — ${s.key}, ${s.bpm} BPM`);
for (let bar = 0; bar < 80; bar += 8) {
  const p = s.position(bar);
  console.log(`  bar ${String(bar + 1).padStart(3)}: ${p.section.name.padEnd(8)} cycle ${p.cycle}, ${s.bar(bar, 0.6).length} notes`);
}

if (failures) {
  console.error(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log('\nAll composer checks passed.');
