// Renders every theme (Day and Night, desktop and phone) from the production build and
// runs the audio checks: every style is rendered off-line and measured, then real playback
// is started and the analyser must hear music. Uses the Chrome/Edge already on the machine.
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const shots = join(root, 'docs', 'screenshots');
const port = 4187;
const base = `http://127.0.0.1:${port}`;
const themes = ['outrun', 'modular', 'console', 'phosphor', 'aurora'];
const styles = ['synthwave', 'ambient', 'techno', 'chiptune'];
const audioOnly = process.argv.includes('--audio');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff' };

function chromePath() {
  return [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean).find((c) => existsSync(c));
}

async function serve() {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', base);
      let file = normalize(join(dist, decodeURIComponent(url.pathname)));
      if (!file.startsWith(dist)) return res.writeHead(403).end();
      if ((await stat(file).catch(() => null))?.isDirectory()) file = join(file, 'index.html');
      const data = await readFile(file);
      res.writeHead(200, { 'content-type': mime[extname(file)] || 'application/octet-stream' });
      res.end(data);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((ok) => server.listen(port, '127.0.0.1', ok));
  return server;
}

function watch(page, errors) {
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
}

async function main() {
  if (!existsSync(join(dist, 'index.html'))) throw new Error('Run npm run build first.');
  const exe = chromePath();
  if (!exe) throw new Error('Chrome or Edge not found. Set CHROME_PATH.');
  await mkdir(shots, { recursive: true });
  const server = await serve();
  const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars'] });
  const errors = [];
  let failed = false;
  try {
    // ---- audio: off-line render of every style
    const page = await browser.newPage();
    watch(page, errors);
    await page.goto(`${base}/?test=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => !!window.__pulsarRender && !!window.__pulsar);
    for (const style of styles) {
      for (const [seed, startBar] of [[11, 0], [2024, 24], [777, 48]]) {
        for (const energy of [0.15, 0.6, 1]) {
          const st = await page.evaluate(([s, seed, b, e]) => window.__pulsarRender(s, seed, 8, { energy: e }, b), [style, seed, startBar, energy]);
          const bad = st.nans > 0 || st.peak >= 0.999 || st.rms < 0.01 || st.silentRatio > 0.5;
          if (bad) failed = true;
          console.log(`${bad ? '✗' : '✓'} ${style.padEnd(9)} seed ${String(seed).padEnd(5)} bar ${String(startBar).padEnd(3)} energy ${energy}: peak ${st.peak.toFixed(3)} rms ${st.rms.toFixed(3)} silent ${(st.silentRatio * 100).toFixed(0)}% nan ${st.nans} (${st.seconds.toFixed(1)} s in ${st.ms.toFixed(0)} ms)`);
        }
      }
    }
    // ---- live playback: the analyser must hear music after pressing Play
    await page.click('button.play');
    await page.waitForTimeout(3000);
    const live = await page.evaluate(() => {
      const p = window.__pulsar;
      const a = p.analyser;
      const d = new Float32Array(a.fftSize);
      a.getFloatTimeDomainData(d);
      let s = 0;
      for (const x of d) s += x * x;
      return { playing: p.playing, rms: Math.sqrt(s / d.length), bar: p.bar, step: p.step, section: p.section };
    });
    console.log(`${live.playing && live.rms > 0.005 ? '✓' : '✗'} live playback: ${JSON.stringify(live)}`);
    if (!(live.playing && live.rms > 0.005)) failed = true;
    // new track + style switch + record a couple of seconds
    await page.click('.styles button:nth-child(3)');
    await page.waitForTimeout(1500);
    const sw = await page.evaluate(() => ({ style: window.__pulsar.song.styleId, playing: window.__pulsar.playing }));
    console.log(`${sw.style === 'techno' && sw.playing ? '✓' : '✗'} style switch: ${JSON.stringify(sw)}`);
    if (!(sw.style === 'techno' && sw.playing)) failed = true;
    const dl = page.waitForEvent('download', { timeout: 15000 }).catch(() => null);
    await page.click('.t-btn.rec');
    await page.waitForTimeout(2500);
    await page.click('.t-btn.rec');
    const download = await dl;
    const recOk = !!download && /\.mp3$/.test(download.suggestedFilename());
    let size = 0;
    if (download) size = (await stat(await download.path())).size;
    console.log(`${recOk && size > 20000 ? '✓' : '✗'} recording: ${download?.suggestedFilename()} ${size} bytes`);
    if (!(recOk && size > 20000)) failed = true;
    await page.close();

    if (!audioOnly) {
      for (const theme of themes) {
        for (const mode of ['day', 'night']) {
          for (const [label, vp] of [['desktop', { width: 1440, height: 1000 }], ['phone', { width: 412, height: 915 }]]) {
            const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: label === 'phone' ? 2 : 1, isMobile: label === 'phone', hasTouch: label === 'phone' });
            const p = await ctx.newPage();
            watch(p, errors);
            await p.goto(`${base}/?test=1&theme=${theme}&mode=${mode}&seed=2024&style=synthwave`, { waitUntil: 'networkidle' });
            await p.evaluate(() => document.fonts.ready);
            await p.click('button.play');
            await p.waitForTimeout(2600);
            await p.screenshot({ path: join(shots, `${theme}-${mode}-${label}.png`), fullPage: label === 'phone' });
            await ctx.close();
            console.log(`captured ${theme} ${mode} ${label}`);
          }
        }
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
  if (errors.length) {
    console.log('Page errors:\n' + [...new Set(errors)].join('\n'));
    failed = true;
  }
  if (failed) process.exit(1);
  console.log('All checks passed.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
