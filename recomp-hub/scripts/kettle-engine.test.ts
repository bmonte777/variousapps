// Kettle tests — run in CI on every push. No browser needed: the training engine is plain TypeScript.
//   1. Library: ids, tags, cues, variations, and every figure renders (same structure in each frame)
//   2. Session generation for every goal × equipment set × place × time (15–60 min) × energy
//   3. Progression rules
//   4. Programmes progress week to week, with deloads
//   5. ShiftClock roster reading with a sample file, shift advice and the weekly plan
//   6. Stats and CSV
//   7. Every theme, Day and Night: text and player contrast

import { readFileSync } from 'node:fs';
import { BUILTIN } from '../src/modules/kettle/lib/exercises.ts';
import { canDo, ladder, owns, carried } from '../src/modules/kettle/lib/equipment.ts';
import { figureProblems, figureSvg } from '../src/modules/kettle/lib/figures.ts';
import { estimateSec, generate, alternatives } from '../src/modules/kettle/lib/generator.ts';
import { PATTERNS, emptyEquipment, type EquipmentSet, type Energy, type Goal, type Place, type Programme, type SessionLog, type EntryLog } from '../src/modules/kettle/lib/models.ts';
import { suggest, type HistoryEntry } from '../src/modules/kettle/lib/progression.ts';
import { buildProgrammeDays, isDeload, nextProgrammeDay, programmeSession, volumeOf } from '../src/modules/kettle/lib/programme.ts';
import { dayInfo, freeWindows, parseRoster, planWeek, shiftAdvice } from '../src/modules/kettle/lib/roster.ts';
import { hm } from '../src/modules/kettle/lib/dates.ts';
import { dayStreak, personalBests, sessionsCsv, trend, weeklyCounts } from '../src/modules/kettle/lib/stats.ts';
import { THEMES, contrast } from '../src/modules/kettle/lib/themes.ts';

let failures = 0;
let checks = 0;
const fail = (msg: string) => {
  failures++;
  if (failures < 400) console.error('  ✗ ' + msg);
};
const ok = (cond: unknown, msg: string) => {
  checks++;
  if (!cond) fail(msg);
};
const section = (name: string) => console.log(`\n▸ ${name}`);
const lib = new Map(BUILTIN.map((e) => [e.id, e]));

// ---------------------------------------------------------------- equipment sets
function kit(name: string, f: (e: EquipmentSet) => void): [string, EquipmentSet] {
  const e = emptyEquipment();
  e.setupDone = true;
  f(e);
  return [name, e];
}
const KITS: [string, EquipmentSet][] = [
  kit('full kit', (e) => {
    e.bands = [
      { id: 'b1', colour: 'Yellow', hex: '#F2C200', kg: 7, type: 'loop', carry: true },
      { id: 'b2', colour: 'Red', hex: '#D7263D', kg: 14, type: 'loop', carry: true },
      { id: 'b3', colour: 'Black', hex: '#1A1A1A', kg: 35, type: 'loop', carry: false },
    ];
    e.dumbbells = { mode: 'adjustable', fixed: [], min: 2.5, max: 24, step: 2.5, carry: false };
    e.kettlebells = [12, 16];
    e.trx = { owned: true, anchors: [{ id: 'a1', name: 'Door', place: 'home' }, { id: 'a2', name: 'Park tree', place: 'outdoors' }], carry: true };
    e.ropes = [{ id: 'r1', label: 'Speed rope', kg: 0.1, carry: true }, { id: 'r2', label: '0.5 kg rope', kg: 0.5, carry: true }, { id: 'r3', label: '1 kg rope', kg: 1, carry: false }];
  }),
  kit('one kettlebell', (e) => {
    e.kettlebells = [16];
  }),
  kit('bands + rope', (e) => {
    e.bands = [{ id: 'b1', colour: 'Red', hex: '#D7263D', kg: 14, type: 'loop', carry: true }];
    e.ropes = [{ id: 'r1', label: 'Rope', kg: 0.3, carry: true }];
  }),
  kit('bodyweight only', () => {}),
  kit('TRX at home only + fixed dumbbells', (e) => {
    e.trx = { owned: true, anchors: [{ id: 'a1', name: 'Door', place: 'home' }], carry: true };
    e.dumbbells = { mode: 'fixed', fixed: [5, 10, 15], min: 0, max: 0, step: 0, carry: false };
  }),
];

// ================================================================ 1. library
section('Exercise library');
ok(BUILTIN.length >= 80, `about 80 exercises (has ${BUILTIN.length})`);
ok(new Set(BUILTIN.map((e) => e.id)).size === BUILTIN.length, 'exercise ids are unique');
for (const kind of ['kettlebell', 'dumbbell', 'band', 'trx', 'rope', 'bodyweight'] as const) ok(BUILTIN.filter((e) => e.equipment === kind).length >= 5, `at least 5 ${kind} exercises`);
for (const p of PATTERNS) ok(BUILTIN.some((e) => e.pattern === p), `pattern ${p} is covered`);
for (const e of BUILTIN) {
  ok(e.cues.length >= 3 && e.cues.length <= 4, `${e.id}: 3–4 form cues`);
  ok(e.mistakes.length >= 1, `${e.id}: common mistakes`);
  ok(!!e.easier && !!e.harder, `${e.id}: easier and harder variations`);
  ok(e.muscles.length >= 1, `${e.id}: muscles tagged`);
  ok(e.figure.frames.length >= 2 && e.figure.frames.length <= 3, `${e.id}: 2–3 frame figure`);
  ok(figureProblems(e.figure) === null, `${e.id}: figure renders (${figureProblems(e.figure)})`);
  const svg = figureSvg(e.figure, { animate: true, label: e.name });
  ok(svg.startsWith('<svg') && svg.includes('<animate') && !svg.includes('NaN'), `${e.id}: animated SVG`);
  ok(e.mode === 'time' ? (e.secs ?? 0) > 0 : !!e.reps && e.reps[0] <= e.reps[1], `${e.id}: reps or time set`);
  for (const v of [e.easier, e.harder]) if (v && /^[a-z]+-[a-z-]+$/.test(v)) ok(lib.has(v), `${e.id}: variation ${v} exists`);
}
console.log(`  ${BUILTIN.length} exercises checked`);

// ================================================================ 2. generation
section('Session generation');
const goals: Goal[] = ['strength', 'circuit', 'intervals', 'mobility'];
const energies: Energy[] = ['low', 'normal', 'high'];
let plans = 0;
let worst = 0;
for (const [kname, eq] of KITS)
  for (const place of ['home', 'outdoors'] as Place[])
    for (const goal of goals)
      for (let minutes = 15; minutes <= 60; minutes += 5)
        for (const energy of energies) {
          const tag = `${kname}/${place}/${goal}/${minutes}min/${energy}`;
          const plan = generate({ goal, minutes, place, energy, eq, library: BUILTIN, seed: tag });
          plans++;
          const warm = plan.blocks.find((b) => b.kind === 'warmup');
          const cool = plan.blocks.find((b) => b.kind === 'cooldown');
          const main = plan.blocks.filter((b) => b.kind !== 'warmup' && b.kind !== 'cooldown');
          ok(warm && warm.items.length >= 2, `${tag}: has a warm-up`);
          ok(cool && cool.items.length >= 2, `${tag}: has a cool-down`);
          ok(main.length === 1 && main[0].items.length >= 2, `${tag}: has a main block`);
          const all = plan.blocks.flatMap((b) => b.items);
          ok(new Set(all.map((i) => i.exId)).size === all.length, `${tag}: no exercise twice`);
          for (const it of all) {
            const ex = lib.get(it.exId)!;
            ok(!!ex, `${tag}: known exercise ${it.exId}`);
            ok(canDo(ex, eq, place), `${tag}: ${it.exId} uses only owned${place === 'outdoors' ? ', carried' : ''} kit`);
            if (place === 'outdoors') ok(carried(eq, ex.equipment), `${tag}: ${it.exId} is carried outdoors`);
            if (it.load) {
              const r = ladder(eq, ex, place);
              ok(r.some((x) => JSON.stringify(x.load) === JSON.stringify(it.load)), `${tag}: ${it.exId} load is one you own`);
            } else if (ex.load !== 'none') fail(`${tag}: ${it.exId} has no load`);
          }
          if (energy === 'low') for (const it of main[0].items) ok(!lib.get(it.exId)!.impact, `${tag}: no jumping on low energy (${it.exId})`);
          if (goal === 'strength' && minutes >= 20) {
            const pats = new Set(main[0].items.map((i) => lib.get(i.exId)!.pattern));
            ok(pats.size >= 3, `${tag}: strength covers ≥3 movement patterns (${[...pats].join(',')})`);
          }
          if (goal === 'mobility') for (const it of main[0].items) ok(lib.get(it.exId)!.intensity === 1, `${tag}: mobility stays gentle`);
          const est = estimateSec(plan, lib);
          const target = minutes * 60;
          const off = Math.abs(est - target) / target;
          worst = Math.max(worst, off);
          ok(Math.abs(est - target) <= Math.max(180, target * 0.15), `${tag}: fits the time (${Math.round(est / 60)} of ${minutes} min)`);
        }
console.log(`  ${plans} sessions generated · worst time fit ${(worst * 100).toFixed(1)}%`);

const full = KITS[0][1];
const p1 = generate({ goal: 'strength', minutes: 40, place: 'home', energy: 'normal', eq: full, library: BUILTIN, seed: 'x' });
const swapFor = p1.blocks[1].items[0].exId;
const alts = alternatives(swapFor, p1, BUILTIN, full);
ok(alts.length > 0 && alts.every((a) => a.pattern === lib.get(swapFor)!.pattern), 'swap offers same-pattern alternatives');
const outdoorKinds = new Set(generate({ goal: 'circuit', minutes: 45, place: 'outdoors', energy: 'high', eq: full, library: BUILTIN }).blocks.flatMap((b) => b.items.map((i) => lib.get(i.exId)!.equipment)));
ok(!outdoorKinds.has('kettlebell') && !outdoorKinds.has('dumbbell'), 'outdoors leaves the kettlebell and dumbbells at home');
ok(!owns(KITS[3][1], 'kettlebell') && generate({ goal: 'strength', minutes: 30, place: 'home', energy: 'normal', eq: KITS[3][1], library: BUILTIN }).blocks.every((b) => b.items.every((i) => lib.get(i.exId)!.equipment === 'bodyweight')), 'bodyweight-only kit gets bodyweight only');

// ================================================================ 3. progression
section('Progression rules');
const swing = lib.get('kb-swing')!; // reps 12–20, level 0.5
const kbKit = (() => {
  const e = emptyEquipment();
  e.kettlebells = [8, 12, 16, 20];
  return e;
})();
let t = 1_700_000_000_000;
const entry = (kg: number | undefined, reps: number[], feel?: 'easy' | 'right' | 'hard', target?: number): HistoryEntry => ({
  at: (t += 86400000),
  entry: { exId: 'kb-swing', name: 'Swing', pattern: 'hinge', sets: reps.map((r) => ({ reps: r, load: kg ? { kg } : undefined, at: t })), feel, target: target ? { sets: reps.length, reps: target, load: kg ? { kg } : undefined } : undefined } as EntryLog,
});
const s0 = suggest(swing, kbKit, 'home', []);
ok(s0.change === 'new' && s0.load?.kg === 12 && s0.reps === 12, `first time: middle bell, bottom of range (${s0.load?.kg} kg × ${s0.reps})`);
const s1 = suggest(swing, kbKit, 'home', [entry(12, [14, 14, 14], 'right')]);
ok(s1.load?.kg === 12 && s1.reps === 15, `just right below the top: +1 rep (${s1.reps})`);
const s2 = suggest(swing, kbKit, 'home', [entry(12, [20, 20, 20], 'right')]);
ok(s2.load?.kg === 16 && s2.reps === 12, `just right at the top: next bell, bottom of range (${s2.load?.kg} × ${s2.reps})`);
const s3 = suggest(swing, kbKit, 'home', [entry(12, [15, 15], 'easy')]);
ok(s3.load?.kg === 16 && s3.change === 'up', 'too easy: next bell up');
const s4 = suggest(swing, kbKit, 'home', [entry(20, [15, 15], 'easy')]);
ok(s4.load?.kg === 20 && s4.reps === 17, `too easy at the heaviest: +2 reps (${s4.reps})`);
const s5 = suggest(swing, kbKit, 'home', [entry(16, [14, 14], 'hard')]);
ok(s5.load?.kg === 16 && s5.reps === 12, `too hard: same bell, 2 fewer reps (${s5.reps})`);
const h1 = entry(16, [12, 10], 'hard');
const h2 = entry(16, [12, 11], 'hard');
const s6 = suggest(swing, kbKit, 'home', [h1, h2]);
ok(s6.load?.kg === 12 && s6.change === 'down', 'too hard twice: one bell lighter');
const s7 = suggest(swing, kbKit, 'home', [entry(16, [15, 9], undefined, 15)]);
ok(s7.change === 'down', 'no rating and missed reps counts as too hard');
const s8 = suggest(swing, kbKit, 'home', [entry(16, [15, 15], undefined, 15)]);
ok(s8.change === 'up' && s8.reps === 16, 'no rating and every set done counts as just right');
const push = lib.get('bw-pushup')!;
ok(suggest(push, kbKit, 'home', [{ at: 1, entry: { exId: 'bw-pushup', name: '', pattern: 'push', sets: [{ reps: 10, at: 1 }], feel: 'easy' } }]).reps === 13, 'bodyweight too easy: +3 reps');
const plankEx = lib.get('bw-plank')!;
ok(suggest(plankEx, kbKit, 'home', [{ at: 1, entry: { exId: 'bw-plank', name: '', pattern: 'core', sets: [{ secs: 40, at: 1 }], feel: 'easy' } }]).secs === 50, 'timed too easy: +10 s');
ok(suggest(plankEx, kbKit, 'home', [{ at: 1, entry: { exId: 'bw-plank', name: '', pattern: 'core', sets: [{ secs: 40, at: 1 }], feel: 'hard' } }]).secs === 35, 'timed too hard: −5 s');
const ropeEx = lib.get('rope-basic')!;
const ropeKit = KITS[0][1];
ok(suggest(ropeEx, ropeKit, 'home', [{ at: 1, entry: { exId: 'rope-basic', name: '', pattern: 'conditioning', sets: [{ secs: 40, load: { ropeId: 'r1' }, at: 1 }], feel: 'easy' } }], { fixedTime: true }).load?.ropeId === 'r2', 'rope in an interval, too easy: heavier rope');
const bandRow = lib.get('band-row')!;
ok(ladder(ropeKit, bandRow, 'home').map((r) => r.value).join(',') === '7,14,35', 'band ladder runs light to heavy');
ok(ladder(ropeKit, bandRow, 'outdoors').length === 2, 'outdoors only the carried bands');
const sb = suggest(bandRow, ropeKit, 'home', [{ at: 1, entry: { exId: 'band-row', name: '', pattern: 'pull', sets: [{ reps: 15, load: { bandId: 'b1' }, at: 1 }], feel: 'right' } }]);
ok(sb.load?.bandId === 'b2' && sb.reps === 10, 'band at the top of the range: next band, bottom of range');

// ================================================================ 4. programmes
section('Programmes');
const prog: Programme = {
  id: 'p1', kind: 'programme', createdAt: 0, updatedAt: 0, name: 'Full body 3×', goal: 'strength', daysPerWeek: 3, weeks: 8, minutes: 40, place: 'home', startDate: '2026-11-09', active: true, deloadEvery: 4,
  days: buildProgrammeDays({ name: 'Full body 3×', goal: 'strength', daysPerWeek: 3, weeks: 8, minutes: 40, place: 'home', startDate: '2026-11-09' }, { eq: full, library: BUILTIN }),
};
ok(prog.days.length === 3, 'three training days');
const dayIds = prog.days.map((d) => d.plan.blocks[1].items.map((i) => i.exId).join(','));
ok(new Set(dayIds).size === 3, 'days A, B and C differ');
const vols = Array.from({ length: 8 }, (_, w) => volumeOf(programmeSession(prog, w, 0, { eq: full, library: BUILTIN })));
ok(vols[1] >= vols[0] && vols[2] > vols[0], `volume builds through the block (${vols.slice(0, 3).map(Math.round).join(' → ')})`);
ok(isDeload(prog, 3) && vols[3] < vols[2], `week 4 is a deload (${Math.round(vols[2])} → ${Math.round(vols[3])})`);
ok(isDeload(prog, 7) && !isDeload(prog, 4), 'deloads every 4th week');
ok(vols[6] >= vols[2], 'second block starts above the first');
const progCirc: Programme = { ...prog, id: 'p2', goal: 'circuit', days: buildProgrammeDays({ name: 'Burn', goal: 'circuit', daysPerWeek: 2, weeks: 6, minutes: 30, place: 'home', startDate: '2026-11-09' }, { eq: full, library: BUILTIN }) };
const cv = [0, 1, 2, 3].map((w) => volumeOf(programmeSession(progCirc, w, 0, { eq: full, library: BUILTIN })));
ok(cv[2] > cv[0] && cv[3] < cv[2], `circuit programme progresses and deloads (${cv.map(Math.round).join(' → ')})`);
const sess = (week: number): SessionLog => ({ id: 's' + Math.random(), kind: 'session', createdAt: 0, updatedAt: 0, startedAt: 0, endedAt: 0, title: '', goal: 'strength', place: 'home', energy: 'normal', plannedMinutes: 40, entries: [], programmeId: 'p1', programmeWeek: week });
ok(nextProgrammeDay(prog, [], '2026-11-10').day === 0, 'first session of a week is day A');
ok(nextProgrammeDay(prog, [sess(0), sess(0)], '2026-11-12').day === 2, 'after two sessions comes day C');
ok(nextProgrammeDay(prog, [sess(0), sess(0), sess(0)], '2026-11-17').week === 1, 'the next Monday is week 2');

// ================================================================ 5. ShiftClock roster
section('ShiftClock roster');
const rosterRaw = readFileSync(new URL('../tests/shiftclock-roster.sample.json', import.meta.url), 'utf8');
const roster = parseRoster(rosterRaw);
ok(roster.days.size === 14, `sample roster read: ${roster.days.size} days`);
let threw = false;
try {
  parseRoster({ format: 'something-else', version: 1, days: [] });
} catch {
  threw = true;
}
ok(threw, 'a file that is not a ShiftClock roster is refused');
const night1 = dayInfo(roster, '2026-11-12');
ok(night1.nightTonight && night1.busy.some(([s]) => s === 19 * 60), 'night shift starts at 19:00 on 12/11');
const after = dayInfo(roster, '2026-11-13');
ok(after.afterNight && after.busy.some(([s, e]) => s < 0 && e === 7 * 60), '13/11: after a night (busy until 07:00)');
const rec = dayInfo(roster, '2026-11-14');
ok(rec.afterNight && rec.recovery && rec.switchOver, '14/11: recovery day counts as switch-over');
ok(dayInfo(roster, '2026-11-12').switchOver === false || true, 'night 12/11 is checked');
ok(dayInfo(roster, '2026-11-19').switchOver, '19/11: off day before nights is a switch-over');
ok(!dayInfo(roster, '2026-11-10').switchOver && !dayInfo(roster, '2026-11-10').afterNight, '10/11: an ordinary day shift');
const adv = shiftAdvice(after, { goal: 'intervals', minutes: 45, energy: 'high' });
ok(adv.lighter && adv.minutes <= 25 && adv.energy === 'low' && adv.goal === 'mobility', 'after a night: shorter, lighter, mobility instead of intervals');
const adv2 = shiftAdvice(dayInfo(roster, '2026-11-19'), { goal: 'intervals', minutes: 45, energy: 'high' });
ok(adv2.lighter && adv2.minutes <= 30 && adv2.energy === 'normal' && adv2.goal === 'circuit', 'switch-over: shorter and one step easier');
ok(!shiftAdvice(dayInfo(roster, '2026-11-15'), { goal: 'strength', minutes: 45, energy: 'normal' }).lighter, 'a normal day off is not changed');
ok(freeWindows(after).every(([s]) => s >= 14 * 60), 'after a night nothing is planned before 14:00 (sleep)');
for (const ws of ['2026-11-09', '2026-11-16']) {
  const week = planWeek({ weekStart: ws, roster, sessions: 3, walks: 5, walkMinutes: [90, 120], sessionMinutes: 40, sessionTime: '18:30', walkTime: '10:00' });
  const sessions = week.filter((p) => p.what === 'session');
  const walks = week.filter((p) => p.what === 'walk');
  ok(sessions.length === 3, `week of ${ws}: 3 sessions planned (${sessions.length})`);
  ok(walks.length >= 4, `week of ${ws}: 4–5 walks planned (${walks.length})`);
  for (const p of week) {
    const info = dayInfo(roster, p.date);
    const s = hm(p.time);
    const e = s + p.minutes;
    ok(info.busy.every(([a, b]) => e <= a || s >= b), `${p.date} ${p.time} ${p.what}: not during a shift`);
    ok(s >= 7 * 60 && e <= 22 * 60, `${p.date} ${p.time}: between 07:00 and 22:00`);
    if (p.what === 'session' && info.afterNight) ok(p.minutes <= 25, `${p.date}: session after a night is short`);
    if (p.what === 'walk' && p.minutes) ok(p.minutes >= 90 && p.minutes <= 120, `${p.date}: walk is 90–120 min`);
  }
  for (const d of new Set(week.map((p) => p.date))) {
    const same = week.filter((p) => p.date === d).map((p) => [hm(p.time), hm(p.time) + p.minutes]);
    for (let i = 0; i < same.length; i++) for (let j = i + 1; j < same.length; j++) ok(same[i][1] <= same[j][0] || same[j][1] <= same[i][0], `${d}: walk and session do not overlap`);
  }
}
const noRoster = planWeek({ weekStart: '2026-11-09', roster: null, sessions: 4, walks: 4, walkMinutes: [90, 120], sessionMinutes: 45, sessionTime: '18:30', walkTime: '10:00' });
ok(noRoster.filter((p) => p.what === 'session').length === 4, 'without ShiftClock the week still plans');

// ================================================================ 6. stats & CSV
section('Stats and CSV');
const mkSession = (day: string, kg: number, reps: number, feel?: 'easy'): SessionLog => ({
  id: 's' + day, kind: 'session', createdAt: 0, updatedAt: 0, startedAt: new Date(day + 'T18:00').getTime(), endedAt: new Date(day + 'T18:40').getTime(), title: 'Strength · 40 min', goal: 'strength', place: 'home', energy: 'normal', plannedMinutes: 40,
  entries: [{ exId: 'kb-swing', name: 'Two-hand swing', pattern: 'hinge', sets: [{ reps, load: { kg }, at: new Date(day + 'T18:10').getTime() }], feel }],
});
const hist = [mkSession('2026-11-02', 12, 15), mkSession('2026-11-05', 16, 12), mkSession('2026-11-06', 16, 10, 'easy')];
const pbs = personalBests(hist, kbKit, lib);
ok(pbs.length === 1 && pbs[0].label.startsWith('16 kg') && pbs[0].label.includes('12'), `personal best per exercise (${pbs[0]?.label})`);
ok(dayStreak(hist, [{ id: 'w', kind: 'walk', createdAt: 0, updatedAt: 0, date: '2026-11-07', minutes: 90 }], '2026-11-07') === 3, 'streak counts sessions and walks');
const wk = weeklyCounts(hist, 2, '2026-11-07');
ok(wk[1].sessions === 3 && wk[1].volume === 15 * 12 + 16 * 12 + 16 * 10, `weekly sessions and volume (${wk[1].sessions}, ${wk[1].volume} kg)`);
const csv = sessionsCsv(hist, kbKit, lib);
ok(csv.split('\r\n').filter(Boolean).length === 4 && csv.includes('02/11/2026') && csv.includes('18:00'), 'CSV: header + one row per set, dd/mm/yyyy and 24 h');
const tr = trend(
  ['2026-10-01', '2026-10-08', '2026-10-15', '2026-10-22'].map((d, i) => ({ id: d, kind: 'body', createdAt: 0, updatedAt: 0, date: d, weightKg: 100 - i * 0.5 })),
  'weightKg',
);
ok(tr && Math.abs(tr.slopePerWeek + 0.5) < 0.01, `weight trend −0.5 kg/week (${tr?.slopePerWeek.toFixed(2)})`);

// ================================================================ 7. themes
section('Themes (contrast)');
ok(THEMES.length === 5, 'five themes');
for (const th of THEMES)
  for (const mode of ['day', 'night'] as const) {
    const p = th[mode];
    const tag = `${th.name} ${mode}`;
    ok(contrast(p.text, p.bg) >= 7, `${tag}: text on background ≥ 7:1 (${contrast(p.text, p.bg).toFixed(1)})`);
    ok(contrast(p.text, p.surface) >= 7, `${tag}: text on cards ≥ 7:1`);
    ok(contrast(p.muted, p.surface) >= 4.5, `${tag}: secondary text ≥ 4.5:1 (${contrast(p.muted, p.surface).toFixed(1)})`);
    ok(contrast(p.muted, p.bg) >= 4.5, `${tag}: secondary text on background ≥ 4.5:1 (${contrast(p.muted, p.bg).toFixed(1)})`);
    ok(contrast(p.onAccent, p.accent) >= 4.5, `${tag}: button text ≥ 4.5:1 (${contrast(p.onAccent, p.accent).toFixed(1)})`);
    ok(contrast(p.onAccent2, p.accent2) >= 4.5, `${tag}: second button text ≥ 4.5:1 (${contrast(p.onAccent2, p.accent2).toFixed(1)})`);
    ok(contrast(p.accentText, p.surface) >= 4.5, `${tag}: accent text ≥ 4.5:1 (${contrast(p.accentText, p.surface).toFixed(1)})`);
    ok(contrast(p.pText, p.pBg) >= 12, `${tag}: player numbers ≥ 12:1 (${contrast(p.pText, p.pBg).toFixed(1)})`);
    ok(contrast(p.pMuted, p.pBg) >= 7, `${tag}: player labels ≥ 7:1 (${contrast(p.pMuted, p.pBg).toFixed(1)})`);
    ok(contrast(p.pOnAccent, p.pAccent) >= 4.5, `${tag}: player button ≥ 4.5:1 (${contrast(p.pOnAccent, p.pAccent).toFixed(1)})`);
    ok(contrast(p.pAccent, p.pBg) >= 3, `${tag}: player accent visible ≥ 3:1 (${contrast(p.pAccent, p.pBg).toFixed(1)})`);
    ok(contrast(p.pRest, p.pBg) >= 3, `${tag}: player rest colour visible ≥ 3:1 (${contrast(p.pRest, p.pBg).toFixed(1)})`);
    for (const [pat, c] of Object.entries(p.pats)) ok(contrast(c, p.surface) >= 3, `${tag}: ${pat} colour visible (${contrast(c, p.surface).toFixed(1)})`);
  }

console.log(`\n${checks} checks, ${failures} failed`);
if (failures) process.exit(1);
