// End-to-end test: a real MCP client drives the built server over stdio, with simulated internet
// (test/mock-fetch.mjs) and a simulated RC Pro 2 (test/fake-adb.mjs).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mm4mcp-'));
const rc = path.join(tmp, 'rc');
const out = path.join(tmp, 'out');
fs.mkdirSync(out, { recursive: true });

// Placeholders on the simulated controller
await build({ entryPoints: [path.join(here, 'placeholder.ts')], outfile: path.join(tmp, 'ph.mjs'), bundle: true, platform: 'node', format: 'esm', logLevel: 'error',
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" } });
const { placeholder } = await import(pathToFileURL(path.join(tmp, 'ph.mjs')).href);
const wdir = path.join(rc, 'sdcard/Android/data/dji.go.v6/files/waypoint');
for (let i = 0; i < 8; i++) {
  const u = `0000000${i}-aaaa-bbbb-cccc-${String(i).padStart(12, '0')}`;
  fs.mkdirSync(path.join(wdir, u), { recursive: true });
  const f = path.join(wdir, u, `${u}.kmz`);
  fs.writeFileSync(f, placeholder(i));
  const t = new Date(Date.now() - (10 - i) * 60_000);
  fs.utimesSync(f, t, t);
}

const transport = new StdioClientTransport({
  command: process.execPath,
  args: ['--import', pathToFileURL(path.join(here, 'mock-fetch.mjs')).href, path.join(here, '../dist/server/index.js')],
  env: { ...process.env, MM4_BRIDGE_DIR: path.join(tmp, 'bridge'), MM4_OUTPUT_DIR: out, MM4_BACKUP_DIR: path.join(tmp, 'backups'), MM4_LIDAR_CACHE: path.join(tmp, 'lidar'), MM4_ADB: path.join(here, 'fake-adb.mjs'), FAKE_RC_DIR: rc },
  stderr: 'pipe',
});
const client = new Client({ name: 'test', version: '1' });
await client.connect(transport);
const progress = [];
const problems = [];
const expect = (ok, what) => { if (!ok) problems.push(what); };
const call = async (name, args = {}) => {
  const t0 = Date.now();
  const r = await client.callTool({ name, arguments: args }, undefined, { timeout: 600_000, onprogress: (p) => progress.push(`${name}: ${p.message}`) });
  const txt = r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n');
  const imgs = r.content.filter((c) => c.type === 'image');
  imgs.forEach((im, i) => fs.writeFileSync(path.join(tmp, `${name}-${i}.jpg`), Buffer.from(im.data, 'base64')));
  expect(!r.isError, `${name} returned an error`);
  console.log(`\n===== ${name} (${((Date.now() - t0) / 1000).toFixed(1)} s)${r.isError ? ' ERROR' : ''}${imgs.length ? ` [${imgs.length} image]` : ''}\n${txt}`);
  return { r, txt };
};

const tools = await client.listTools();
console.log('TOOLS:', tools.tools.map((t) => t.name).join(', '));

expect(tools.tools.length === 14, 'expected 14 tools');
const subj = await call('plan_subject', { lat: 39.2073, lon: -7.6575, type: 'castle', video_shots: ['orbit', 'reveal'] });
const id = subj.txt.match(/\(id ([0-9a-f-]{36})\)/)?.[1];
expect(!!id, 'project id in the summary');
expect(/S: Splat/.test(subj.txt) && /T0: Loading test/.test(subj.txt), 'splat and test flights planned');
expect(/CHOSEN AUTOMATICALLY/.test(subj.txt), 'automatic take-off flagged');
expect(/Splat coverage/.test(subj.txt), 'coverage reported');
expect(subj.r.content.some((c) => c.type === 'image'), 'preview image returned');
await call('adjust_plan', { project: id, takeoff: { lat: 39.2062, lon: -7.6577 }, takeoff_name: 'Car park south', obstacles: [{ name_or_id: 'Igreja', height_m: 21 }], preview: false });
await call('weather', { project: id });
await call('export_pack', { project: id });
await call('controller_status');
await call('load_to_controller', { project: id });
await call('load_to_controller', { project: id, confirm: true });
await call('restore_controller', { which: 'last' });
await call('list_projects');
await call('plan_area', { title: 'Village test', polygon: [{ lat: 39.2085, lon: -7.6600 }, { lat: 39.2085, lon: -7.6550 }, { lat: 39.2055, lon: -7.6550 }, { lat: 39.2055, lon: -7.6600 }], pattern: 'oblique5', height_agl_m: 70, preview: true });
await call('plan_panorama', { title: 'Spot pano', kind: 'spot', points: [{ lat: 39.2040, lon: -7.6600 }], camera: 'medium48', height_agl_m: 40, span_deg: 140, facing_deg: 30 });

console.log('\nPROGRESS (sample):', progress.slice(0, 12).join(' | '));
console.log('INBOX:', fs.readdirSync(path.join(tmp, 'bridge', 'inbox')));
console.log('PACK:', fs.readdirSync(out).map((d) => `${d}: ${fs.readdirSync(path.join(out, d)).join(', ')}`));
console.log('BACKUPS:', fs.existsSync(path.join(tmp, 'backups')) ? fs.readdirSync(path.join(tmp, 'backups')).length : 0);
const pack = fs.readdirSync(out).flatMap((d) => fs.readdirSync(path.join(out, d)));
expect(pack.filter((f) => f.endsWith('.kmz')).length === 5, '5 KMZ files in the pack');
expect(fs.readdirSync(path.join(tmp, 'bridge', 'inbox')).length === 3, '3 projects in the app inbox');
expect(fs.readdirSync(path.join(tmp, 'backups')).length === 5, '5 controller backups');
console.log('TMP:', tmp);
await client.close();
if (problems.length) { console.error('\nFAILED:\n- ' + problems.join('\n- ')); process.exit(1); }
console.log('\nALL CHECKS PASSED');
