// Rasterises the icon SVGs to 1024 px PNG masters with headless Chrome (used by make_icons.py).
import { chromium } from 'playwright-core';
import { readFileSync, existsSync } from 'node:fs';
const dir = new URL('.', import.meta.url).pathname;
const exe = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
const b = await chromium.launch({ executablePath: exe });
const p = await b.newPage({ viewport: { width: 1024, height: 1024 } });
for (const [name, file, scale] of [['full', '../../public/icon.svg', 1], ['bg', 'bg.svg', 1], ['fg', 'fg.svg', 0.74]]) {
  const svg = readFileSync(dir + file, 'utf8');
  await p.setContent(`<html><body style="margin:0;background:transparent"><div style="width:1024px;height:1024px;display:grid;place-items:center">
    <div style="width:${1024 * scale}px;height:${1024 * scale}px">${svg.replace('<svg ', '<svg width="100%" height="100%" ')}</div></div></body></html>`);
  await p.screenshot({ path: dir + `master-${name}.png`, omitBackground: true });
}
await b.close();
