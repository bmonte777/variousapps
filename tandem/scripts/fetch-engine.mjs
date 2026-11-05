// Download scrcpy's official Windows release and copy the parts Tandem bundles into
// src-tauri/bin: adb.exe with its two DLLs (the USB link) and scrcpy-server (the mirroring
// engine that runs on the device). The download is checked against the release's SHA-256 list.
//
//   node scripts/fetch-engine.mjs
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { inflateRawSync } from 'node:zlib';

const root = resolve(import.meta.dirname, '..');
const version = (await readFile(join(root, 'scrcpy.version'), 'utf8')).trim();
const base = `https://github.com/Genymobile/scrcpy/releases/download/v${version}`;
const zipName = `scrcpy-win64-v${version}.zip`;
const outDir = join(root, 'src-tauri', 'bin');
const wanted = { 'adb.exe': 'adb.exe', 'AdbWinApi.dll': 'AdbWinApi.dll', 'AdbWinUsbApi.dll': 'AdbWinUsbApi.dll', 'scrcpy-server': 'scrcpy-server', 'LICENSE.txt': 'scrcpy-LICENSE.txt' };

async function get(url) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

const sums = (await get(`${base}/SHA256SUMS.txt`)).toString('utf8');
const expected = sums.split('\n').find((l) => l.trim().endsWith(zipName))?.split(/\s+/)[0];
if (!expected) throw new Error(`No checksum for ${zipName}`);
const zip = await get(`${base}/${zipName}`);
const actual = createHash('sha256').update(zip).digest('hex');
if (actual !== expected) throw new Error(`Checksum mismatch for ${zipName}: ${actual} != ${expected}`);
console.log(`${zipName} verified (${(zip.length / 1e6).toFixed(1)} MB)`);

// Minimal zip reader: walk the central directory, inflate the files we need.
const eocd = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
const count = zip.readUInt16LE(eocd + 10);
let p = zip.readUInt32LE(eocd + 16);
await mkdir(outDir, { recursive: true });
const found = new Set();
for (let i = 0; i < count; i++) {
  const method = zip.readUInt16LE(p + 10);
  const csize = zip.readUInt32LE(p + 20);
  const nameLen = zip.readUInt16LE(p + 28);
  const extraLen = zip.readUInt16LE(p + 30);
  const commentLen = zip.readUInt16LE(p + 32);
  const local = zip.readUInt32LE(p + 42);
  const name = zip.subarray(p + 46, p + 46 + nameLen).toString('utf8');
  p += 46 + nameLen + extraLen + commentLen;
  const file = name.split('/').pop();
  if (!wanted[file]) continue;
  const dataStart = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
  const raw = zip.subarray(dataStart, dataStart + csize);
  const content = method === 0 ? raw : inflateRawSync(raw);
  await writeFile(join(outDir, wanted[file]), content);
  found.add(file);
  console.log(`  ${wanted[file]} (${content.length} bytes)`);
}
const missing = Object.keys(wanted).filter((f) => !found.has(f));
if (missing.length) throw new Error(`Missing from the release: ${missing.join(', ')}`);
