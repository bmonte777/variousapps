#!/usr/bin/env node
// Simulated RC Pro 2 for the test: DJI Fly v6 with 8 placeholder missions in a folder.
import fs from 'node:fs';
import path from 'node:path';
const root = process.env.FAKE_RC_DIR;
const args = process.argv.slice(2);
const a = args[0] === '-s' ? args.slice(2) : args;
const dir = path.join(root, 'sdcard/Android/data/dji.go.v6/files/waypoint');
const local = (remote) => path.join(root, remote.replace(/^\//, ''));
const out = (s) => { process.stdout.write(s); process.exit(0); };
if (a[0] === 'devices') out('List of devices attached\nRCPRO2SIM device usb:1-1 product:rc_pro_2 model:RC_Pro_2\n');
if (a[0] === 'shell') {
  const cmd = a.slice(1).join(' ');
  if (cmd.includes('ro.product.model')) out('DJI RC Pro 2\n');
  if (cmd.includes('ro.build.version.release')) out('12\n');
  if (cmd.startsWith('pm path dji.go.v6')) out('package:/data/app/dji.go.v6/base.apk\n');
  if (cmd.startsWith('pm path')) out('');
  if (cmd.includes('find')) {
    const lines = fs.readdirSync(dir).map((u) => { const f = path.join(dir, u, `${u}.kmz`); const st = fs.statSync(f); return `/sdcard/Android/data/dji.go.v6/files/waypoint/${u}/${u}.kmz|${st.size}|${Math.floor(st.mtimeMs / 1000)}`; });
    out(lines.join('\n') + '\n');
  }
  if (a[1] === 'stat') out(`${fs.statSync(local(a[a.length - 1])).size}\n`);
  if (cmd.includes('force-stop') || cmd.includes('monkey')) out('');
  out('');
}
if (a[0] === 'pull') { fs.copyFileSync(local(a[1]), a[2]); out('1 file pulled\n'); }
if (a[0] === 'push') { fs.copyFileSync(a[1], local(a[2])); out('1 file pushed\n'); }
process.stderr.write(`fake adb: unknown ${a.join(' ')}\n`); process.exit(1);
