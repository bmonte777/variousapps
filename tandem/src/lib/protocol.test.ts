// Byte layouts checked against scrcpy's own serialization tests (app/tests/test_control_msg_serialize.c).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  avcCodecString,
  classifyKey,
  codeToKeycode,
  fitSize,
  keycodeMsg,
  mapPoint,
  nalUnits,
  parsePacket,
  scrollMsg,
  setClipboardMsg,
  textMsgs,
  touchMsg,
  ACTION,
  BUTTON,
  META,
} from './protocol.ts';

const bytes = (u: Uint8Array) => Array.from(u);

test('keycode message', () => {
  const m = keycodeMsg(ACTION.up, 66, 5, 0x41);
  assert.deepEqual(bytes(m), [0, 1, 0, 0, 0, 0x42, 0, 0, 0, 5, 0, 0, 0, 0x41]);
});

test('touch message', () => {
  const m = touchMsg(ACTION.down, 0x1234567887654321n, { x: 100, y: 200, width: 1080, height: 1920 }, 1, BUTTON.primary, BUTTON.primary);
  assert.deepEqual(bytes(m), [
    2, 0, 0x12, 0x34, 0x56, 0x78, 0x87, 0x65, 0x43, 0x21, 0, 0, 0, 0x64, 0, 0, 0, 0xc8, 0x04, 0x38, 0x07, 0x80, 0xff, 0xff,
    0, 0, 0, 1, 0, 0, 0, 1,
  ]);
});

test('mouse pointer id is all ones', () => {
  const m = touchMsg(ACTION.up, -1n, { x: 0, y: 0, width: 10, height: 10 }, 0, 0, 0);
  assert.deepEqual(bytes(m.subarray(2, 10)), [255, 255, 255, 255, 255, 255, 255, 255]);
  assert.deepEqual(bytes(m.subarray(22, 24)), [0, 0]);
});

test('scroll message', () => {
  const m = scrollMsg({ x: 260, y: 1026, width: 1080, height: 1920 }, 16, -16, 1);
  assert.deepEqual(bytes(m), [3, 0, 0, 1, 4, 0, 0, 4, 2, 4, 0x38, 7, 0x80, 0x7f, 0xff, 0x80, 0x00, 0, 0, 0, 1]);
});

test('clipboard message', () => {
  const m = setClipboardMsg(0x0102030405060708n, 'hello, world!', true);
  assert.equal(m.length, 27);
  assert.deepEqual(bytes(m.subarray(0, 14)), [9, 1, 2, 3, 4, 5, 6, 7, 8, 1, 0, 0, 0, 0x0d]);
  assert.equal(new TextDecoder().decode(m.subarray(14)), 'hello, world!');
});

test('long text is split under 300 bytes without breaking characters', () => {
  const text = 'ção'.repeat(200);
  const msgs = textMsgs(text);
  assert.ok(msgs.length > 1);
  let joined = '';
  for (const m of msgs) {
    const len = new DataView(m.buffer).getUint32(1);
    assert.ok(len <= 300);
    joined += new TextDecoder().decode(m.subarray(5));
  }
  assert.equal(joined, text);
});

test('packet header flags', () => {
  const buf = new ArrayBuffer(9 + 3);
  const v = new DataView(buf);
  v.setUint8(0, 1);
  v.setBigUint64(1, (1n << 61n) | 33333n);
  const p = parsePacket(buf);
  assert.equal(p.kind, 1);
  assert.equal(p.key, true);
  assert.equal(p.config, false);
  assert.equal(p.pts, 33333);
  assert.equal(p.data.length, 3);
  v.setBigUint64(1, 1n << 62n);
  assert.equal(parsePacket(buf).config, true);
});

test('codec string from SPS', () => {
  const cfg = new Uint8Array([0, 0, 0, 1, 0x67, 0x64, 0x00, 0x28, 0xac, 0, 0, 0, 1, 0x68, 0xee, 0x3c, 0x80]);
  assert.equal(nalUnits(cfg).length, 2);
  assert.equal(avcCodecString(cfg), 'avc1.640028');
  assert.equal(avcCodecString(new Uint8Array([0, 0, 1, 0x68, 1])), null);
});

const key = (k: Partial<Parameters<typeof classifyKey>[0]>) =>
  classifyKey({ key: '', code: '', ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...k });

test('keys: special, shortcuts, text and AltGr', () => {
  assert.deepEqual(key({ key: 'Enter', code: 'Enter' }), { kind: 'keycode', keycode: 66, meta: 0 });
  assert.deepEqual(key({ key: 'a', code: 'KeyA', ctrlKey: true }), { kind: 'keycode', keycode: 29, meta: META.ctrl });
  assert.deepEqual(key({ key: 'ç', code: 'Semicolon' }), { kind: 'text' });
  assert.deepEqual(key({ key: '€', code: 'KeyE', ctrlKey: true, altKey: true }), { kind: 'text' });
  assert.deepEqual(key({ key: 'Shift', code: 'ShiftLeft', shiftKey: true }), { kind: 'ignore' });
  assert.equal(codeToKeycode('Digit0'), 7);
  assert.equal(codeToKeycode('KeyZ'), 54);
});

test('pointer mapping and fitting', () => {
  const rect = { left: 100, top: 50, width: 540, height: 1200 };
  const frame = { width: 1080, height: 2400 };
  assert.deepEqual(mapPoint(100 + 270, 50 + 600, rect, frame), { x: 540, y: 1200, width: 1080, height: 2400 });
  assert.equal(mapPoint(0, 0, rect, frame).x, 0);
  assert.deepEqual(fitSize({ width: 1000, height: 1000 }, { width: 1080, height: 2400 }), { width: 450, height: 1000 });
});
