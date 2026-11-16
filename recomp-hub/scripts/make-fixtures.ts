// Builds tests/fixtures/: one file for every file the standalone ShiftClock and Kettle write to their
// Gists, in exactly their format, made with the standalone apps' own code (shiftclock/src/lib and
// kettle/src/lib). Run once when a format changes; the files are committed and used by scripts/test.ts.
//   node --experimental-strip-types --no-warnings scripts/make-fixtures.ts

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultTypes, DEFAULT_PLAN, type RosterDay } from '../../shiftclock/src/lib/models.ts';
import { buildRosterFile } from '../../shiftclock/src/lib/rosterfile.ts';
import { BUILTIN } from '../../kettle/src/lib/exercises.ts';
import { generate } from '../../kettle/src/lib/generator.ts';
import { buildProgrammeDays } from '../../kettle/src/lib/programme.ts';
import { emptyEquipment, SYNC_FILES, type AnyItem, type EquipmentSet, type Kind } from '../../kettle/src/lib/models.ts';

const out = join(dirname(fileURLToPath(import.meta.url)), '../tests/fixtures');
mkdirSync(out, { recursive: true });
const T0 = Date.UTC(2026, 9, 20, 9, 0); // 20 Oct 2026
const put = (name: string, text: string) => writeFileSync(join(out, name), text);

// ---------------------------------------------------------------- ShiftClock
const types = defaultTypes(T0);
types[2] = { ...types[2], name: 'Night', start: '22:00', end: '07:00', updatedAt: T0 + 5000 }; // a customised type
const days: Record<string, RosterDay> = {};
const cycle = ['m', 'm', 't', 't', 'n', 'n', 'f', 'f'];
for (let i = 0; i < 40; i++) {
  const d = new Date(Date.UTC(2026, 10, 1 + i));
  const date = d.toISOString().slice(0, 10);
  days[date] = { date, typeId: cycle[i % 8], src: 'import', updatedAt: T0 + i * 1000 };
}
days['2026-11-12'] = { ...days['2026-11-12'], flag: 'swap', was: 'm', typeId: 't', src: 'manual', note: 'covering', updatedAt: T0 + 90000 };
days['2026-11-20'] = { date: '2026-11-20', typeId: '', deleted: true, updatedAt: T0 + 95000 }; // a removed day (tombstone)
const settings = {
  plan: { ...DEFAULT_PLAN, caffeineCutoffH: 7 },
  alerts: {
    wake: { mode: 'alarm', lead: 0 }, napEnd: { mode: 'alarm', lead: 0 }, bed: { mode: 'notify', lead: 15 }, napStart: { mode: 'notify', lead: 0 },
    leave: { mode: 'notify', lead: 10 }, light: { mode: 'off', lead: 0 }, sunglasses: { mode: 'notify', lead: 0 }, caffeine: { mode: 'notify', lead: 0 },
    meal: { mode: 'notify', lead: 0 }, snack: { mode: 'notify', lead: 0 }, walk: { mode: 'notify', lead: 0 },
  },
  mapping: { layout: 'grid', labelCol: 0, firstDayCol: 1, dayHeaderRow: 0, valueMode: 'times', endRowOffset: 1, noteRowOffset: 2, rowLabel: 'Bruno Monte', codeMap: { D: 'f', DS: 'f', DC: 'f', Prev: 'p' }, savedAt: T0 },
  updatedAt: T0 + 7000,
};
put('shiftclock-sync.json', JSON.stringify({ v: 1, days: Object.values(days), types, settings }));
const input = { days, types: Object.fromEntries(types.map((t) => [t.id, t])), plan: settings.plan };
put('shiftclock-roster.json', JSON.stringify(buildRosterFile(input, types), null, 1));
put('shiftclock.json', JSON.stringify({ app: 'ShiftClock', v: 1, updated: new Date(T0).toISOString(), device: 'POCO' }, null, 1));

// ---------------------------------------------------------------- Kettle
const eq: EquipmentSet = {
  ...emptyEquipment(),
  id: 'equipment',
  kind: 'equipment',
  createdAt: T0,
  updatedAt: T0 + 100,
  kettlebells: [12, 16, 20],
  kbCarry: false,
  dumbbells: { mode: 'adjustable', fixed: [], min: 2.5, max: 24, step: 2.5, carry: false },
  bands: [
    { id: 'band_r', colour: 'Red', hex: '#D7263D', kg: 14, type: 'loop', carry: true },
    { id: 'band_b', colour: 'Blue', hex: '#1E5BD8', kg: 27, type: 'loop', carry: true },
  ],
  trx: { owned: true, anchors: [{ id: 'anc_d', name: 'Door at home', place: 'home' }], carry: true },
  ropes: [{ id: 'rope_s', label: 'Speed rope', kg: 0.1, carry: true }],
  setupDone: true,
};
const library = BUILTIN;
const history = new Map();
const items: Record<Kind, AnyItem[]> = { equipment: [eq], exercise: [], template: [], programme: [], session: [], body: [], plan: [], walk: [] };
const base = BUILTIN.find((e) => e.id === 'kb-swing')!;
items.exercise.push({ ...base, id: 'cx_pullover', kind: 'exercise', name: 'Kettlebell pullover', createdAt: T0, updatedAt: T0 + 200, custom: undefined } as unknown as AnyItem);
const plan = generate({ goal: 'circuit', minutes: 30, place: 'home', energy: 'normal', eq, library, seed: 'fixture', recent: [], history });
items.template.push({ id: 'tp_fix', kind: 'template', createdAt: T0, updatedAt: T0 + 300, name: 'Morning circuit', plan } as AnyItem);
const prog = { name: '3 days a week full body, 8 weeks', goal: 'strength' as const, daysPerWeek: 3, weeks: 8, minutes: 40, place: 'home' as const, startDate: '2026-11-02' };
items.programme.push({ id: 'pg_fix', kind: 'programme', createdAt: T0, updatedAt: T0 + 400, ...prog, active: true, deloadEvery: 4, days: buildProgrammeDays(prog, { eq, library, history, recent: [] }) } as AnyItem);
for (let i = 0; i < 6; i++) {
  const start = T0 + 86400000 * (i * 3 + 1);
  const ex = plan.blocks[1].items[0];
  items.session.push({
    id: `ss_${i}`, kind: 'session', createdAt: start, updatedAt: start + 3600000, startedAt: start, endedAt: start + 1900000, title: plan.title, goal: 'circuit', place: 'home', energy: 'normal', plannedMinutes: 30,
    entries: [{ exId: ex.exId, name: library.find((e) => e.id === ex.exId)?.name || ex.exId, pattern: 'hinge', sets: [{ reps: 12, load: { kg: 16 }, at: start + 60000 }, { reps: 12, load: { kg: 16 }, at: start + 120000 }], feel: i % 3 === 0 ? 'easy' : 'right' }],
    templateId: 'tp_fix',
  } as AnyItem);
}
items.session.push({ id: 'ss_gone', kind: 'session', createdAt: T0, updatedAt: T0 + 999, startedAt: T0, endedAt: T0 + 60000, title: 'x', goal: 'strength', place: 'home', energy: 'low', plannedMinutes: 10, entries: [], deleted: true } as AnyItem); // tombstone
for (let w = 0; w < 5; w++) items.body.push({ id: `bd_${w}`, kind: 'body', createdAt: T0, updatedAt: T0 + w * 7 * 86400000, date: new Date(T0 + w * 7 * 86400000).toISOString().slice(0, 10), weightKg: 88 - w * 0.4, waistCm: 98 - w * 0.3 } as AnyItem);
items.plan.push({ id: 'pl_1', kind: 'plan', createdAt: T0, updatedAt: T0 + 500, date: '2026-11-17', time: '18:30', what: 'session', goal: 'strength', minutes: 40, place: 'home', energy: 'normal', remind: true, auto: true } as AnyItem);
items.plan.push({ id: 'pl_2', kind: 'plan', createdAt: T0, updatedAt: T0 + 500, date: '2026-11-18', time: '10:00', what: 'walk', minutes: 105, remind: true, auto: true } as AnyItem);
items.walk.push({ id: 'wk_1', kind: 'walk', createdAt: T0, updatedAt: T0 + 600, date: '2026-11-10', minutes: 105 } as AnyItem);
for (const kind of Object.keys(SYNC_FILES) as Kind[]) put(SYNC_FILES[kind], JSON.stringify({ v: 1, kind, items: items[kind] }));
put('kettle.json', JSON.stringify({ app: 'Kettle', v: 1, updated: new Date(T0).toISOString(), device: 'Pad 7' }, null, 1));
console.log('fixtures written to', out);
