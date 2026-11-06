// Render the review screenshots from the production web build. This is designed for a normal
// desktop or CI runner; it uses a locally installed Chrome/Edge through playwright-core.
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const outDir = join(root, 'docs', 'screens');
const port = 4175;
const base = `http://127.0.0.1:${port}`;
const themes = ['stillwater', 'sunroom', 'fernway', 'nocturne', 'sumi'];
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
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  return candidates.find((candidate) => existsSync(candidate));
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
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.stack || error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  return errors;
}

async function settle(page, label, errors) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(450);
  const info = await page.evaluate(() => ({
    appHtml: document.getElementById('app')?.innerHTML.slice(0, 220) || '',
    view: document.documentElement.dataset.view || '',
    theme: document.documentElement.dataset.theme || '',
    background: getComputedStyle(document.body).backgroundColor,
    scripts: Array.from(document.scripts).map((script) => script.src),
  }));
  console.log(`[${label}]`, JSON.stringify(info));
  if (errors.length) console.log(`[${label} errors]`, errors.join('\n'));
  if (!info.appHtml) throw new Error(`[${label}] the app did not mount. ${errors.join(' | ')}`);
}

async function captureTab(browser, theme, mode, tab) {
  const context = await browser.newContext({
    viewport: { width: 600, height: 720 },
    deviceScaleFactor: 1.5,
    reducedMotion: 'reduce',
    colorScheme: mode === 'night' ? 'dark' : 'light',
  });
  const page = await context.newPage();
  const errors = watch(page);
  await page.goto(`${base}/?view=app&theme=${theme}&mode=${mode}&demo=1`, { waitUntil: 'networkidle' });
  await settle(page, `qa-${tab}-${theme}-${mode}`, errors);
  await page.locator('nav.tabs button.tab').filter({ hasText: tab }).click();
  await page.waitForTimeout(260);
  const name = `qa-${tab.toLowerCase()}-${theme}-${mode}.png`;
  await page.screenshot({ path: join(outDir, name), animations: 'disabled' });
  await context.close();
  console.log(`captured ${name}`);
}

async function captureOverlay(browser, theme, mode, type, style) {
  const [width, height] = style === 'toast' ? [470, 180] : [444, 280];
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
    colorScheme: mode === 'night' ? 'dark' : 'light',
  });
  const page = await context.newPage();
  const errors = watch(page);
  await page.goto(
    `${base}/?view=reminder&type=${type}&style=${style}&theme=${theme}&mode=${mode}&demo=1`,
    { waitUntil: 'networkidle' },
  );
  await settle(page, `qa-overlay-${type}-${style}-${theme}-${mode}`, errors);
  const name = `qa-overlay-${type}-${style}-${theme}-${mode}.png`;
  await page.screenshot({ path: join(outDir, name), animations: 'disabled', omitBackground: true });
  await context.close();
  console.log(`captured ${name}`);
}

async function main() {
  if (!existsSync(join(dist, 'index.html'))) {
    throw new Error('dist/index.html is missing. Run the web build first.');
  }
  await mkdir(outDir, { recursive: true });
  const browserPath = chromePath();
  if (!browserPath) throw new Error('Chrome or Edge was not found. Set CHROME_PATH.');
  const server = await startServer();
  const browser = await chromium.launch({
    executablePath: browserPath,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'],
  });

  try {
    for (const theme of themes) {
      for (const mode of modes) {
        const context = await browser.newContext({
          viewport: { width: 600, height: 720 },
          deviceScaleFactor: 1.5,
          reducedMotion: 'reduce',
          colorScheme: mode === 'night' ? 'dark' : 'light',
        });
        const page = await context.newPage();
        const errors = watch(page);
        await page.goto(`${base}/?view=app&theme=${theme}&mode=${mode}&demo=1`, {
          waitUntil: 'networkidle',
        });
        await settle(page, `main-${theme}-${mode}`, errors);
        await page.screenshot({
          path: join(outDir, `main-${theme}-${mode}.png`),
          animations: 'disabled',
        });
        await context.close();

        const breakContext = await browser.newContext({
          viewport: { width: 1600, height: 1000 },
          deviceScaleFactor: 1.5,
          reducedMotion: 'reduce',
          colorScheme: mode === 'night' ? 'dark' : 'light',
        });
        const breakPage = await breakContext.newPage();
        const breakErrors = watch(breakPage);
        await breakPage.goto(
          `${base}/?view=break&type=move&monitors=2&theme=${theme}&mode=${mode}&demo=1`,
          { waitUntil: 'networkidle' },
        );
        await settle(breakPage, `break-${theme}-${mode}`, breakErrors);
        await breakPage.screenshot({
          path: join(outDir, `break-${theme}-${mode}.png`),
          animations: 'disabled',
        });
        await breakContext.close();
        console.log(`captured ${theme} ${mode}`);
      }
    }

    // A few extra reviews that are useful while designing, but not part of the 20 required
    // theme captures: the week chart, settings panels and the two reminder window voices.
    await captureTab(browser, 'stillwater', 'day', 'Week');
    await captureTab(browser, 'stillwater', 'day', 'Settings');
    await captureTab(browser, 'sunroom', 'day', 'Settings');
    await captureTab(browser, 'sumi', 'day', 'Settings');
    await captureOverlay(browser, 'stillwater', 'day', 'eyes', 'card');
    await captureOverlay(browser, 'sunroom', 'day', 'water', 'toast');
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
