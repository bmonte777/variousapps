// Makes dist/MyMavic4-for-Claude.mcpb: manifest, icon and the bundled server (no node_modules needed).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const here = path.dirname(fileURLToPath(import.meta.url));
const { zipSync } = createRequire(path.join(here, '../package.json'))('fflate');
const manifest = JSON.parse(fs.readFileSync(path.join(here, 'manifest.json'), 'utf8'));
if (process.env.MM4_MCP_VERSION) manifest.version = process.env.MM4_MCP_VERSION;
const files = {
  'manifest.json': new TextEncoder().encode(JSON.stringify(manifest, null, 2)),
  'icon.png': fs.readFileSync(path.join(here, 'icon.png')),
  'server/index.js': fs.readFileSync(path.join(here, 'dist/server/index.js')),
};
const out = path.join(here, 'dist/MyMavic4-for-Claude.mcpb');
fs.writeFileSync(out, zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, [new Uint8Array(v), { level: 9 }]]))));
console.log(`packed ${path.relative(here, out)} (${(fs.statSync(out).size / 1024).toFixed(0)} KB, version ${manifest.version})`);
