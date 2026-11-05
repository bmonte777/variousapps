// A stand-in for a phone during development: serves an H.264 file over a WebSocket in exactly
// the format Tandem's relay produces (scrcpy 5 framing), and prints the control messages it
// receives. Used by scripts/screenshots.mjs and for testing the decoder without a device.
//
//   node scripts/fake-device.mjs <file.h264> [port]
import { readFileSync } from 'node:fs';
import { WebSocketServer } from 'ws';

const [, , file, portArg] = process.argv;
const port = Number(portArg || 8765);
const data = readFileSync(file);

/** Split Annex B into NAL units, each returned with a 4-byte start code. */
function nals(buf) {
  const bodies = [];
  let start = -1;
  let i = 0;
  while (i + 2 < buf.length) {
    const sc3 = buf[i] === 0 && buf[i + 1] === 0 && buf[i + 2] === 1;
    const sc4 = buf[i] === 0 && buf[i + 1] === 0 && buf[i + 2] === 0 && buf[i + 3] === 1;
    if (sc3 || sc4) {
      if (start >= 0) bodies.push(buf.subarray(start, i));
      i += sc4 ? 4 : 3;
      start = i;
    } else i++;
  }
  if (start >= 0) bodies.push(buf.subarray(start));
  return bodies.map((b) => Buffer.concat([Buffer.from([0, 0, 0, 1]), b]));
}

const all = nals(data);
const type = (n) => n[4] & 0x1f;
const config = Buffer.concat(all.filter((n) => type(n) === 7 || type(n) === 8).slice(0, 2));
const units = [];
let cur = [];
for (const n of all) {
  const t = type(n);
  if (t === 9) {
    if (cur.length) units.push(cur);
    cur = [];
  } else if (t !== 7 && t !== 8 && t !== 6) cur.push(n);
}
if (cur.length) units.push(cur);
console.log(`${units.length} frames, config ${config.length} bytes`);

function packet(flags, payload) {
  const b = Buffer.alloc(9 + payload.length);
  b[0] = 1;
  b.writeBigUInt64BE(flags, 1);
  payload.copy(b, 9);
  return b;
}

const names = ['keycode', 'text', 'touch', 'scroll', 'back-or-screen-on', 'notifications', 'settings', 'collapse', 'get-clipboard', 'set-clipboard', 'display-power', 'rotate'];

const wss = new WebSocketServer({ port });
wss.on('connection', (ws) => {
  console.log('window connected');
  ws.send(JSON.stringify({ t: 'ready', name: 'Xiaomi Pad 7', audio: false, engine: 'scrcpy 5.0.1' }));
  ws.send(JSON.stringify({ t: 'codec', stream: 'video', codec: 0x68323634 }));
  ws.send(JSON.stringify({ t: 'session', width: 800, height: 1280, clientResize: false }));
  ws.send(packet(1n << 62n, config));
  let i = 0;
  const timer = setInterval(() => {
    const au = units[i % units.length];
    const key = au.some((n) => type(n) === 5);
    // restart cleanly at the loop point with a key frame
    if (i > 0 && i % units.length === 0) ws.send(packet(1n << 62n, config));
    const pts = BigInt(Math.round((i * 1e6) / 30));
    ws.send(packet((key ? 1n << 61n : 0n) | pts, Buffer.concat(au)));
    i++;
  }, 1000 / 30);
  ws.on('message', (m) => {
    const b = Buffer.from(m);
    const kind = names[b[0]] ?? `type ${b[0]}`;
    if (b[0] === 2) console.log(`control: touch action=${b[1]} x=${b.readInt32BE(10)} y=${b.readInt32BE(14)} size=${b.readUInt16BE(18)}x${b.readUInt16BE(20)}`);
    else if (b[0] === 1) console.log(`control: text "${b.subarray(5).toString()}"`);
    else if (b[0] === 0) console.log(`control: keycode action=${b[1]} code=${b.readInt32BE(2)} meta=${b.readInt32BE(10)}`);
    else console.log(`control: ${kind}`);
  });
  ws.on('close', () => clearInterval(timer));
});
console.log(`fake device on ws://127.0.0.1:${port}`);
