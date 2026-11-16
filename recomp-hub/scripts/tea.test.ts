// Tea module tests (run in CI before every build). Steep's own code (tea/web/index.html + app.js +
// teas.json, the standalone app's files in this repo) runs here in jsdom, side by side with the hub:
//  1. The 94 teas are Steep's file, and every number the hub shows (leaf in grams and teaspoons for
//     each of the 6 cup sizes, water, temperature, steep time, infusions) is what Steep shows.
//  2. Search, the type chips, favourites and the four sorts give the same list, in the same order.
//  3. The timer maths is Steep's: random sessions (start, pause, ±15 s, reset, next infusion,
//     running out) show the same clock, labels and buttons as Steep at every step.
//  4. Steep's saved "steep" data loads and round-trips byte for byte; what the hub writes, Steep
//     reads (favourites, cup, sort), and the hub's extra "filter" doesn't disturb it.
//  5. Steep's five themes: colours unchanged from app.css, fonts bundled, readable.
//  6. English and Portuguese: every tea (name, aka, origin, type, how to brew, benefits), every
//     screen phrase; nothing left in English, nothing left over.
//  7. Today's Tea card and Plan v7's tea table: caffeine-free after the cut-off, the plan's craving
//     teas after dinner and at night, links to the matching teas.
//  8. The timer's alerts: Android notification id of its own, the Windows native timer and tray,
//     the workflow runs when tea/web changes.

import { ID as NOTICE_ID } from '../src/lib/notices.ts';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import * as tt from '../src/modules/tea/lib/teas.ts';
import * as T from '../src/modules/tea/lib/timer.ts';
import { DEF, loadSteep, steepString, skinTheme, themeSkin } from '../src/modules/tea/lib/steepdata.ts';
import { SKINS, STEEP_ACCENTS } from '../src/modules/tea/lib/skins.ts';
import { CALM_TEAS, CRAVING_TEAS, fitsCaffeine, GREEN_TEAS, NIGHT_TEAS, PLAN_TEAS, suggest, whyNow, type Moment } from '../src/modules/tea/lib/suggest.ts';
import { linkPlanTeas, teaLink } from '../src/modules/tea/lib/planlinks.ts';
import { PT_CATEGORIES, PT_DOSE, PT_ORIGINS, PT_TEA, PT_TEAS } from '../src/i18n/pt-tea.ts';
import { PT_PHRASES } from '../src/i18n/pt-phrases.ts';
import { PT_RECOMP } from '../src/i18n/pt-recomp.ts';
import { contrast, GROUPS, solid, THEMES } from '../src/lib/themes.ts';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const repo = join(root, '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const readRepo = (p: string) => readFileSync(join(repo, p), 'utf8');

let passed = 0;
const failures: string[] = [];
async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (e) {
    failures.push(name);
    console.log(`  FAIL ${name}\n       ${((e as Error).stack || String(e)).split('\n').slice(0, 6).join('\n       ')}`);
  }
}

// ---------------------------------------------------------------- Steep in jsdom
const STEEP_JSON = readRepo('tea/web/teas.json');
const STEEP_DATA = JSON.parse(STEEP_JSON);
const STEEP_HTML = readRepo('tea/web/index.html').replace(/<script[^>]*src="[^"]*"[^>]*><\/script>/g, '');
const STEEP_APP = readRepo('tea/web/app.js');

interface Steep {
  w: Window & typeof globalThis;
  d: Document;
  now: { t: number };
  $: (s: string) => HTMLElement;
  click: (s: string | Element) => void;
  storage: () => string | null;
}

/** Steep's page with its own app.js, teas.json and (optionally) saved data. */
function steep(saved: string | null = null): Steep {
  const now = { t: Date.UTC(2026, 10, 16, 15, 0, 0) };
  const dom = new JSDOM(STEEP_HTML, {
    runScripts: 'outside-only',
    url: 'http://localhost/',
    pretendToBeVisual: true,
  });
  const w = dom.window as unknown as Window & typeof globalThis;
  w.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as unknown as typeof w.matchMedia;
  if (saved != null) w.localStorage.setItem('steep', saved);
  (w.Date as unknown as { now: () => number }).now = () => now.t;
  (w as unknown as { eval: (s: string) => void }).eval(`window.TEA_DATA=${STEEP_JSON};window.STEEP_VERSION="test";`);
  (w as unknown as { eval: (s: string) => void }).eval(STEEP_APP);
  const d = w.document;
  const $ = (s: string) => d.querySelector(s) as HTMLElement;
  const click = (s: string | Element) => (typeof s === 'string' ? $(s) : (s as HTMLElement)).dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  return { w, d, now, $, click, storage: () => w.localStorage.getItem('steep') };
}
const openTea = (s: Steep, id: string) => s.click(s.d.querySelector(`#list .item[data-id="${id}"]`)!);
const closeSheet = (s: Steep) => s.d.dispatchEvent(new s.w.KeyboardEvent('keydown', { key: 'Escape' }));
const setCup = (s: Steep, cup: number) => s.click(s.d.querySelector(`#cupSeg button[data-cup="${cup}"]`)!);
const listIds = (s: Steep) => [...s.d.querySelectorAll('#list .item')].map((b) => (b as HTMLElement).dataset.id!);
const steepTick = (s: Steep) => {
  // app.js catches up on visibilitychange (as when the app comes back to the front)
  s.d.dispatchEvent(new s.w.Event('visibilitychange'));
};

// ================================================================ 1. data and numbers
console.log('Steep’s teas and their numbers');
await test('The 94 teas are Steep’s own file, in its 7 categories', () => {
  assert.equal(tt.TEAS.length, 94);
  assert.deepEqual(tt.TEAS, STEEP_DATA.teas);
  assert.deepEqual(tt.CATS, STEEP_DATA.categories);
  assert.equal(tt.CATS.length, 7);
  assert.ok(read('src/modules/tea/lib/teas.ts').includes("from '../../../../../tea/web/teas.json'"), 'the module reads tea/web/teas.json itself');
});
await test('The constants are app.js’s (cup sizes, re-steep steps, dose hints)', () => {
  const grab = (name: string) => (STEEP_APP.match(new RegExp(`const ${name} = ([^;]+);`)) || [])[1];
  assert.deepEqual(tt.CUPS, JSON.parse(grab('CUPS')));
  assert.deepEqual(tt.RESTEEP_ADD, JSON.parse(grab('RESTEEP_ADD').replace(/(\w+):/g, '"$1":').replace(/""/g, '"')));
  assert.deepEqual(tt.DOSE_HINT, JSON.parse(grab('DOSE_HINT').replace(/(\w+):/g, '"$1":')));
});

const S1 = steep();
await test('Every tea, every cup size: leaf (g and tsp), water, temperature, steep and infusions match Steep’s screen', () => {
  let checked = 0;
  for (const cup of tt.CUPS) {
    setCup(S1, cup);
    for (const t of tt.TEAS) {
      openTea(S1, t.id);
      const stats = [...S1.d.querySelectorAll('#viewDetail .stat')].map((st) => ({ b: st.querySelector('b')!.textContent!, small: st.querySelector('small')!.textContent!.replace(/\u00a0/g, '') }));
      assert.equal(stats[0].b, tt.fmtG(tt.grams(t, cup)), `${t.id} ${cup} grams`);
      assert.equal(stats[0].small, tt.tsp(t, cup), `${t.id} ${cup} tsp`);
      assert.equal(stats[1].b, `${tt.cupFor(t, cup)} ml`, `${t.id} ${cup} water`);
      assert.equal(stats[1].small, t.cupMl !== 250 ? 'bowl' : '1 cup');
      assert.equal(stats[2].b, `${tt.tempRange(t.tempC)}C`, `${t.id} temp`);
      assert.equal(stats[2].small, t.tempC[1] >= 100 ? 'full boil' : 'below boiling');
      assert.equal(stats[3].b, tt.timeRange(t.steepSec), `${t.id} steep`);
      const more = t.resteeps ? (t.resteeps === 1 ? '1 more infusion' : `${t.resteeps} more infusions`) : 'single infusion';
      assert.equal(stats[3].small, more);
      assert.equal(S1.$('#clock').textContent, tt.mmss(tt.defaultSteep(t)), `${t.id} default steep`);
      const win = S1.$('#viewDetail .thermo .win').getAttribute('style')!;
      const th = tt.thermo(t);
      assert.equal(win, `left:${th.left}%;width:${th.width}%`, `${t.id} temperature bar`);
      assert.equal(S1.$('#viewDetail .seal').textContent, tt.sealText(t), `${t.id} seal`);
      assert.equal(S1.$('#viewDetail .aka').textContent, tt.akaLine(t, 'en'), `${t.id} aka line`);
      closeSheet(S1);
      checked++;
    }
  }
  assert.equal(checked, 94 * 6);
});
await test('The list rows show what Steep’s rows show (origin · leaf · steep, temperature)', () => {
  for (const cup of [150, 250, 500]) {
    setCup(S1, cup);
    for (const t of tt.TEAS) {
      const row = S1.d.querySelector(`#list .item[data-id="${t.id}"]`)!;
      assert.equal(row.querySelector('.mt')!.textContent, `${t.origin} · ${tt.fmtG(tt.grams(t, cup))} · ${tt.timeRange(t.steepSec)}`);
      assert.equal(row.querySelector('.temp')!.textContent, `${tt.tempRange(t.tempC)}C`);
    }
    assert.equal(S1.$('#countLine').textContent, `94 teas · ${cup} ml cup`);
  }
  setCup(S1, 250);
});

// ================================================================ 2. list
console.log('Search, type chips, favourites and sorting');
await test('Every type chip × every sort × searches gives Steep’s list, in Steep’s order', () => {
  const sorts = ['type', 'name', 'temp', 'time'];
  const queries = ['', 'japan', 'caffeine', 'mint', 'digest', 'CHINA', 'zzz'];
  const sel = S1.$('#sort') as HTMLSelectElement;
  const q = S1.$('#q') as HTMLInputElement;
  let combos = 0;
  for (const chip of ['All', ...tt.CATS]) {
    S1.click(S1.d.querySelector(`#chips .chip[data-cat="${chip}"]`)!);
    for (const sort of sorts) {
      sel.value = sort;
      sel.dispatchEvent(new S1.w.Event('change'));
      for (const query of queries) {
        q.value = query;
        q.dispatchEvent(new S1.w.Event('input'));
        const mine = tt.visible({ filter: chip, query: query.trim().toLowerCase(), sort, favs: [] }).map((t) => t.id);
        assert.deepEqual(mine, listIds(S1), `${chip} / ${sort} / "${query}"`);
        const groups = [...S1.d.querySelectorAll('#list .group')].length;
        assert.equal(groups > 0, tt.showGroups({ filter: chip, query: query.trim().toLowerCase(), sort }), `${chip} / ${sort} / "${query}" groups`);
        combos++;
      }
    }
  }
  q.value = '';
  q.dispatchEvent(new S1.w.Event('input'));
  S1.click(S1.d.querySelector('#chips .chip[data-cat="All"]')!);
  assert.equal(combos, 8 * 4 * 7);
});
await test('Favourites: the ★ chip appears with its count, lists them like Steep, and goes away when empty', () => {
  const S = steep();
  const favs = ['hibiscus', 'sencha', 'tieguanyin', 'nettle'];
  for (const id of favs) {
    openTea(S, id);
    S.click('#favBtn');
    closeSheet(S);
  }
  const chipsSteep = [...S.d.querySelectorAll('#chips .chip')].map((c) => [(c as HTMLElement).dataset.cat, Number(c.querySelector('.n')!.textContent)]);
  assert.deepEqual(chipsSteep, tt.chips(favs).map((c) => [c.id, c.n]));
  S.click(S.d.querySelector(`#chips .chip[data-cat="${tt.FAV_CHIP}"]`)!);
  for (const sort of ['type', 'name', 'temp', 'time']) {
    const sel = S.$('#sort') as HTMLSelectElement;
    sel.value = sort;
    sel.dispatchEvent(new S.w.Event('change'));
    assert.deepEqual(tt.visible({ filter: tt.FAV_CHIP, query: '', sort, favs }).map((t) => t.id), listIds(S), sort);
  }
  assert.deepEqual(JSON.parse(S.storage()!).favs, favs, 'Steep keeps them in the order they were added');
  assert.deepEqual(tt.chips([]).map((c) => c.id), ['All', ...tt.CATS]);
  assert.deepEqual(tt.visible({ filter: tt.FAV_CHIP, query: '', sort: 'type', favs: [] }).length, 94, 'no favourites → All');
});

// ================================================================ 3. timer
console.log('The timer is Steep’s');
function hubScreen(s: T.TimerState) {
  const [k, v] = T.startLabel(s);
  return { clock: T.clockText(s), inf: `Infusion ${s.inf} of ${s.max}`, state: T.stateLabel(s), start: v ? k.replace('{0}', v) : k, next: !T.canNext(s) };
}
function steepScreen(S: Steep) {
  return { clock: S.$('#clock').textContent, inf: S.$('#infLabel').textContent, state: S.$('#stateLabel').textContent, start: S.$('#startBtn').textContent, next: (S.$('#nextBtn') as HTMLButtonElement).disabled };
}
function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}
await test('Random brewing sessions (start, pause, ±15 s, reset, next infusion, running out) show what Steep shows, step by step', () => {
  const S = steep();
  const r = rng(7);
  let steps = 0;
  for (let n = 0; n < 60; n++) {
    const t = tt.TEAS[Math.floor(r() * tt.TEAS.length)];
    openTea(S, t.id);
    let h = T.newTimer(t);
    assert.deepEqual(hubScreen(h), steepScreen(S), `${t.id} fresh`);
    for (let k = 0; k < 25; k++) {
      const a = Math.floor(r() * 8);
      if (a === 0) {
        S.click('#startBtn');
        h = h.running ? T.pause(h, S.now.t) : T.start(h, S.now.t);
      } else if (a === 1) {
        S.click('#plus');
        h = T.adjust(h, 15);
      } else if (a === 2) {
        S.click('#minus');
        h = T.adjust(h, -15);
      } else if (a === 3) {
        S.click('#resetBtn');
        h = T.setInfusion(h, h.inf);
      } else if (a === 4) {
        if (!(S.$('#nextBtn') as HTMLButtonElement).disabled) {
          S.click('#nextBtn');
          h = T.setInfusion(h, Math.min(h.inf + 1, h.max));
        }
      } else {
        // time passes (sometimes past the end)
        S.now.t += Math.floor(r() * (a === 7 ? 900 : 60)) * 1000 + Math.floor(r() * 1000);
        steepTick(S);
        if (h.running) h = T.tick(h, S.now.t);
      }
      assert.deepEqual(hubScreen(h), steepScreen(S), `${t.id} step ${k} (action ${a})`);
      assert.equal(S.$('#timer').classList.contains('done'), h.done, `${t.id} step ${k} done`);
      steps++;
    }
    closeSheet(S);
  }
  assert.ok(steps >= 1500);
});
await test('Each infusion is longer by Steep’s step for the type; never under 5 s', () => {
  for (const t of tt.TEAS) {
    let h = T.newTimer(t);
    for (let n = 1; n <= h.max; n++) {
      h = T.setInfusion(h, n);
      assert.equal(h.total, tt.defaultSteep(t) + (n - 1) * (tt.RESTEEP_ADD[t.category] || 30));
    }
    let x = T.newTimer(t);
    for (let i = 0; i < 100; i++) x = T.adjust(x, -15);
    assert.equal(x.total, 5);
  }
});

// ================================================================ 4. saved data
console.log('Steep’s saved data');
await test('Data Steep saved loads and round-trips byte for byte', () => {
  const S = steep();
  setCup(S, 350);
  openTea(S, 'gyokuro');
  S.click('#favBtn');
  closeSheet(S);
  (S.$('#optSound') as HTMLInputElement).checked = false;
  S.$('#optSound').dispatchEvent(new S.w.Event('change'));
  const sel = S.$('#sort') as HTMLSelectElement;
  sel.value = 'temp';
  sel.dispatchEvent(new S.w.Event('change'));
  S.click(S.d.querySelector('#skins .skin[data-skin="C"]')!);
  S.click(S.d.querySelector('#modeSeg button[data-mode="dark"]')!);
  const saved = S.storage()!;
  const s = loadSteep(saved);
  assert.equal(steepString(s), saved);
  assert.deepEqual(Object.keys(JSON.parse(saved)), ['skin', 'mode', 'cup', 'sound', 'notify', 'awake', 'sort', 'favs']);
  assert.equal(s.cup, 350);
  assert.deepEqual(s.favs, ['gyokuro']);
  assert.equal(s.sound, false);
  assert.equal(s.sort, 'temp');
  assert.equal(s.skin, 'C');
  assert.equal(s.mode, 'dark');
  // older or partial data, extra keys, broken JSON: same as app.js
  assert.equal(steepString(loadSteep('{"cup":200,"zzz":1}')), JSON.stringify({ ...DEF, cup: 200, zzz: 1 }));
  assert.deepEqual(loadSteep('not json'), DEF);
  assert.deepEqual(loadSteep(null), DEF);
});
await test('What the hub writes, Steep reads: favourites, cup, sort — and the hub’s "filter" rides along untouched', () => {
  const s = loadSteep(null);
  s.favs.push('hibiscus', 'rooibos');
  s.cup = 200;
  s.sort = 'name';
  s.filter = 'Herbal';
  const out = steepString(s);
  const S = steep(out);
  const favChip = S.d.querySelector(`#chips .chip[data-cat="${tt.FAV_CHIP}"]`)!;
  assert.equal(favChip.querySelector('.n')!.textContent, '2');
  assert.equal((S.$('#sort') as HTMLSelectElement).value, 'name');
  assert.equal(S.$('#countLine').textContent, '94 teas · 200 ml cup');
  assert.ok(S.d.querySelector('#list .item[data-id="hibiscus"] .fav-dot'));
  openTea(S, 'sencha');
  S.click('#favBtn');
  const back = JSON.parse(S.storage()!);
  assert.equal(back.filter, 'Herbal', 'Steep keeps the extra key');
  assert.deepEqual(back.favs, ['hibiscus', 'rooibos', 'sencha']);
  assert.equal(steepString(loadSteep(S.storage())), S.storage());
});
await test('Nothing is written until something changes; no sync and no Gist files', () => {
  const src = read('src/modules/tea/lib/store.svelte.ts');
  const calls = [...src.matchAll(/this\.save\(\)/g)].length;
  assert.equal(calls, 2, 'save only from patch() and toggleFav()');
  assert.ok(!/\$effect\(\(\) => \{\s*tea\.save/.test(src));
  for (const f of walk(join(root, 'src/modules/tea'))) assert.ok(!/gist|github|syncrun/i.test(readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '')), `${f} touches sync`);
  assert.equal(skinTheme('C'), 'st-c');
  assert.equal(themeSkin('st-e'), 'E');
  assert.equal(themeSkin('circadian'), null);
});

// ================================================================ 5. themes
console.log('Steep’s themes');
const CSS = readRepo('tea/web/app.css');
function block(sel: string): Record<string, string> {
  const i = sel === 'body' ? CSS.indexOf('body{\n  --bg:') : CSS.indexOf(sel + '{');
  assert.ok(i >= 0, `rule ${sel}`);
  const body = CSS.slice(i + sel.length + 1, CSS.indexOf('}', i));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):([^;]+)/g)].map((m) => [m[1], m[2].trim()]));
}
await test('The five skins’ Day and Night colours are app.css’s, unchanged', () => {
  const keys = ['bg', 'fg', 'muted', 'surf', 'line', 'accent', 'on'] as const;
  for (const k of SKINS) {
    const base = k.id === 'A' ? block('body') : block(`body[data-skin="${k.id}"]`);
    const other = k.id === 'C' ? block(`:root[data-theme="light"] body[data-skin="C"]`) : block(`:root[data-theme="dark"] body[data-skin="${k.id}"]`);
    const day = k.id === 'C' ? other : base;
    const night = k.id === 'C' ? base : { ...base, ...other };
    for (const key of keys) {
      assert.equal(k.day[key], day[key], `${k.id} day ${key}`);
      assert.equal(k.night[key], night[key], `${k.id} night ${key}`);
    }
    if (k.id === 'A') assert.deepEqual([k.day.seal, k.night.seal], [base.seal, other.seal]);
    assert.equal(k.r, parseInt(base.r ?? '6'), `${k.id} radius`);
  }
  const skinsJs = STEEP_APP.slice(STEEP_APP.indexOf('const SKINS'), STEEP_APP.indexOf('];', STEEP_APP.indexOf('const SKINS')));
  for (const k of SKINS) {
    assert.ok(skinsJs.includes(`id: "${k.id}", name: "${k.name}", note: "${k.note}", sw: ${JSON.stringify(k.sw).replace(/,/g, ', ')}`), `${k.id} name, note and swatches`);
  }
});
await test('“From Steep” has the five themes; every colour in them is one of Steep’s', () => {
  assert.ok(GROUPS.includes('steep'));
  const st = THEMES.filter((t) => t.group === 'steep');
  assert.deepEqual(st.map((t) => t.id), ['st-a', 'st-b', 'st-c', 'st-d', 'st-e']);
  assert.deepEqual(st.map((t) => t.name), SKINS.map((k) => k.name));
  const steepHex = new Set([...(CSS + STEEP_APP).matchAll(/#[0-9a-f]{6}\b/gi)].map((m) => m[0].toLowerCase()));
  for (const a of [STEEP_ACCENTS.day, STEEP_ACCENTS.night]) for (const c of Object.values(a)) assert.ok(steepHex.has(c), `accent ${c}`);
  for (const t of st)
    for (const p of [t.day, t.night]) {
      const hex = [...JSON.stringify(p).matchAll(/#[0-9a-f]{6}\b/gi)].map((m) => m[0].toLowerCase());
      for (const h of hex) assert.ok(steepHex.has(h), `${t.id}: ${h} is not a Steep colour`);
    }
  assert.ok(read('src/lib/settings.svelte.ts').includes("theme: 'circadian'"), 'Circadian stays the default');
  assert.equal(THEMES[0].id, 'circadian');
});
await test('Steep’s themes are readable (text, muted text, buttons) in Day and Night', () => {
  for (const t of THEMES.filter((x) => x.group === 'steep'))
    for (const [mode, p] of [['day', t.day], ['night', t.night]] as const) {
      const surface = solid(p.surface, p.bg);
      assert.ok(contrast(p.text, p.bg) >= 4.5, `${t.id}/${mode} text`);
      assert.ok(contrast(p.text, surface) >= 4.5, `${t.id}/${mode} text on cards`);
      assert.ok(contrast(p.muted, p.bg) >= 3, `${t.id}/${mode} muted ${contrast(p.muted, p.bg).toFixed(2)}`);
      // Steep's own button colours, unchanged: Chashitsu's Day green is 4.4:1, so buttons (bold
      // 15–16 px) are held to WCAG's 3:1 for large text and controls
      assert.ok(contrast(p.onAccent, p.accent) >= 3, `${t.id}/${mode} accent button ${contrast(p.onAccent, p.accent).toFixed(2)}`);
    }
});
await test('Steep’s fonts are bundled (fontsource) and each skin’s touches are drawn', () => {
  const main = read('src/main.ts');
  for (const f of ['@fontsource/shippori-mincho', '@fontsource/zen-kaku-gothic-new', '@fontsource/ibm-plex-sans', '@fontsource/ibm-plex-mono', '@fontsource-variable/bricolage-grotesque', '@fontsource/rozha-one', '@fontsource-variable/karla', '@fontsource-variable/outfit'])
    assert.ok(main.includes(f), f);
  assert.ok(main.includes("./modules/tea/tea.css"));
  const css = read('src/modules/tea/tea.css');
  for (const id of ['a', 'b', 'c', 'd', 'e']) assert.ok(css.includes(`html[data-theme='st-${id}']`), `skin ${id} touches`);
  assert.ok(css.includes('#a8322a') && css.includes('#d9574d'), 'the seal colours');
  assert.ok(/html\[data-theme='st-c'\] \.timer \.ring \{\s*display: grid/.test(css), 'Liquor’s ring timer');
  assert.ok(css.includes("html[data-deco='circadian'] .tea .item"), 'frosted cards in Circadian');
});

// ================================================================ 6. English and Portuguese
console.log('English and Portuguese');
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
const ENGLISH_AKA = ['fukamushi', 'shincha', 'kabusecha', 'hojicha', 'genmaicha', 'kukicha', 'tieguanyin', 'rooibos', 'greenrooibos', 'fruitinfusion', 'turkish'];
await test('Every tea has Portuguese: name, how to brew, benefits — nothing left in English', () => {
  assert.deepEqual(Object.keys(PT_TEAS).sort(), tt.TEAS.map((t) => t.id).sort());
  for (const t of tt.TEAS) {
    const p = PT_TEAS[t.id];
    assert.ok(p.name.trim(), `${t.id} name`);
    assert.ok(p.notes.trim() && p.notes !== t.notes, `${t.id} how to brew`);
    assert.ok(p.benefits.trim() && p.benefits !== t.benefits, `${t.id} benefits`);
    // numbers in the instructions stay the same (5 g, 70 ml, 20–30 s…)
    const nums = (s: string) => (s.match(/\d+(?:[.,]\d+)?/g) || []).map((x) => x.replace(',', '.')).sort().join(' ');
    assert.equal(nums(p.notes), nums(t.notes), `${t.id} numbers in how to brew`);
    assert.equal(nums(p.benefits), nums(t.benefits), `${t.id} numbers in benefits`);
  }
});
await test('English "aka" names have Portuguese; the rest (Chinese, Japanese, proper names) stay', () => {
  for (const t of tt.TEAS) {
    const p = PT_TEAS[t.id];
    if (ENGLISH_AKA.includes(t.id)) assert.ok(p.aka && p.aka !== t.aka, `${t.id} aka`);
    else assert.equal(p.aka, undefined, `${t.id} aka should stay as Steep has it`);
  }
});
await test('Every type, origin and dose hint has Portuguese, and nothing is left over', () => {
  assert.deepEqual(Object.keys(PT_CATEGORIES).sort(), [...tt.CATS].sort());
  const origins = [...new Set(tt.TEAS.map((t) => t.origin))];
  assert.deepEqual(Object.keys(PT_ORIGINS).sort(), origins.sort());
  assert.deepEqual(Object.keys(PT_DOSE).sort(), Object.values(tt.DOSE_HINT).sort());
  assert.equal(tt.tsp(tt.teaById('ginger')!, 250, 'pt'), '4–5 fatias finas');
  assert.equal(tt.tsp(tt.teaById('sencha')!, 350, 'pt'), '≈ 1½ c. chá');
  assert.equal(tt.fmtG(2.5, 'pt'), '2,5 g');
  assert.equal(tt.akaLine(tt.teaById('chamomile')!, 'pt'), 'Infusões', 'no repeated name');
});
const teaFiles = walk(join(root, 'src/modules/tea')).filter((p) => /\.(ts|svelte)$/.test(p));
const ttLiterals = new Set<string>();
for (const f of [...teaFiles, join(root, 'src/ui/SubNav.svelte'), join(root, 'src/modules/recomp/ui/views/SectionView.svelte')]) {
  const src = readFileSync(f, 'utf8');
  if (f.endsWith('SubNav.svelte') || f.endsWith('SectionView.svelte')) {
    // only Tea's part of these files
    for (const m of src.matchAll(/\['(?:list|timer|settings)', '([^']+)', '[\w-]+'\]/g)) ttLiterals.add(m[1]);
    if (src.includes("L('Tea screens')")) ttLiterals.add('Tea screens');
    continue;
  }
  for (const m of src.matchAll(/\bL\(\s*'((?:\\.|[^'\\])*)'/g)) ttLiterals.add(m[1].replace(/\\'/g, "'"));
  for (const m of src.matchAll(/\bL\(\s*"((?:\\.|[^"\\])*)"/g)) ttLiterals.add(m[1]);
}
// labels that reach L() from lists in the code
const ttLists = new Set<string>([
  ...tt.SORTS.map((s) => s[1]),
  ...[...read('src/modules/tea/lib/timer.ts').matchAll(/'((?:Pause|Brew again|Resume|Start · \{0\}|Steeping|Ready to pour|Paused|Ready))'/g)].map((m) => m[1]),
]);
await test('Every Tea screen phrase has Portuguese', () => {
  assert.ok(ttLiterals.size > 60, `only ${ttLiterals.size} phrases found`);
  const missing = [...ttLiterals, ...ttLists].filter((k) => !(k in PT_PHRASES) && !(k in PT_RECOMP) && !(k in PT_TEA));
  assert.deepEqual(missing, []);
});
await test('No Portuguese Tea line is left over', () => {
  const left = Object.keys(PT_TEA).filter((k) => !ttLiterals.has(k) && !ttLists.has(k));
  assert.deepEqual(left, []);
});
await test('Searching in Portuguese finds teas by their Portuguese words (and by Steep’s names)', () => {
  const ids = (q: string) => tt.visible({ filter: 'All', query: q, sort: 'type', favs: [], lang: 'pt' }).map((t) => t.id);
  assert.ok(ids('hortelã').includes('peppermint'));
  assert.ok(ids('sem cafeína').includes('rooibos'));
  assert.ok(ids('japão').includes('sencha'));
  assert.ok(ids('chamomile').includes('chamomile'), 'Steep’s English name still finds it');
  assert.equal(tt.visible({ filter: 'Green', query: '', sort: 'type', favs: [], lang: 'pt' }).length, 23);
  const names = tt.visible({ filter: 'All', query: '', sort: 'name', favs: [], lang: 'pt' }).map((t) => tt.teaName(t, 'pt'));
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b)));
});
await test('The "tea is ready" alert follows the language', () => {
  const brew = read('src/modules/tea/lib/brew.svelte.ts');
  assert.ok(brew.includes("L('{0} is ready', name)") && brew.includes("L('Time to pour.')"));
  assert.ok(/relabel\(\)/.test(brew) && brew.includes('settings.lang'), 'scheduled again when the language changes');
  assert.equal(PT_TEA['{0} is ready'], '{0} está pronto');
});

// ================================================================ 7. Today and Plan v7
console.log('Today’s Tea card and Plan v7');
const at = (h: number, m = 0) => new Date(2026, 10, 16, h, m).getTime();
const moment = (p: Partial<Moment>): Moment => ({ now: at(10), cutoff: at(15), dinner: at(19), bed: at(23), nightShift: false, favs: [], ...p });
await test('Before the caffeine cut-off: the plan’s green tea (caffeinated favourites first)', () => {
  const s = suggest(moment({}));
  assert.equal(s.why, 'day');
  assert.equal(s.ids[0], 'sencha');
  assert.ok(s.ids.every((id) => GREEN_TEAS.includes(id)));
  assert.equal(suggest(moment({ favs: ['assam', 'chamomile'] })).ids[0], 'assam');
});
await test('After the cut-off shown on Today: only caffeine-free teas (caffeine-free favourites first)', () => {
  const s = suggest(moment({ now: at(16), favs: ['assam', 'rooibos'] }));
  assert.equal(s.why, 'late');
  assert.equal(s.ids[0], 'rooibos');
  assert.ok(!s.ids.includes('assam'));
  for (const id of s.ids) assert.ok(tt.caffeineFree(tt.teaById(id)!), id);
  assert.ok(!tt.caffeineFree(tt.teaById('yerbamate')!) && !tt.caffeineFree(tt.teaById('guayusa')!), 'mate and guayusa have caffeine');
});
await test('After dinner and on night breaks: the plan’s craving teas, caffeine-free', () => {
  const ev = suggest(moment({ now: at(20) }));
  assert.equal(ev.why, 'evening');
  assert.deepEqual(ev.ids.slice(0, CRAVING_TEAS.length), CRAVING_TEAS);
  const ni = suggest(moment({ now: at(3), nightShift: true, cutoff: at(2) }));
  assert.equal(ni.why, 'night');
  assert.deepEqual(ni.ids.slice(0, NIGHT_TEAS.length), NIGHT_TEAS);
  for (const s of [ev, ni]) for (const id of s.ids) assert.ok(fitsCaffeine(s.why, id), id);
  for (const id of [...CRAVING_TEAS, ...NIGHT_TEAS, ...CALM_TEAS]) assert.ok(tt.caffeineFree(tt.teaById(id)!), id);
  assert.equal(whyNow(moment({ now: at(21), cutoff: null, dinner: null })), 'evening', 'no roster: the clock decides');
  assert.equal(whyNow(moment({ now: at(15), cutoff: null, dinner: null })), 'late');
  assert.equal(whyNow(moment({ now: at(9), cutoff: null, dinner: null })), 'day');
});
await test('Plan v7’s tea table: the plan’s teas are matched to Steep’s, and the craving teas are the plan’s', () => {
  const html = read('src/modules/recomp/content/en/supps.html');
  const pt = read('src/modules/recomp/content/pt/supps.html');
  for (const p of PLAN_TEAS) {
    assert.ok(html.includes(`<tr><td>${p.en}</td>`), `${p.en} is in the plan`);
    assert.ok(pt.includes(`<tr><td>${p.pt}</td>`), `${p.pt} is in the Portuguese plan`);
    if (p.id) assert.ok(tt.teaById(p.id), p.id);
    if (p.cat) assert.ok(tt.CATS.includes(p.cat), p.cat);
  }
  for (const id of [...CRAVING_TEAS, ...NIGHT_TEAS]) assert.ok(PLAN_TEAS.some((p) => p.id === id), `${id} is a plan tea`);
});
await test('Section 07 links Green tea, Hibiscus and Nettle to the Tea module, in both languages; the plan’s files are untouched', () => {
  for (const lang of ['en', 'pt']) {
    const src = read(`src/modules/recomp/content/${lang}/supps.html`);
    assert.ok(!src.includes('#tea'), 'the plan text itself is unchanged');
    const out = linkPlanTeas(src);
    const links = [...out.matchAll(/href="(#tea[^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(links, ['#tea-cat:Green', '#tea:hibiscus', '#tea:nettle'], lang);
    for (const l of links) {
      const x = teaLink(l)!;
      assert.ok('id' in x ? tt.teaById(x.id) : tt.CATS.includes(x.cat), l);
    }
    assert.equal(out.replace(/<a href="#tea[^"]+" class="tea-link">([^<]+)<\/a>/g, '$1'), src, 'only links added');
  }
  const sv = read('src/modules/recomp/ui/views/SectionView.svelte');
  assert.ok(sv.includes("id === 'supps' ? linkPlanTeas(") && sv.includes('teaLink(href)'));
});
await test('Today shows the Tea card with its one-tap timer', () => {
  const today = read('src/ui/views/Today.svelte');
  assert.ok(today.includes('<TodayTea date={d.active} />'));
  const card = read('src/modules/tea/ui/TodayTea.svelte');
  assert.ok(card.includes('brew.startFor(pick)') && card.includes('sum.caffeine?.start') && card.includes("slot === 'Dinner'"));
});

// ================================================================ 8. alerts and platforms
console.log('Timer alerts on Android and Windows');
await test('Android: the tea notification has an id of its own (not Kettle’s or ShiftClock’s), scheduled with allowWhileIdle', () => {
  const nat = read('src/modules/tea/lib/native.ts');
  // since Phase 7 every id band lives in src/lib/notices.ts (scripts/release.test.ts proves none collide)
  assert.ok(nat.includes('TEA_NOTE_ID = ID.tea'));
  const id = NOTICE_ID.tea;
  assert.ok(read('src/modules/kettle/lib/notify.ts').includes('const BASE = ID.workout.base'));
  const base = NOTICE_ID.workout.base;
  const range = NOTICE_ID.workout.range;
  assert.ok(id < base || id > base + range + 1, 'outside Kettle’s reminders');
  assert.ok(id !== 7, 'not Steep’s own id (7), though they are separate apps anyway');
  assert.ok(nat.includes('allowWhileIdle: true'));
  assert.ok(nat.includes('keepAwake('), 'keep-awake through the hub');
});
await test('Windows: a native timer rings with the window closed to the tray, and the tray says when the tea is ready', () => {
  const rs = read('src-tauri/src/lib.rs');
  for (const c of ['tea_timer_set', 'tea_timer_cancel', 'set_tray_tooltip']) {
    assert.ok(rs.includes(`fn ${c}(`), c);
    assert.ok(new RegExp(`generate_handler!\\[[^\\]]*\\b${c}\\b`).test(rs), `${c} registered`);
  }
  assert.ok(rs.includes('api.prevent_close()') && rs.includes('window.hide()'), 'closing keeps it in the tray');
  assert.ok(rs.includes('NotificationExt'));
  const nat = read('src/modules/tea/lib/native.ts');
  assert.ok(nat.includes("invoke('tea_timer_set', { atMs"));
});
await test('The hub workflow runs when Steep’s tea/web changes, fetches the photos, and keeps uploads short-lived', () => {
  const wf = readRepo('.github/workflows/recomp-hub.yml');
  assert.ok(wf.includes('"tea/web/**"'));
  assert.ok(/npm run photos/.test(wf), 'photos fetched before the build');
  for (const m of wf.matchAll(/uses: actions\/upload-artifact[\s\S]*?(?=\n\s*- (?:name|uses)|\n\s{2}\w|$)/g)) assert.ok(/retention-days: 1\b/.test(m[0]), 'retention-days: 1');
  const pkg = JSON.parse(read('package.json'));
  assert.ok(pkg.scripts.test.includes('scripts/tea.test.ts'));
});

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
