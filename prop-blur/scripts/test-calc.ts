import assert from 'node:assert/strict';
import {
  A7R_V_SHUTTERS,
  TABLE_SHUTTERS,
  blurAngle,
  evAt,
  formatShutter,
  fullDiscAngle,
  fullDiscShutter,
  lookForAngle,
  ndResult,
  ndStopsFor,
  nearestShutter,
  panDifficulty,
  propRpm,
  shutterForAngle,
  tableFor,
} from '../src/lib/calc.ts';

let checks = 0;
function ok(name: string, fn: () => void) {
  fn();
  checks++;
  console.log(`  ok  ${name}`);
}
function close(actual: number, expected: number, tol = 1e-9) {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `expected ${expected}, got ${actual} (tolerance ${tol})`,
  );
}

console.log('Prop-Blur Calc â€” hand-worked checks');

ok('Merlin example: 3,000 engine rpm Ã— 0.477 = 1,431 prop rpm', () => {
  close(propRpm(3000, 0.477), 1431, 0.001);
});

ok('4 blades â†’ full disc needs 90Â°', () => {
  close(fullDiscAngle(4), 90);
});

ok('1,431 rpm, 4 blades â†’ full disc at 1/95.4 s', () => {
  const t = fullDiscShutter(1431, 4);
  close(t, 90 / (6 * 1431), 1e-12);
  close(t, 1 / 95.4, 0.0001);
});

ok('nearest A7R V setting to 1/95.4 is 1/100', () => {
  assert.equal(nearestShutter(fullDiscShutter(1431, 4)).label, '1/100');
});

ok('1/100 s gives 85.86Â° at 1,431 rpm', () => {
  close(blurAngle(1431, 1 / 100), 85.86, 1e-9);
});

ok('formatting keeps the exact value readable', () => {
  assert.equal(formatShutter(1 / 100), '1/100 s');
  assert.equal(formatShutter(1 / 95.4), '1/95.4 s');
  assert.equal(formatShutter(2.5), '2.5 s');
});

ok('shutterForAngle is the inverse of blurAngle', () => {
  for (const angle of [15, 30, 90, 180, 270]) {
    for (const rpm of [225, 394, 1431, 2700]) {
      const t = shutterForAngle(rpm, angle);
      close(blurAngle(rpm, t), angle, 1e-9);
    }
  }
});

ok('nearest rounding is in stops and ties go to the faster shutter', () => {
  // geometric midpoint between 1/100 and 1/80
  const mid = Math.sqrt((1 / 100) * (1 / 80));
  assert.equal(nearestShutter(mid).label, '1/100');
  assert.equal(nearestShutter(1 / 110).label, '1/100');
  assert.equal(nearestShutter(1 / 85).label, '1/80');
  assert.equal(nearestShutter(1 / 1000).label, '1/1000');
});

ok('the A7R V list is 1/3-stop and includes the expected settings', () => {
  const labels = A7R_V_SHUTTERS.map((s) => s.label);
  for (const label of ['1/1000', '1/800', '1/640', '1/500', '1/400', '1/320', '1/250', '1/200', '1/160', '1/125', '1/100', '1/80', '1/60', '1/50', '1/40', '1/30']) {
    assert.ok(labels.includes(label), `missing ${label}`);
  }
  assert.equal(TABLE_SHUTTERS.length, 16);
});

ok('the table runs 1/1000 â†’ 1/30 and angles grow monotonically', () => {
  const rows = tableFor(1431, 4);
  assert.equal(rows[0].shutter.label, '1/1000');
  assert.equal(rows[rows.length - 1].shutter.label, '1/30');
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i].angle > rows[i - 1].angle);
});

ok('look is blade-count aware', () => {
  assert.equal(lookForAngle(90, 4).name, 'Full disc');
  assert.equal(lookForAngle(30, 4).name, 'Hint of blur');
  assert.equal(lookForAngle(90, 3).name, 'Strong arc');
  assert.equal(lookForAngle(2, 4).name, 'Sharp');
  assert.equal(lookForAngle(84, 4).name, 'Near full disc');
});

ok('pan load: 600 mm at 1/100 is expert, at 1/250 tricky, 135 mm at 1/100 easy', () => {
  assert.equal(panDifficulty(600, 1 / 100).level, 'expert');
  assert.equal(panDifficulty(600, 1 / 250).level, 'tricky');
  assert.equal(panDifficulty(135, 1 / 100).level, 'easy');
  assert.equal(panDifficulty(20, 1 / 30).level, 'easy');
});

ok('EV at f/8 and 1/100 is 12.64', () => {
  close(evAt(8, 1 / 100), Math.log2(6400), 1e-12);
  close(evAt(8, 1 / 100), 12.6439, 1e-4);
});

ok('ND: sunny EV 15, f/8, 1/100 target needs 2.36 stops', () => {
  close(ndStopsFor(15, 8, 1 / 100), 2.35614, 0.0002);
  const r = ndResult(15, 8, 1 / 100);
  assert.equal(r.needed, true);
  assert.equal(r.lower?.label, 'ND4');
  assert.equal(r.upper?.label, 'ND8');
  assert.equal(r.nearest?.label, 'ND4');
  close(r.lowerShutter!, 1 / 128, 1e-10);
  close(r.upperShutter!, 1 / 64, 1e-10);
});

ok('ND: sunset EV 12 at f/8 does not need a filter for 1/100', () => {
  const r = ndResult(12, 8, 1 / 100);
  assert.equal(r.needed, false);
  assert.match(r.message, /No ND/);
});

ok('ND: too dark for the requested shutter is reported', () => {
  const r = ndResult(10, 16, 1 / 1000);
  assert.ok(r.stops < 0);
  assert.match(r.message, /No ND|slower/);
});

ok('ND: less than one stop is explained, not mislabelled', () => {
  const r = ndResult(15, 16, 1 / 100);
  assert.ok(r.stops > 0 && r.stops < 1);
  assert.match(r.message, /smallest standard filter/);
});

ok('a full disc never gets slower than the gap angle', () => {
  for (const blades of [2, 3, 4, 5, 6, 8]) {
    const t = fullDiscShutter(1000, blades);
    close(blurAngle(1000, t), 360 / blades, 1e-9);
  }
});

console.log(`\n${checks} checks passed.`);





