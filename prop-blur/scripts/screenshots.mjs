// Render the review set from the production build. Uses the Chrome/Edge already on the
// machine through playwright-core; no browser download. CI runs this on ubuntu-latest.
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const shots = join(root, 'docs', 'screenshots');
const design = join(root, 'docs', 'design');
const port = 4183;
const base = `http://127.0.0.1:${port}`;
const themes = [
  ['dial', 'Prop Dial'],
  ['poster', 'Airshow'],
  ['manual', 'Pilot’s Notes'],
  ['gauge', 'Radium Gauge'],
  ['rivet', 'Rivet'],
];
const modes = ['day', 'night'];

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
};

function chromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  return candidates.find((c) => existsSync(c));
}

async function startServer() {
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url || '/', base);
      let file = normalize(join(dist, decodeURIComponent(url.pathname)));
      if (!file.startsWith(dist)) {
        response.writeHead(403).end();
        return;
      }
      if ((await stat(file).catch(() => null))?.isDirectory()) file = join(file, 'index.html');
      const data = await readFile(file);
      response.writeHead(200, {
        'content-type': mime[extname(file)] || 'application/octet-stream',
        'cache-control': 'no-store',
      });
      response.end(data);
    } catch {
      try {
        const data = await readFile(join(dist, 'index.html'));
        response.writeHead(200, { 'content-type': mime['.html'] });
        response.end(data);
      } catch {
        response.writeHead(404).end('Not found');
      }
    }
  });
  await new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', ok);
  });
  return server;
}

function watch(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.stack || e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  return errors;
}

async function settle(page, label, errors) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  const info = await page.evaluate(() => ({
    appHtml: document.getElementById('app')?.innerHTML.slice(0, 160) || '',
    theme: document.documentElement.dataset.theme || '',
    mode: document.documentElement.dataset.mode || '',
    bg: getComputedStyle(document.body).backgroundColor,
  }));
  console.log(`[${label}]`, JSON.stringify(info));
  if (errors.length) console.log(`[${label} errors]`, errors.join('\n'));
  if (!info.appHtml) throw new Error(`[${label}] app did not mount. ${errors.join(' | ')}`);
}

async function main() {
  if (!existsSync(join(dist, 'index.html'))) throw new Error('dist/index.html is missing — run pnpm build first.');
  const browserPath = chromePath();
  if (!browserPath) throw new Error('Chrome or Edge not found. Set CHROME_PATH.');
  await mkdir(shots, { recursive: true });
  await mkdir(design, { recursive: true });
  const server = await startServer();
  const browser = await chromium.launch({
    executablePath: browserPath,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars', '--force-color-profile=srgb'],
  });

  try {
    for (const [theme] of themes) {
      for (const mode of modes) {
        const context = await browser.newContext({
          viewport: { width: 1440, height: 1500 },
          deviceScaleFactor: 1,
          reducedMotion: 'reduce',
          colorScheme: mode === 'night' ? 'dark' : 'light',
        });
        const page = await context.newPage();
        const errors = watch(page);
        await page.goto(`${base}/?view=calc&theme=${theme}&mode=${mode}&shot=1`, { waitUntil: 'networkidle' });
        await settle(page, `${theme}-${mode}`, errors);
        await page.screenshot({
          path: join(shots, `${theme}-${mode}.png`),
          animations: 'disabled',
        });
        await context.close();
        console.log(`captured ${theme} ${mode}`);
      }

      // Phone layout: one column, result first, controls below, 44px targets.
      const context = await browser.newContext({
        viewport: { width: 430, height: 932 },
        deviceScaleFactor: 1,
        reducedMotion: 'reduce',
        colorScheme: 'light',
        isMobile: true,
        hasTouch: true,
      });
      const page = await context.newPage();
      const errors = watch(page);
      await page.goto(`${base}/?view=calc&theme=${theme}&mode=day&shot=1`, { waitUntil: 'networkidle' });
      await settle(page, `phone-${theme}`, errors);
      await page.screenshot({ path: join(shots, `phone-${theme}-day.png`), animations: 'disabled' });
      await context.close();
      console.log(`captured phone ${theme}`);
    }

    // Settings and How it works, plus one bright-sun check.
    for (const [name, query] of [
      ['settings-dial-day', 'view=settings&theme=dial&mode=day&shot=1'],
      ['how-dial-day', 'view=how&theme=dial&mode=day&shot=1'],
      ['dial-day-sun', 'view=calc&theme=dial&mode=day&sun=1&shot=1'],
    ]) {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 1500 },
        deviceScaleFactor: 1,
        reducedMotion: 'reduce',
        colorScheme: 'light',
      });
      const page = await context.newPage();
      const errors = watch(page);
      await page.goto(`${base}/?${query}`, { waitUntil: 'networkidle' });
      await settle(page, name, errors);
      await page.screenshot({ path: join(shots, `${name}.png`), animations: 'disabled' });
      await context.close();
      console.log(`captured ${name}`);
    }

    // Design boards: one image per direction, plus the full gallery.
    const context = await browser.newContext({
      viewport: { width: 1600, height: 1000 },
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    const errors = watch(page);
    await page.goto(`${base}/?view=design&shot=1`, { waitUntil: 'networkidle' });
    await settle(page, 'design', errors);
    for (const [theme] of themes) {
      const board = page.locator(`#board-${theme}`);
      await board.screenshot({ path: join(design, `${theme}-directions.png`), animations: 'disabled' });
      console.log(`captured design ${theme}`);
    }
    await page.screenshot({ path: join(design, 'directions-all.png'), fullPage: true, animations: 'disabled' });
    await context.close();
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
