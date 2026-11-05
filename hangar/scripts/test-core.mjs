// Tests for Hangar's core logic (discovery, version comparison, changelog, billing maths).
//   node scripts/test-core.mjs            → offline tests on recorded shapes (CI runs this)
//   node scripts/test-core.mjs --live     → read-only run against real repos through the `gh` CLI
// Nothing here writes to GitHub.

import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { GitHub, parseExpiryHeader } from '../src/lib/core/github.ts';
import { changelog, coveringRun, discoverRepo, groupReleases, pickAssets, tagKey, tagRegexFor } from '../src/lib/core/discovery.ts';
import { compareVersions, gradleApplicationId, gradleVersionTemplate, lastNumber, versionIn, buildIn } from '../src/lib/core/versions.ts';
import { matchWindows, verdictAndroid, verdictWindows } from '../src/lib/core/status.ts';
import { summarise } from '../src/lib/core/billing.ts';
import { daysUntil, fmtDate, fmtDateTime, parseDayInput } from '../src/lib/core/dates.ts';

let passed = 0;
const t = (name, fn) => {
  try {
    fn();
    passed++;
  } catch (e) {
    console.error(`✗ ${name}\n  ${e.message}`);
    process.exitCode = 1;
  }
};

// ---------------------------------------------------------------- offline
const A = (name, updated, id = Math.floor(Math.random() * 1e9)) => ({ id, name, url: `https://api.github.com/x/assets/${id}`, browser_download_url: `https://github.com/x/${name}`, size: 1, updated_at: updated, created_at: updated });
const R = (tag, assets, name = null, id = Math.floor(Math.random() * 1e9)) => ({ id, tag_name: tag, name, draft: false, prerelease: false, html_url: `https://github.com/x/releases/tag/${tag}`, published_at: assets[0]?.updated_at, created_at: assets[0]?.updated_at, assets });

t('tag keys', () => {
  assert.equal(tagKey('drone-logbook-latest'), 'drone-logbook');
  assert.equal(tagKey('steep-v1.0.2'), 'steep');
  assert.equal(tagKey('latest'), '');
  assert.equal(tagKey('v1.0.9'), '');
  assert.equal(tagKey('app-build'), '');
});

t('monorepo grouping (variousapps)', () => {
  const rels = [
    R('shiftclock-latest', [A('ShiftClock.apk', '2026-11-05T09:50:00Z'), A('ShiftClock-Setup.exe', '2026-11-05T09:55:00Z'), A('ShiftClock.msi', '2026-11-05T09:55:01Z')]),
    R('drone-logbook-latest', [A('DroneLogbook.apk', '2026-11-05T06:33:00Z')]),
    R('steep-v1.0.2', [A('Steep-1.0.2.apk', '2026-11-04T17:27:00Z'), A('Steep-Portable-1.0.2.exe', '2026-11-04T17:27:00Z'), A('Steep-Setup-1.0.2.exe', '2026-11-04T17:27:00Z')]),
    R('steep-v1.0.1', [A('Steep-1.0.1.apk', '2026-11-04T17:24:00Z')]),
  ];
  const g = groupReleases(rels);
  assert.deepEqual([...g.keys()].sort(), ['drone-logbook', 'shiftclock', 'steep']);
  const steep = pickAssets(g.get('steep'));
  assert.equal(steep.android.name, 'Steep-1.0.2.apk');
  assert.equal(steep.android.version, '1.0.2');
  assert.equal(steep.windows.name, 'Steep-Setup-1.0.2.exe', 'setup beats portable');
  const sc = pickAssets(g.get('shiftclock'));
  assert.equal(sc.windows.name, 'ShiftClock-Setup.exe', 'setup beats msi in the same build');
  assert.equal(sc.msi.name, 'ShiftClock.msi');
  assert.ok(new RegExp(tagRegexFor('steep', [])).test('steep-v1.0.3'));
  assert.ok(!new RegExp(tagRegexFor('steep', [])).test('shiftclock-latest'));
});

t('single-app repos (latest / versioned / odd tags)', () => {
  const bet = [R('app-build', [A('bet-predictor-android.apk', '2026-10-19T19:31:01Z')], 'Bet Predictor (build 14)'), R('app-build-test', [A('bet-predictor-android.apk', '2026-10-19T19:31:20Z')], 'Bet Predictor (build 13)')];
  const g = groupReleases(bet);
  assert.deepEqual([...g.keys()], ['']);
  const p = pickAssets(g.get(''));
  assert.equal(p.android.build, 14, 'the -test side channel is ignored when a main release exists');
  const tether = [R('android-test-build', [A('keepframe-tether-android.apk', '2026-10-27T15:12:13Z')]), R('phase0-build-12', [A('KeepframeTether-Phase0-win-x64.zip', '2026-10-22T05:34:28Z')]), R('sony-sdk', [A('CrSDK.zip', '2026-10-22T04:10:04Z')])];
  const gt = groupReleases(tether);
  assert.equal(gt.get('').length, 1, 'zip-only releases are ignored');
  const rumo = [R('v1.0.9', [A('Rumo-1.0.9.apk', '2026-10-30T18:14:26Z')]), R('v1.0.8', [A('Rumo-1.0.8.apk', '2026-10-29T18:14:26Z')])];
  const rp = pickAssets(groupReleases(rumo).get(''));
  assert.equal(rp.android.version, '1.0.9');
  assert.ok(new RegExp(tagRegexFor('', rumo)).test('v1.0.10'));
});

t('versions', () => {
  assert.equal(versionIn('Rumo-1.0.9.apk'), '1.0.9');
  assert.equal(buildIn('Bet Predictor (build 14)'), 14);
  assert.equal(lastNumber('1.0.57'), 57);
  assert.equal(compareVersions('1.0.9', '1.0.10'), -1);
  assert.equal(compareVersions('1.0.10', '1.0.10'), 0);
  assert.equal(gradleVersionTemplate('        versionName "1.0.${buildNumber}"'), '1.0.{run}');
  assert.equal(gradleVersionTemplate('        versionName = "0.4.$buildNumber"'), '0.4.{run}');
  assert.equal(gradleVersionTemplate(`        versionName "1.0." + (System.getenv('GITHUB_RUN_NUMBER') ?: '0')`), '1.0.{run}');
  assert.equal(gradleVersionTemplate('        versionName "1.0"'), null);
  assert.equal(gradleApplicationId('        applicationId = "com.bmonte.rumo"'), 'com.bmonte.rumo');
  assert.equal(gradleApplicationId("        applicationId 'com.bmonte.alarmclock'"), 'com.bmonte.alarmclock');
});

t('covering run', () => {
  const runs = [
    { id: 2, run_number: 57, run_started_at: '2026-11-05T06:20:00Z', created_at: '2026-11-05T06:20:00Z', updated_at: '2026-11-05T06:34:00Z' },
    { id: 1, run_number: 56, run_started_at: '2026-11-04T06:20:00Z', created_at: '2026-11-04T06:20:00Z', updated_at: '2026-11-04T06:34:00Z' },
  ];
  assert.equal(coveringRun(runs, '2026-11-05T06:33:00Z').run_number, 57);
  assert.equal(coveringRun(runs, '2026-11-03T06:33:00Z'), null);
});

const appBase = { id: 'x', name: 'Mytravels', repo: 'o/Mytravels', winName: 'Mytravels', winId: 'pt.brunomonte.mytravels', winStaticVersion: '1.0.0' };
const asset = (o) => ({ id: 1, name: 'Mytravels.apk', apiUrl: '', browserUrl: '', size: 1, updatedAt: '2026-10-28T13:39:55Z', tag: 'latest', releaseUrl: '', releaseName: '', version: '1.0.57', build: 57, runId: 1, headSha: 'abc', ...o });

t('android verdicts', () => {
  const app = { ...appBase, android: asset({}) };
  assert.equal(verdictAndroid(app, { installed: true, versionName: '1.0.56', versionCode: 56 }).state, 'update');
  assert.equal(verdictAndroid(app, { installed: true, versionName: '1.0.57', versionCode: 57 }).state, 'current');
  assert.equal(verdictAndroid(app, { installed: false }).state, 'missing');
  const bet = { ...appBase, android: asset({ version: null, build: 14 }) };
  assert.equal(verdictAndroid(bet, { installed: true, versionName: '1.0', versionCode: 13 }).state, 'update');
  const noBuild = { ...appBase, android: asset({ version: null, build: null }) };
  assert.equal(verdictAndroid(noBuild, { installed: true, versionName: '1.0', versionCode: 1, lastUpdateTime: Date.parse('2026-10-01T00:00:00Z') }).how, 'install date');
});

t('windows verdicts + matching', () => {
  const app = { ...appBase, windows: asset({ name: 'Mytravels-Setup.exe' }) };
  assert.equal(verdictWindows(app, { installed: true, displayVersion: '1.0.56' }).state, 'update');
  assert.equal(verdictWindows(app, { installed: true, displayVersion: '1.0.57' }).state, 'current');
  const ph = verdictWindows({ ...app, windows: asset({ version: null, build: 57 }) }, { installed: true, displayVersion: '1.0.0', installDate: '20261101' });
  assert.equal(ph.how, 'install date', 'placeholder 1.0.0 falls back to the install date');
  const steep = { ...appBase, name: 'Steep', winName: 'Steep', winStaticVersion: null, windows: asset({ name: 'Steep-Setup-1.0.2.exe', version: '1.0.2', build: 2 }) };
  assert.equal(verdictWindows(steep, { installed: true, displayVersion: '1.0.1' }).state, 'update');
  const entries = [{ installed: true, displayName: 'Drone Logbook', displayVersion: '1.0.31' }, { installed: true, displayName: 'Mytravels', displayVersion: '1.0.56' }];
  assert.equal(matchWindows({ winName: 'Mytravels', winId: null, name: 'Mytravels' }, entries).displayVersion, '1.0.56');
  assert.equal(matchWindows({ winName: 'Hangar', winId: null, name: 'Hangar' }, entries), undefined);
});

t('billing maths', () => {
  const m = summarise(
    [
      { product: 'actions', sku: 'actions_linux', unitType: 'Minutes', grossQuantity: 300, netAmount: 0 },
      { product: 'actions', sku: 'actions_windows', unitType: 'Minutes', grossQuantity: 200, netAmount: 0 },
      { product: 'git_lfs', sku: 'lfs', unitType: 'GigabyteHours', grossQuantity: 9, netAmount: 0 },
    ],
    2000,
    'summary',
  );
  assert.equal(m.used, 700);
  assert.equal(m.left, 1300);
  assert.equal(m.raw.windows, 200);
});

t('dates and token expiry header', () => {
  assert.equal(fmtDate('2026-11-05T12:00:00'), '05/11/2026');
  assert.match(fmtDateTime(new Date(2026, 10, 5, 21, 7)), /^05\/11\/2026 21:07$/);
  assert.equal(parseDayInput('31/12/2026'), '2026-12-31');
  assert.equal(parseDayInput('31/02/2026'), null);
  assert.equal(daysUntil('2026-11-10', new Date(2026, 10, 5, 23, 0)), 5);
  assert.equal(parseExpiryHeader('2026-12-01 10:00:00 UTC'), '2026-12-01T10:00:00.000Z');
  assert.equal(parseExpiryHeader('2027-01-02 00:00:00 +0100'), '2027-01-01T23:00:00.000Z');
});

console.log(`offline: ${passed} groups passed`);

// ---------------------------------------------------------------- live (read-only)
if (process.argv.includes('--live')) {
  // HTTP through the gh CLI (its own auth); only GET requests are ever made.
  const ghHttp = async (url, opts = {}) => {
    if ((opts.method || 'GET') !== 'GET') throw new Error('live test is read-only');
    const path = url.replace('https://api.github.com', '');
    const args = ['api', '--include', '--method', 'GET', path];
    for (const [k, v] of Object.entries(opts.headers || {})) if (!/^authorization$/i.test(k)) args.push('-H', `${k}: ${v}`);
    let out;
    try {
      out = execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      out = String(e.stdout || '');
    }
    const cut = out.indexOf('\r\n\r\n') >= 0 ? out.indexOf('\r\n\r\n') : out.indexOf('\n\n');
    const head = out.slice(0, cut);
    const text = out.slice(cut).replace(/^\s+/, '');
    const lines = head.split(/\r?\n/);
    const status = Number(/\s(\d{3})/.exec(lines[0] || '')?.[1] || 0);
    const headers = {};
    for (const l of lines.slice(1)) {
      const i = l.indexOf(':');
      if (i > 0) headers[l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim();
    }
    return { status, ok: status >= 200 && status < 300, headers, text };
  };
  const gh = new GitHub(ghHttp, 'via-gh-cli');
  const repos = (process.env.HANGAR_TEST_REPOS || 'bmonte777/variousapps,bmonte777/Mytravels,bmonte777/rumo,bmonte777/alarmclock,bmonte777/bet-predictor,bmonte777/tether_app').split(',');
  console.log(`\nlive: ${repos.length} repos (read-only)\n`);
  const all = [];
  for (const full of repos) {
    const r = JSON.parse((await ghHttp(`https://api.github.com/repos/${full}`)).text);
    if (!r.full_name) {
      console.log(`  ${full}: not reachable from here`);
      continue;
    }
    const apps = await discoverRepo(gh, r);
    all.push(...apps);
  }
  const row = (a) => {
    const and = a.android ? `${a.android.name} v=${a.android.version ?? '-'} b=${a.android.build ?? '-'} ${a.android.updatedAt.slice(0, 16)}` : '—';
    const win = a.windows ? `${a.windows.name} v=${a.windows.version ?? '-'} b=${a.windows.build ?? '-'}` : '—';
    return `• ${a.name}  [${a.id}]  ${a.private ? 'private' : 'public'}\n    android id ${a.androidId ?? '?'} · windows "${a.winName ?? '?'}" · template ${a.versionTemplate ?? '-'} · icon ${a.iconPath ?? '-'}\n    APK  ${and}\n    WIN  ${win}\n    workflow ${a.workflowPath ?? '?'} · last run #${a.lastRun?.number ?? '-'} ${a.lastRun?.state ?? '-'}`;
  };
  for (const a of all) console.log(row(a));

  // Version comparison: pretend the installed copy is one build behind, and current.
  console.log('\nversion comparison (simulated installs):');
  for (const a of all.filter((x) => x.android?.build)) {
    const b = a.android.build;
    const behind = verdictAndroid(a, { installed: true, versionName: a.versionTemplate ? a.versionTemplate.replace('{run}', b - 1) : '1.0', versionCode: b - 1 });
    const same = verdictAndroid(a, { installed: true, versionName: a.android.version || '1.0', versionCode: b });
    console.log(`  ${a.name.padEnd(16)} installed ${String(b - 1).padStart(3)} → ${behind.state.padEnd(7)} | installed ${String(b).padStart(3)} → ${same.state}  (by ${behind.how})`);
    assert.equal(behind.state, 'update');
    assert.equal(same.state, 'current');
  }

  // Changelog for a few apps since "two builds ago".
  console.log('\nchangelog since two builds ago:');
  for (const a of all.filter((x) => x.android?.build && x.workflowId).slice(0, 5)) {
    const cl = await changelog(gh, a, a.android, a.android.build - 2, null, 15);
    console.log(`  ${a.name} (${cl.basis}, since ${cl.since ?? '—'}): ${cl.entries.length} commit(s)`);
    for (const e of cl.entries.slice(0, 4)) console.log(`     ${e.short} ${e.built ? ' ' : '*'} ${e.title.slice(0, 90)}`);
  }
  const { fetchIcon } = await import('../src/lib/core/icons.ts');
  console.log('\nicons:');
  for (const a of all) {
    const d = a.iconPath ? await fetchIcon(gh, a.repo, a.defaultBranch, a.iconPath) : null;
    console.log(`  ${a.name.padEnd(16)} ${d ? d.slice(0, 30) + '… ' + d.length + ' chars' : 'none'}`);
    if (d && process.env.HANGAR_ICON_DIR) (await import('node:fs')).writeFileSync(`${process.env.HANGAR_ICON_DIR}/${a.name.replace(/\W/g, '_')}.txt`, d);
  }
  console.log(`\nlive: ${all.length} apps found, ${gh.calls} API calls`);
}
