// Renders the three StackDock views in a plain browser with demo data, for design review.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const PORT = 4176;
const out = new URL('../docs/screens/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});

const wall = {
  night: 'linear-gradient(135deg,#1d2b4f,#3b2a5e 55%,#14161d)',
  day: 'linear-gradient(135deg,#9ec3ff,#f3d6ff 55%,#fff1d6)',
};

async function shot(name, query, w, h, theme, backdrop = true) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await page.goto(`http://localhost:${PORT}/index.html?${query}&theme=${theme}`);
  await page.waitForTimeout(700);
  if (backdrop) await page.addStyleTag({ content: `html,body{background:${wall[theme]} !important}` });
  await page.screenshot({ path: `${out}${name}-${theme}.png` });
  await page.close();
}

for (const theme of ['night', 'day']) {
  await shot('dock', 'view=dock', 760, 150, theme);
  await shot('popup-stack', 'view=popup&stack=a', 520, 560, theme);
  await shot('popup-controls', 'view=popup&kind=controls', 420, 760, theme);
  await shot('settings', 'view=settings', 1000, 700, theme, false);
}

await browser.close();
server.kill();
