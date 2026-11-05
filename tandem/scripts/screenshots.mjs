// Render review screenshots of the interface from the production web build, in the demo
// backend (no device needed). With a fake device running (scripts/fake-device.mjs) the mirror
// shows real decoded H.264 video.
//
//   npm run build && node scripts/screenshots.mjs [ws://127.0.0.1:8765]
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const out = join(root, 'docs', 'screens');
const port = 4176;
const ws = process.argv[2] || '';
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml' };

const chrome = [process.env.CHROME_PATH, '/usr/bin/google-chrome', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].find(
  (p) => p && existsSync(p),
);

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    let file = normalize(join(dist, decodeURIComponent(url.pathname)));
    if (url.pathname === '/') file = join(dist, 'index.html');
    if (!file.startsWith(dist)) return res.writeHead(403).end();
    res.writeHead(200, { 'content-type': mime[extname(file)] ?? 'application/octet-stream' });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404).end();
  }
}).listen(port);

await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });

async function shot(name, { query = '', theme = 'bench', mode = 'day', setup } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(
    ([t, m]) => {
      const s = JSON.parse(localStorage.getItem('tandem.settings') || '{}');
      localStorage.setItem('tandem.settings', JSON.stringify({ ...s, theme: t, mode: m }));
    },
    [theme, mode],
  );
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && console.log('  console:', m.text()));
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  await page.goto(`http://127.0.0.1:${port}/?${query}`);
  await page.waitForTimeout(500);
  if (setup) await setup(page);
  await page.screenshot({ path: join(out, `${name}.png`) });
  console.log('saved', name);
  await ctx.close();
}

const openDevice = (label, view) => async (page) => {
  await page.getByRole('button', { name: label, exact: true }).first().click();
  await page.waitForTimeout(view === 'mirror' ? 2500 : 900);
};

await shot('home-bench-day');
await shot('home-bench-night', { mode: 'night' });
await shot('setup-darkroom-night', { query: 'empty', theme: 'darkroom', mode: 'night' });
await shot('home-unauthorized-atlas-day', { query: 'unauthorized', theme: 'atlas' });
await shot('files-blueprint-day', { theme: 'blueprint', setup: openDevice('Files') });
await shot('split-bench-day', { query: ws ? `demoWs=${encodeURIComponent(ws)}` : '', setup: openDevice('Mirror + files', 'mirror') });
await shot('split-blueprint-night', { theme: 'blueprint', mode: 'night', query: ws ? `demoWs=${encodeURIComponent(ws)}` : '', setup: openDevice('Mirror + files', 'mirror') });
await shot('mirror-darkroom-night', {
  theme: 'darkroom',
  mode: 'night',
  query: ws ? `demoWs=${encodeURIComponent(ws)}` : '',
  setup: async (page) => {
    await openDevice('Mirror', 'mirror')(page);
    // a click on the mirrored screen and some typing: the fake device prints what it receives
    const c = page.locator('canvas').first();
    const box = await c.boundingBox();
    if (box) {
      await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.25);
      await page.keyboard.type('Olá ç');
      await page.keyboard.press('Enter');
      await page.mouse.click(box.x + 10, box.y + 10, { button: 'right' });
    }
    await page.waitForTimeout(600);
  },
});
await shot('settings-atlas-day', { theme: 'atlas', setup: async (p) => { await p.getByTitle('Settings').click(); await p.waitForTimeout(300); } });
await shot('files-context-bench-night', {
  mode: 'night',
  setup: async (page) => {
    await openDevice('Files')(page);
    await page.getByText('DCIM', { exact: true }).first().dblclick();
    await page.waitForTimeout(400);
    await page.getByText('Camera', { exact: true }).first().dblclick();
    await page.waitForTimeout(1500);
    const item = page.locator('[data-item]').nth(2);
    await item.click();
    await item.click({ button: 'right' });
    await page.waitForTimeout(300);
  },
});

await browser.close();
server.close();
