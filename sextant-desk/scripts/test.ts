// Engine tests: pricing, pairing codes, dates, money. Run with `npm test`.
import { quote } from '../src/lib/pricing.ts';
import { parsePairing, normaliseUrl, isPcOnly, basicAuth } from '../src/lib/pairing.ts';
import { addDays, daysInMonth, range, addMonths, daysBetween } from '../src/lib/dates.ts';
import { parseMoney, money } from '../src/lib/money.ts';
import type { Tour } from '../src/lib/types.ts';

let fails = 0, passes = 0;
function eq(name: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++;
  else {
    fails++;
    console.error(`✗ ${name}\n   got  ${JSON.stringify(got)}\n   want ${JSON.stringify(want)}`);
  }
}

const tour: Tour = {
  id: 5, title: 'Alentejo wine and dark skies', status: 'publish', days: 3, base_cents: 195000, base_guests: 2,
  extra_guest_cents: 45000, max_guests: 6, pickup_time: '09:00', url: '',
  extras: [
    { key: 'guest-photo-package', name: 'Guest photo package', cents: 18000, per: 'booking' },
    { key: 'dinner', name: 'Dinner box', cents: 3500, per: 'guest' },
  ],
};
eq('base for 2', quote(tour, 2, []).total, 195000);
eq('extra guests', quote(tour, 4, []).total, 195000 + 2 * 45000);
eq('extras per booking and per guest', quote(tour, 3, ['guest-photo-package', 'dinner']).total, 195000 + 45000 + 18000 + 3 * 3500);
eq('guests capped at max', quote(tour, 9, []).total, 195000 + 4 * 45000);
eq('no tour', quote(undefined, 2, []).total, 0);
// Same numbers as the website plugin's /quote for 4 guests + photo package (checked against WordPress): 303000
eq('matches plugin quote', quote(tour, 4, ['guest-photo-package']).total, 303000);

const code = 'SEXTANT1:' + Buffer.from(JSON.stringify({ u: 'https://sextanttours.com/', k: 'stk_abc', n: 'SextantTours' })).toString('base64');
eq('pairing code', parsePairing(code), { url: 'https://sextanttours.com', key: 'stk_abc', name: 'SextantTours' });
eq('pairing code inside text', parsePairing('here: ' + code + ' thanks')?.key, 'stk_abc');
eq('bad code', parsePairing('hello'), null);
eq('normalise url', normaliseUrl('sextanttours.com/wp-json/sextant/v1/'), 'https://sextanttours.com');
eq('keep http for local', normaliseUrl('http://localhost:8099/'), 'http://localhost:8099');

eq('addDays across month', addDays('2026-11-29', 3), '2026-12-02');
eq('addDays across year', addDays('2026-12-31', 1), '2027-01-01');
eq('days in Feb 2028', daysInMonth('2028-02'), 29);
eq('range', range('2026-12-30', '2027-01-02').length, 4);
eq('addMonths', addMonths('2026-12', 1), '2027-01');
eq('daysBetween DST', daysBetween('2027-03-27', '2027-03-29'), 2);

eq('money parse comma', parseMoney('1.480,50'), 148050);
eq('money parse dot', parseMoney('1480.5'), 148050);
eq('money parse symbol', parseMoney('€1,480'), 148000);
eq('money format', money(148000), '€1,480');
eq('money parse thousands dot', parseMoney('1.480'), 148000);
eq('money parse small decimal', parseMoney('12,5'), 1250);

// Live Link pairing (site behind a username and password)
{
  const enc = (o: unknown) => 'SEXTANT1:' + Buffer.from(JSON.stringify(o)).toString('base64');
  eq('pairing with live link auth', parsePairing(enc({ u: 'https://madly-eye.localsite.io/', k: 'stk_1', n: 'ST', a: 'rivebrank:resolute' })), { url: 'https://madly-eye.localsite.io', key: 'stk_1', name: 'ST', auth: 'rivebrank:resolute' });
  eq('pairing without auth has no auth field', parsePairing(enc({ u: 'https://x.pt', k: 'k', n: 'n' })), { url: 'https://x.pt', key: 'k', name: 'n' });
  eq('empty auth ignored', parsePairing(enc({ u: 'https://x.pt', k: 'k', n: 'n', a: ':' })), { url: 'https://x.pt', key: 'k', name: 'n' });
  eq('pc-only .local', isPcOnly('http://sextanttours.local'), true);
  eq('pc-only localhost port', isPcOnly('http://localhost:10003'), true);
  eq('pc-only 127', isPcOnly('http://127.0.0.1:8080'), true);
  eq('live link is reachable', isPcOnly('https://madly-eye.localsite.io'), false);
  eq('real domain is reachable', isPcOnly('https://sextanttours.com'), false);
  eq('basic auth header', basicAuth('rivebrank:resolute'), 'Basic ' + Buffer.from('rivebrank:resolute').toString('base64'));
  eq('basic auth unicode', basicAuth('joão:pässw'), 'Basic ' + Buffer.from('joão:pässw', 'utf8').toString('base64'));
}

console.log(`${passes} passed, ${fails} failed`);
if (fails) process.exit(1);
