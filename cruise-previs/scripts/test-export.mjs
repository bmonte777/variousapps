// Exercises the Export menu of the built app (dist/) in headless Chrome: the storyboard PDF, the
// Google Earth file and a short animatic. Saves what the app produced into screenshots/exports/.
// Usage: pnpm build && node scripts/test-export.mjs [shipId]
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile, mkdir, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { existsSync } from 'node:fs';

const root = new URL('../dist/', import.meta.url).pathname;
const out = new URL('../screenshots/exports/', import.meta.url).pathname;
await mkdir(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '');
  const f = join(root, p || 'index.html');
  try { res.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream' }); res.end(await readFile(f)); }
  catch { res.writeHead(404); res.end(); }
}).listen(0);
const port = server.address().port;
const ship = process.argv[2] ?? 'cruise_300';
const only = process.argv[3] ?? 'pdf,kml,video';

const exe = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: process.env.VP ? JSON.parse(process.env.VP) : { width: 1600, height: 900 }, acceptDownloads: true });
let failed = false;
page.on('pageerror', (e) => { failed = true; console.error('pageerror', e.message); });
page.on('console', (m) => { if (m.type() === 'error') console.error('console', m.text()); });
await page.goto(`http://localhost:${port}/?ship=${ship}&view=chase&phase=A5${process.env.PDFONLY ? '&pdfonly=' + process.env.PDFONLY : ''}`);
await page.waitForSelector('.hud', { timeout: 120000 });
await page.waitForTimeout(3000);

async function exportItem(label, timeout, during) {
  await page.click('button:has-text("Export")');
  const dl = page.waitForEvent('download', { timeout });
  await page.click(`[role=menuitem]:has-text("${label}")`);
  if (during) await during();
  const tick = setInterval(async () => { try { const t = await page.textContent('.recbar, .toast', { timeout: 500 }); if (t) console.log('  ' + t.replace(/\s+/g, ' ').trim()); } catch {} }, +(process.env.TICK ?? 30000));
  const d = await dl.finally(() => clearInterval(tick)); const f = join(out, d.suggestedFilename());
  await d.saveAs(f);
  const size = (await stat(f)).size;
  console.log(`${label}: ${d.suggestedFilename()} — ${(size / 1024).toFixed(0)} kB`);
  if (size < 1000) { failed = true; console.error('  too small'); }
  await page.waitForTimeout(500);
}
if (only.includes('kml')) await exportItem('Google Earth', 60000);
if (only.includes('pdf')) await exportItem('Printable storyboard', 3600000);
if (only.includes('video')) await exportItem('This shot', 600000, async () => { await page.waitForSelector('.bar-status'); await page.waitForTimeout(6000); await page.click('button:has-text("Stop and save")'); });
await browser.close(); server.close();
process.exit(failed ? 1 : 0);
