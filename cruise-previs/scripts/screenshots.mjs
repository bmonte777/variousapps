// Renders reference screenshots of the built app (dist/) with headless Chrome.
// Usage: pnpm build && pnpm shots   → screenshots/*.png
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { existsSync } from 'node:fs';

const root = new URL('../dist/', import.meta.url).pathname;
const out = new URL('../screenshots/', import.meta.url).pathname;
await mkdir(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '');
  const f = join(root, p || 'index.html');
  try { res.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream' }); res.end(await readFile(f)); }
  catch { res.writeHead(404); res.end(); }
}).listen(0);
const port = server.address().port;

const exe = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const shots = (process.argv[2] ? JSON.parse(process.argv[2]) : [
  { name: 'drone-A3-tele-bridge', q: 'view=drone&phase=A3&t=380' },
  { name: 'drone-A5-headon', q: 'view=drone&phase=A5' },
  { name: 'chase-A9-low-broadside', q: 'view=chase&phase=A9&t=740' },
  { name: 'map-A12', q: 'view=map&phase=A12' },
  { name: 'orbit-B5-arc', q: 'view=orbit&phase=B5&orbit=ship' },
  { name: 'drone-B3-near-vertical-day', q: 'view=drone&phase=B3&theme=day&frame=2.39' },
  { name: 'drone-A7-lng-moss', q: 'ship=lng_moss_290&view=drone&phase=A7&t=560' },
  { name: 'drone-B5-lng-membrane', q: 'ship=lng_membrane_295&view=drone&phase=B5' },
  { name: 'orbit-A9-lng-qmax-day', q: 'ship=lng_qmax_345&view=orbit&phase=A9&orbit=ship&theme=day' },
  { name: 'drone-A10-cruise-250-dlog', q: 'ship=cruise_250&view=drone&phase=A10&look=dlog' },
  { name: 'drone-A7-emerald-azzurra', q: 'ship=emerald_azzurra&view=drone&phase=A7&t=560' },
  { name: 'drone-A7-queen-mary-2', q: 'ship=queen_mary_2&view=drone&phase=A7&t=560' },
  { name: 'phone-drone-A5', q: 'view=drone&phase=A5', viewport: { width: 844, height: 390 }, dpr: 2 },
]);
const vp = process.env.VP ? JSON.parse(process.env.VP) : { width: 1600, height: 900 };
for (const s of shots) {
  const page = await browser.newPage({ viewport: s.viewport ?? vp, deviceScaleFactor: s.dpr ?? 1 });
  page.on('pageerror', (e) => console.error('pageerror', s.name, e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('console', s.name, m.text()); });
  await page.goto(`http://localhost:${port}/index.html?${s.q}`);
  await page.waitForTimeout(s.wait ?? 6000);
  await page.screenshot({ path: join(out, s.name + '.png'), timeout: 240000 });   // software rendering on a build machine is slow
  console.log('shot', s.name);
  await page.close();
}
await browser.close();
server.close();
