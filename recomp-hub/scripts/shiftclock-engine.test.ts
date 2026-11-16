// ShiftClock logic tests — run in CI and locally:
//   roster import (CSV sample, paste, remembered mapping, .xlsx), pattern generator, .ics round trip,
//   and the plan engine across day → night → off sequences.
// Optional: pass a path to a real roster CSV to check it too.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as XLSXns from 'xlsx';
import { defaultTypes, DEFAULT_PLAN, type RosterDay, type ShiftType } from '../src/modules/shiftclock/lib/models.ts';
import { applyMapping, detect, pickRow, toRosterDays, tokensFor, type ImportMapping } from '../src/modules/shiftclock/lib/importer.ts';
import { readWorkbook } from '../src/modules/shiftclock/lib/sheet.ts';
import { endAfterMonths, generatePattern, parsePattern } from '../src/modules/shiftclock/lib/pattern.ts';
import { exportIcs, icsToRoster } from '../src/modules/shiftclock/lib/ics.ts';
import { buildPlan, itemsTouching, shiftsOn, type EngineInput } from '../src/modules/shiftclock/lib/engine.ts';
import { addDays, at, fmtTime, HOUR, MIN, ymd } from '../src/modules/shiftclock/lib/time.ts';
import { sunTimes } from '../src/modules/shiftclock/lib/sun.ts';

const XLSX: typeof XLSXns = (XLSXns as unknown as { read?: unknown }).read ? XLSXns : (XLSXns as unknown as { default: typeof XLSXns }).default;

let passed = 0;
const fails: string[] = [];
function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    fails.push(name);
    console.log(`  ✗ ${name}\n      ${(e as Error).message.split('\n').join('\n      ')}`);
  }
}

const NOW = new Date(2026, 10, 5, 10); // 05/11/2026
const types: ShiftType[] = defaultTypes(NOW.getTime());
const byCode = (c: string) => types.find((t) => t.code === c)!.id;

function checkSampleDays(days: RosterDay[]) {
  const d = (n: number) => days.find((x) => x.date === `2026-11-${String(n).padStart(2, '0')}`)!;
  assert.equal(days.length, 30, 'all 30 days of November');
  assert.equal(d(1).typeId, byCode('F'), '01/11 is a day off (D)');
  assert.equal(d(2).typeId, byCode('M'), '02/11 08–16 is Morning');
  assert.equal(d(2).start, undefined);
  assert.equal(d(3).typeId, byCode('M'));
  assert.equal(`${d(3).start}–${d(3).end}`, '12:00–18:00', '03/11 keeps 12–18');
  assert.equal(d(6).typeId, byCode('T'), '06/11 16–24 is Afternoon');
  assert.equal(d(9).start, '06:00', '09/11 starts 06:00');
  assert.equal(d(9).note, 'x', '09/11 keeps the x note');
  assert.equal(d(10).typeId, byCode('N'), '10/11 00–08 is Night');
  assert.equal(d(12).end, '10:00', '12/11 night ends 10:00');
  assert.equal(d(21).typeId, byCode('P'), '21/11 is on call (DC/Prev)');
  assert.equal(d(22).typeId, byCode('P'), '22/11 is on call (Prev)');
  assert.equal(d(23).typeId, byCode('T'));
  assert.equal(d(23).start, '12:00', '23/11 12–24');
  assert.equal(d(28).end, '06:00', '28/11 night ends 06:00');
  assert.equal(days.filter((x) => x.typeId === byCode('F')).length, 7, 'seven rest days (D)');
  assert.equal(days.filter((x) => x.typeId === byCode('N')).length, 7, 'seven nights');
}

function importCsv(bytes: Uint8Array, name: string) {
  const sheets = readWorkbook(bytes, name);
  const g = sheets[0].grid;
  const det = detect(g, name, types, NOW);
  return { g, det };
}

const here = fileURLToPath(new URL('.', import.meta.url));
const sampleBytes = new Uint8Array(readFileSync(here + 'fixtures/roster-sample.csv'));
let saved: ImportMapping | null = null;

console.log('\nRoster import');
test('sample CSV (Windows-1252, semicolons, start/end/notes rows) → grid layout', () => {
  const { g, det } = importCsv(sampleBytes, 'Brunoroster_november.csv');
  assert.equal(det.layout, 'grid');
  assert.deepEqual(det.month, { year: 2026, month: 11 }, 'November 2026 from the file name');
  assert.equal(det.rows[0].label, 'WORKER');
  assert.equal(g[0].length, 31, 'name + 30 days (trailing no-break space dropped)');
  const m = det.mapping;
  assert.equal(m.valueMode, 'times', 'row holds start hours');
  assert.equal(m.endRowOffset, 1, 'end hours are on the next row');
  assert.equal(m.noteRowOffset, 2, 'notes on the row after');
  const toks = tokensFor(g, m);
  assert.deepEqual(toks.main.sort(), ['D']);
  assert.deepEqual(toks.notes.sort(), ['DC', 'DS', 'PREV', 'X']);
  const res = applyMapping(g, m, types, det.month!);
  assert.deepEqual(res.unknown, [], 'every token mapped');
  assert.deepEqual(res.warnings, []);
  checkSampleDays(toRosterDays(res.days, 'import', NOW.getTime()));
  saved = JSON.parse(JSON.stringify(m));
});

test('remembered mapping imports next month in one go', () => {
  const dec = new TextDecoder('windows-1252').decode(sampleBytes).replace('WORKER;D;8;12', 'WORKER;8;8;12').replace('0001;DS;16;18', '0001;16;16;18');
  const bytes = new Uint8Array([...dec].map((c) => (c === ' ' ? 0xa0 : c.charCodeAt(0) & 0xff)));
  const g = readWorkbook(bytes, 'roster_december.csv')[0].grid;
  const res = applyMapping(g, saved!, types, { year: 2026, month: 12 });
  assert.equal(res.unknown.length, 0);
  assert.equal(res.days[0].date, '2026-12-01');
  assert.equal(res.days[0].typeId, byCode('M'), '01/12 now a morning shift');
  assert.ok(res.warnings.some((w) => /31/.test(w)), 'warns: 30 values for a 31-day month');
});

test('cells pasted from Excel (tab separated) go through the same wizard', () => {
  const txt = new TextDecoder('windows-1252').decode(sampleBytes).split(/\r?\n/).map((l) => l.split(';').join('\t')).join('\n');
  const g = readWorkbook(new TextEncoder().encode(txt), 'paste.txt')[0].grid;
  const det = detect(g, '', types, NOW);
  assert.equal(det.layout, 'grid');
  const res = applyMapping(g, det.mapping, types, { year: 2026, month: 11 });
  checkSampleDays(toRosterDays(res.days, 'paste', NOW.getTime()));
});

test('picking another row in a multi-person grid', () => {
  const g = [
    ['Name', ...Array.from({ length: 30 }, (_, i) => String(i + 1))],
    ['ANA', ...Array.from({ length: 30 }, (_, i) => ['M', 'M', 'T', 'T', 'N', 'N', 'F', 'F'][i % 8])],
    ['BRUNO', ...Array.from({ length: 30 }, (_, i) => ['N', 'N', 'F', 'F', 'M', 'M', 'T', 'T'][i % 8])],
  ];
  const det = detect(g, 'Escala Novembro 2026.xlsx', types, NOW);
  assert.equal(det.mapping.dayHeaderRow, 0, 'day numbers found in the header');
  assert.deepEqual(det.rows.map((r) => r.label), ['ANA', 'BRUNO']);
  pickRow(g, det.mapping, 2, types);
  assert.equal(det.mapping.valueMode, 'codes');
  const res = applyMapping(g, det.mapping, types, det.month!);
  assert.equal(res.days[0].typeId, byCode('N'));
  assert.equal(res.days[4].typeId, byCode('M'));
});

test('list layout from an .xlsx (dates, codes, start/end times)', () => {
  const aoa: unknown[][] = [['Date', 'Day', 'Shift', 'Start', 'End']];
  for (let i = 0; i < 10; i++) {
    const d = new Date(2026, 11, i + 1);
    const code = ['M', 'M', 'N', 'N', 'F', 'F', 'F', 'F', 'T', 'T'][i];
    aoa.push([d, 'x', code, code === 'N' ? 22 / 24 : code === 'M' ? 7 / 24 : '', code === 'N' ? 6 / 24 : code === 'M' ? 15 / 24 : '']);
  }
  const ws = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Dec');
  const bytes = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
  const g = readWorkbook(bytes, 'roster.xlsx')[0].grid;
  const det = detect(g, 'roster.xlsx', types, NOW);
  assert.equal(det.layout, 'list');
  assert.equal(det.mapping.codeCol, 2);
  const res = applyMapping(g, det.mapping, types);
  assert.equal(res.days.length, 10);
  assert.equal(res.days[0].date, '2026-12-01');
  assert.equal(`${res.days[0].start}–${res.days[0].end}`, '07:00–15:00', 'custom morning hours kept');
  assert.equal(res.days[2].typeId, byCode('N'));
  assert.equal(res.days[2].start, '22:00');
});

console.log('\nPattern generator');
test('"2 days, 2 nights, 4 off, starting 10/11" for 3 months', () => {
  const p = parsePattern('2 days, 2 nights, 4 off, starting 10/11', types, 2026);
  assert.deepEqual(p.errors, []);
  assert.equal(p.start, '2026-11-10');
  assert.deepEqual(p.steps.map((s) => `${s.count}${types.find((t) => t.id === s.typeId)!.code}`), ['2M', '2N', '4F']);
  const end = endAfterMonths(p.start!, 3);
  assert.equal(end, '2027-02-09');
  const days = generatePattern(p.steps, p.start!, end);
  assert.equal(days.length, 92);
  const codes = days.slice(0, 10).map((d) => types.find((t) => t.id === d.typeId)!.code).join('');
  assert.equal(codes, 'MMNNFFFFMM');
  assert.equal(types.find((t) => t.id === days[91].typeId)!.code, 'N', '09/02/2027 is a night (92 = 11×8 + 4)');
});
test('short codes "2M 2N 4F" and a bad word are reported', () => {
  assert.equal(parsePattern('2M 2N 4F', types).steps.length, 3);
  assert.ok(parsePattern('2 banana', types).errors.length > 0);
});

console.log('\nCalendar file (.ics)');
test('export → import round trip keeps codes and times', () => {
  const src: RosterDay[] = [
    { date: '2026-11-10', typeId: byCode('N'), updatedAt: 1 },
    { date: '2026-11-12', typeId: byCode('N'), end: '10:00', start: '00:00', updatedAt: 1 },
    { date: '2026-11-06', typeId: byCode('T'), updatedAt: 1 },
    { date: '2026-11-07', typeId: byCode('F'), updatedAt: 1 },
  ];
  const text = exportIcs(src, types);
  assert.ok(text.includes('DTSTART;TZID=Europe/Lisbon:20261110T000000'));
  const back = icsToRoster(text, types).days.sort((a, b) => (a.date < b.date ? -1 : 1));
  assert.deepEqual(back.map((d) => `${d.date} ${types.find((t) => t.id === d.typeId)!.code} ${d.start || ''}-${d.end || ''}`), [
    '2026-11-06 T -',
    '2026-11-07 F -',
    '2026-11-10 N -',
    '2026-11-12 N 00:00-10:00',
  ]);
});

console.log('\nPlan engine');
function engineFor(days: RosterDay[]): EngineInput {
  return { days: Object.fromEntries(days.map((d) => [d.date, d])), types: Object.fromEntries(types.map((t) => [t.id, t])), plan: { ...DEFAULT_PLAN } };
}
const sampleDays = (() => {
  const { g, det } = importCsv(sampleBytes, 'Brunoroster_november.csv');
  return toRosterDays(applyMapping(g, det.mapping, types, det.month!).days, 'import', NOW.getTime());
})();
const inp = engineFor(sampleDays);
const plans = buildPlan(inp, '2026-11-01', '2026-11-30');
const day = (n: number) => plans.find((p) => p.date === `2026-11-${String(n).padStart(2, '0')}`)!;
const find = (n: number, kind: string, title?: RegExp) => day(n).items.find((i) => i.kind === kind && (!title || title.test(i.title)));
const show = (n: number) => day(n).items.map((i) => `${fmtTime(i.start)}${i.end ? '–' + fmtTime(i.end) : ''} ${i.title}`).join(' | ');

test('sunrise/sunset for Lisbon look right', () => {
  const s = sunTimes('2026-11-11', DEFAULT_PLAN.lat, DEFAULT_PLAN.lon);
  assert.equal(fmtTime(s.sunrise), '07:15');
  assert.equal(fmtTime(s.sunset), '17:28');
  const w = sunTimes('2026-12-21', DEFAULT_PLAN.lat, DEFAULT_PLAN.lon);
  assert.equal(`${fmtTime(w.sunrise)} ${fmtTime(w.sunset)}`, '07:52 17:19', 'winter solstice');
});

test('day → night (09/11: 06–12 shift, first night 00:00 on 10/11)', () => {
  assert.equal(day(9).switchover, 'day-night');
  const nap = find(9, 'nap', /Afternoon nap/);
  assert.ok(nap, 'afternoon nap: ' + show(9));
  assert.equal(fmtTime(nap!.start), '15:00');
  const top = find(9, 'nap', /Top-up/);
  assert.ok(top, '20-min top-up before leaving');
  assert.equal(fmtTime(top!.end!), '23:00', 'top-up ends 23:00 (leave 23:30)');
  const meal = find(9, 'meal', /Main meal before/);
  assert.ok(meal && fmtTime(meal.start) === '19:30', 'main meal before the night');
  // can't sleep in: the 06:00 shift
  const sl = find(8, 'sleep');
  assert.equal(fmtTime(sl!.end!), '04:45', 'up at 04:45 for the 06:00 start (30 min commute + 45 min to get ready)');
});

test('sleep-in before a first night when the morning is free', () => {
  const d: RosterDay[] = [
    { date: '2026-12-01', typeId: byCode('F'), updatedAt: 1 },
    { date: '2026-12-02', typeId: byCode('F'), updatedAt: 1 },
    { date: '2026-12-03', typeId: byCode('N'), updatedAt: 1 },
    { date: '2026-12-04', typeId: byCode('N'), updatedAt: 1 },
    { date: '2026-12-05', typeId: byCode('F'), updatedAt: 1 },
  ];
  const p = buildPlan(engineFor(d), '2026-12-01', '2026-12-05');
  const s = p[0].items.find((i) => i.kind === 'sleep')!;
  assert.equal(s.title, 'Sleep in');
  assert.equal(fmtTime(s.end!), '10:00');
  assert.equal(p[1].switchover, 'day-night');
});

test('several nights in a row: one consistent day-sleep block', () => {
  const blocks = [10, 11, 12].map((n) => find(n, 'sleep', /Day sleep/));
  assert.ok(blocks.every(Boolean), 'day sleep after nights 1–3');
  assert.equal(fmtTime(blocks[0]!.start), '09:00');
  assert.equal(fmtTime(blocks[1]!.start), '09:00');
  assert.equal(fmtTime(blocks[0]!.end!), '16:00');
  assert.equal(fmtTime(blocks[2]!.start), '11:00', '12/11 night ends 10:00 → sleep from 11:00');
  assert.equal(fmtTime(blocks[2]!.end!), '17:00', '…keeps most of the block');
  assert.deepEqual(day(11).nightRun, { index: 3, length: 4 });
  // pre-shift power nap between nights
  const pn = find(11, 'nap');
  assert.ok(pn && /20 min/.test(pn.title), 'short nap before the next night: ' + show(11));
});

test('night → off (13/11): recovery sleep, then a normal bedtime', () => {
  assert.equal(day(13).switchover, 'night-off');
  assert.ok(day(13).recovery);
  const r = find(13, 'sleep', /Recovery/)!;
  assert.equal(`${fmtTime(r.start)}–${fmtTime(r.end!)}`, '09:00–12:00');
  const night = find(13, 'sleep', /^Sleep$/)!;
  assert.equal(fmtTime(night.start), '22:30', 'recovery bedtime');
  assert.ok(find(13, 'light', /Afternoon daylight/), 'afternoon daylight to reset');
});

test('night-shift extras: bright light first half, snack 01:30, nothing heavy 00–06, sunglasses', () => {
  const l = find(10, 'light', /Bright/)!;
  assert.equal(`${fmtTime(l.start)}–${fmtTime(l.end!)}`, '00:00–04:00');
  assert.equal(fmtTime(find(10, 'snack')!.start), '01:30');
  assert.equal(`${fmtTime(find(10, 'nomeal')!.start)}–${fmtTime(find(10, 'nomeal')!.end!)}`, '00:00–06:00');
  const sg = find(10, 'sunglasses')!;
  assert.match(sg.title, /Sunglasses/, 'sun is up (07:16) before 08:30');
  const dark = find(28, 'sunglasses')!;
  assert.match(dark.title, /low/, '06:00 finish is still dark');
});

test('caffeine cut-off 6 h before each main sleep', () => {
  const c = find(10, 'caffeine')!;
  assert.equal(fmtTime(c.start), '03:00', 'before the 09:00 day sleep');
  const off = find(7, 'caffeine')!;
  assert.equal(fmtTime(off.start), '17:30', 'before the 23:30 anchor sleep');
  const early = find(14, 'caffeine')!;
  assert.equal(fmtTime(early.start), '15:15', 'before the 21:15 bedtime ahead of the 06:00 start');
});

test('day shift: morning daylight and a lunch portion check', () => {
  assert.ok(find(2, 'light', /daylight/i), show(2));
  assert.ok(find(2, 'meal', /portion/), 'portion nudge at lunch on 02/11');
  assert.ok(!find(1, 'meal', /portion/), 'no nudge on a day off');
});

test('days off use the anchor window', () => {
  const a = find(7, 'sleep', /Anchor/)!;
  assert.equal(a.title, 'Anchor sleep');
  assert.equal(`${fmtTime(a.start)}–${fmtTime(a.end!)}`, '23:30–07:30');
});

test('late finish moves bedtime (06/11 16–24)', () => {
  const s = find(7, 'sleep')!;
  assert.equal(fmtTime(s.start), '01:00', 'home 00:30 + wind-down');
});

test('walks: 5 per Monday–Sunday week, in daylight where possible', () => {
  const weeks = new Map<string, number>();
  for (const p of buildPlan(inp, '2026-11-02', '2026-11-29')) if (p.walk) {
    const wk = addDays(p.date, -((new Date(p.date).getDay() + 6) % 7));
    weeks.set(wk, (weeks.get(wk) || 0) + 1);
  }
  assert.deepEqual([...weeks.values()], [5, 5, 5, 5]);
  const w = find(14, 'walk')!;
  assert.ok(w && w.end! - w.start === 105 * MIN);
  assert.ok(w.start >= at('2026-11-14', 7 * 60) && w.end! <= sunTimes('2026-11-14', 38.72, -9.14).sunset + MIN, 'day-off walk in daylight');
});

test('no sleep or nap overlaps a shift (whole month)', () => {
  const shifts = Object.keys(inp.days).flatMap((d) => shiftsOn(inp, d)).filter((s) => s.kind === 'work');
  for (const p of plans) for (const it of p.items) {
    if (it.kind !== 'sleep' && it.kind !== 'nap') continue;
    for (const s of shifts) assert.ok(it.end! <= s.s || it.start >= s.e, `${it.title} ${fmtTime(it.start)} on ${p.date} clashes with ${s.code} ${ymd(s.s)}`);
  }
});

test('every item explains itself in one line', () => {
  for (const p of plans) for (const it of p.items) {
    assert.ok(it.why && it.why.length > 10 && !it.why.includes('\n'), `${p.date} ${it.title}`);
  }
});

test('ring view sees the night that started the day before', () => {
  const touch = itemsTouching(plans, '2026-11-11');
  assert.ok(touch.some((i) => i.kind === 'shift' && fmtTime(i.start) === '00:00'));
  assert.ok(touch.every((i) => (i.end ?? i.start) >= at('2026-11-11', 0)));
});

test('quick return and on-call days', () => {
  assert.equal(find(21, 'standby')!.title, 'On call 08:00–17:00');
  const d: RosterDay[] = [
    { date: '2026-12-01', typeId: byCode('T'), updatedAt: 1 },
    { date: '2026-12-02', typeId: byCode('M'), start: '06:00', end: '14:00', updatedAt: 1 },
  ];
  const p = buildPlan(engineFor(d), '2026-12-01', '2026-12-02');
  assert.equal(p[1].switchover, 'quick-return');
  const nap = p[1].items.find((i) => i.kind === 'nap');
  assert.ok(nap, 'catch-up nap after a short night: ' + p[1].items.map((i) => i.title).join(', '));
  assert.ok((nap!.start - at('2026-12-02', 0)) / HOUR >= 13.5);
});

const real = process.argv[2];
if (real) {
  console.log(`\nYour roster file: ${real}`);
  test('imports with the same result', () => {
    const bytes = new Uint8Array(readFileSync(real));
    const { g, det } = importCsv(bytes, real.split(/[\\/]/).pop()!);
    const res = applyMapping(g, det.mapping, types, det.month!);
    console.log(`      row "${det.mapping.rowLabel}", ${det.mapping.valueMode}, end row +${det.mapping.endRowOffset}, notes row +${det.mapping.noteRowOffset}`);
    checkSampleDays(toRosterDays(res.days, 'import'));
  });
}

console.log(`\n${passed} passed, ${fails.length} failed`);
if (fails.length) process.exit(1);
